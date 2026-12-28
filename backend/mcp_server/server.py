import asyncio
import os
from contextlib import AsyncExitStack
from typing import Annotated, Any, Literal

import httpx
from mcp.server.auth.settings import AuthSettings, ClientRegistrationOptions, RevocationOptions
from mcp.server.fastmcp import Context, FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import AnyHttpUrl, Field

from core.config import MCP_API_TIMEOUT_SECONDS, OAUTH_SCOPES, public_base_url
from services.oauth_service import oauth_provider

API_URL = os.getenv("TWIGGY_API_URL", "http://127.0.0.1:8000")
AUTH_HELP = "Connect with OAuth 2.1 or Authorization: Bearer <token from POST /auth/login>"
RESTAURANT_FIELDS = (
    "id", "name", "city", "cuisines", "rating", "delivery_mins",
    "price_band", "is_open", "has_veg", "veg_only",
)
DISH_FIELDS = (
    "id", "name", "category", "price", "rating", "veg_type",
    "jain_friendly", "spice_level", "allergens", "prep_minutes",
)
PathId = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]+$")]
Limit = Annotated[int, Field(ge=1, le=50)]


def build_auth_settings(base_url: str | None = None) -> AuthSettings:
    """Build FastMCP OAuth 2.1 issuer, protected-resource and DCR settings."""
    issuer = (base_url or public_base_url()).rstrip("/")
    return AuthSettings(
        issuer_url=AnyHttpUrl(issuer),
        resource_server_url=AnyHttpUrl(f"{issuer}/mcp"),
        validate_token_resource=False,  # Bearer login tokens remain valid alongside OAuth tokens.
        required_scopes=list(OAUTH_SCOPES),
        client_registration_options=ClientRegistrationOptions(
            enabled=True,
            valid_scopes=list(OAUTH_SCOPES),
            default_scopes=list(OAUTH_SCOPES),
        ),
        revocation_options=RevocationOptions(enabled=True),
    )


mcp = FastMCP(
    "Twiggy Genie",
    port=int(os.getenv("PORT", "8001")),
    streamable_http_path="/mcp",
    stateless_http=True,
    json_response=True,
    auth=build_auth_settings(),
    auth_server_provider=oauth_provider,
)


def hints(title, *, read_only=False, destructive=False):
    """Client hints: read-only tools run freely; destructive ones deserve a confirmation."""
    return ToolAnnotations(title=title, readOnlyHint=read_only, destructiveHint=destructive,
                           openWorldHint=False)  # Twiggy's catalog and accounts are a closed system.


async def api(method, path, ctx: Context, *, auth_required=True, params=None, body=None):
    """Forward an authenticated MCP tool call to REST and convert failures into ToolErrors."""
    request = ctx.request_context.request
    authorization = request.headers.get("Authorization", "") if request is not None else ""
    scheme, _, token = authorization.partition(" ")
    headers = {"Authorization": authorization} if scheme.lower() == "bearer" and token.strip() else {}
    if auth_required and not headers:
        raise ToolError(AUTH_HELP)

    try:
        async with asyncio.timeout(MCP_API_TIMEOUT_SECONDS), AsyncExitStack() as stack:
            client = getattr(request.app.state, "api_client", None) if request is not None else None
            if client is None:
                client = await stack.enter_async_context(httpx.AsyncClient(base_url=API_URL))
            response = await client.request(
                method, path, headers=headers, params=params, json=body, timeout=MCP_API_TIMEOUT_SECONDS
            )
    except (TimeoutError, httpx.RequestError):
        raise ToolError("Twiggy API is unavailable") from None

    if response.status_code >= 500 or response.status_code == 408:
        raise ToolError("Twiggy API is unavailable") from None

    try:
        data = response.json()
    except ValueError:
        raise ToolError(f"Twiggy API returned an unreadable response (HTTP {response.status_code})") from None

    if not response.is_success:
        error = data.get("error") if isinstance(data, dict) else None
        if isinstance(error, dict) and isinstance(error.get("message"), str):
            raise ToolError(error["message"])
        raise ToolError(f"Twiggy API request failed (HTTP {response.status_code})")
    if not isinstance(data, dict):
        raise ToolError("Twiggy API returned an unexpected response")
    return data


def project_results(data, key, fields):
    """Trim REST catalog rows to the compact field set returned to LLMs."""
    return {**data, key: [{field: row[field] for field in fields if field in row} for row in data[key]]}


@mcp.tool(annotations=hints("Search restaurants", read_only=True))
async def search_restaurants(
    ctx: Context, q: str = "", cuisine: str = "", veg: bool | None = None,
    rating: Annotated[float, Field(ge=0, le=5)] = 0,
    max_delivery_mins: Annotated[int, Field(ge=0)] | None = None,
    max_price: Annotated[int, Field(ge=1)] | None = None,
    sort: Literal["rating", "delivery_time", "price_low", "price_high"] = "rating",
    limit: Limit = 8,
) -> dict[str, Any]:
    """Find restaurants before choosing a menu.

    q matches name, cuisine or city. Use short terms, never a full sentence —
    parse cravings yourself ("orderbiryani", "something sweet") into cuisine.
    Exact cuisine choices include Biryani, North Indian (spicy, paneer, dinner),
    South Indian (breakfast, dosa), Chinese (noodles), Seafood (fish), Street Food
    (chaat), Healthy (light, salad) and Desserts (sweet, meetha). For a rupee
    budget, pass max_price and sort price_low, then verify dish prices with get_menu.
    veg=true requires a vegetarian dish, veg=false requires none, and omission allows either.
    rating is a minimum out of 5, max_delivery_mins an inclusive ETA ceiling,
    max_price filters restaurants with at least one dish at or below that rupee price,
    sort the ordering, and limit the number of restaurants (1 to 50).
    Returns restaurant cards with IDs, diet and open status, plus the total matched.
    No matches gives an empty list. Invalid filters produce a tool error.
    """
    params = {"q": q, "cuisine": cuisine, "rating": rating, "sort": sort, "limit": limit}
    if veg is not None:
        params["veg"] = veg
    if max_delivery_mins is not None:
        params["max_delivery_mins"] = max_delivery_mins
    if max_price is not None:
        params["max_price"] = max_price
    data = await api("GET", "/restaurants", ctx, auth_required=False, params=params)
    return project_results(data, "restaurants", RESTAURANT_FIELDS)


@mcp.tool(annotations=hints("View menu", read_only=True))
async def get_menu(ctx: Context, restaurant_id: PathId, q: str = "", category: str = "",
                   veg: bool = False, max_price: Annotated[int, Field(ge=1)] | None = None,
                   limit: Limit = 20) -> dict[str, Any]:
    """Find dishes at a restaurant before adding to the cart.

    restaurant_id comes from search_restaurants. q matches part of a dish name,
    category matches exactly, veg=true keeps only vegetarian dishes, max_price caps
    dish price in rupees, and limit caps the number of dishes (1 to 50).
    """
    params: dict[str, Any] = {"q": q, "category": category, "veg": veg, "limit": limit}
    if max_price is not None:
        params["max_price"] = max_price
    data = await api("GET", f"/restaurants/{restaurant_id}/menu", ctx, auth_required=False, params=params)
    return project_results(data, "dishes", DISH_FIELDS)


@mcp.tool(annotations=hints("Add to cart"))
async def add_to_cart(
    ctx: Context, dish_id: str, qty: Annotated[int, Field(ge=1, le=50)] = 1,
    idempotency_key: Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")] | None = None,
) -> dict[str, Any]:
    """Add qty units of a menu dish to the signed-in user's cart.

    Use dish_id from get_menu. qty defaults to 1 and adds to any existing quantity.
    Use a fresh idempotency_key per add and reuse it only for retries of that add.
    For five minutes a repeated key returns this user's current cart without adding again.
    Returns the updated cart with item IDs, coupon and totals in rupees.
    An unknown dish fails. On different_restaurant, ask before clearing the cart,
    then use view_cart and remove_from_cart on each existing item before retrying.
    """
    body = {"dish_id": dish_id, "qty": qty}
    if idempotency_key is not None:
        body["idempotency_key"] = idempotency_key
    return await api("POST", "/cart/items", ctx, body=body)


@mcp.tool(annotations=hints("View cart", read_only=True))
async def view_cart(ctx: Context) -> dict[str, Any]:
    """Read the signed-in user's cart before changing it or quoting a total.

    Takes no arguments. Returns current items and their IDs, restaurant, coupon
    and totals in rupees. An empty cart returns an empty items list and zero totals.
    Missing or invalid Bearer authorization produces a tool error.
    """
    return await api("GET", "/cart", ctx)


@mcp.tool(annotations=hints("Change quantity", destructive=True))
async def update_cart_item(ctx: Context, item_id: PathId, qty: Annotated[int, Field(ge=0, le=50)]) -> dict[str, Any]:
    """Set the quantity of an existing line in the signed-in user's cart.

    item_id comes from view_cart. qty is the new total quantity for that line.
    Zero removes the line. Returns the updated cart and totals in rupees.
    A stale or missing item ID fails. Refresh the cart before choosing another ID.
    """
    return await api("PATCH", f"/cart/items/{item_id}", ctx, body={"qty": qty})


@mcp.tool(annotations=hints("Remove from cart", destructive=True))
async def remove_from_cart(ctx: Context, item_id: PathId) -> dict[str, Any]:
    """Remove one entire line from the signed-in user's cart.

    item_id comes from view_cart. Returns the updated cart and totals in rupees.
    A missing item fails. If clearing for a restaurant switch, remove every line.
    """
    return await api("DELETE", f"/cart/items/{item_id}", ctx)


@mcp.tool(annotations=hints("Apply coupon"))
async def apply_coupon(ctx: Context, code: str) -> dict[str, Any]:
    """Apply code to a nonempty cart for the signed-in user.

    TWIGGY50 gives 50% off up to ₹100, FREEDEL waives delivery, and FIRSTORDER
    gives ₹75 off above a ₹299 subtotal. One coupon can be active per order.
    Each code can be redeemed once per user, at checkout. Returns the updated
    cart and totals. Unknown, ineligible or already redeemed codes fail.
    """
    return await api("POST", "/cart/coupon", ctx, body={"code": code})


@mcp.tool(annotations=hints("Saved addresses", read_only=True))
async def list_addresses(ctx: Context) -> dict[str, Any]:
    """List the signed-in user's saved delivery addresses before checkout.

    Takes no arguments. Returns addresses with ID, label, street line, city
    and pincode. Missing or invalid Bearer authorization produces a tool error.
    """
    return await api("GET", "/addresses", ctx)


@mcp.tool(annotations=hints("Preview order", read_only=True))
async def preview_order(ctx: Context, address_id: str | None = None) -> dict[str, Any]:
    """Preview the current cart and get a short-lived confirmation_id required by place_order.

    Must be called before place_order. Returns confirmation_id (valid for 5 minutes),
    itemized totals, ETA, delivery address, and any high-value (>₹2,000) or budget warnings.
    Show this summary to the user and wait for explicit confirmation before calling place_order.
    """
    body = {"address_id": address_id} if address_id else {}
    return await api("POST", "/orders/preview", ctx, body=body)


@mcp.tool(annotations=hints("Place order", destructive=True))
async def place_order(
    ctx: Context,
    confirmation_id: str,
    confirm_high_value: bool = False,
) -> dict[str, Any]:
    """Place an order using a valid, unexpired confirmation_id returned by preview_order.

    Never call this without first calling preview_order and getting explicit user confirmation.
    For orders above ₹2,000, ask the user a second time and pass confirm_high_value=true.
    Returns the new order ID, item/price/address snapshot, initial status and ETA.
    """
    if not confirmation_id or not confirmation_id.strip():
        raise ToolError("Call preview_order first and pass its confirmation_id to place_order.")
    return await api(
        "POST",
        "/orders",
        ctx,
        body={"confirmation_id": confirmation_id.strip(), "confirm_high_value": confirm_high_value},
    )


@mcp.tool(annotations=hints("Track order", read_only=True))
async def track_order(ctx: Context, order_id: PathId) -> dict[str, Any]:
    """Check progress after checkout or when the user asks for an update.

    order_id comes from place_order or the user's order reference. Returns the
    order ID, current status (PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED or CANCELLED),
    ETA in minutes and timeline of reached stages.
    """
    return await api("GET", f"/orders/{order_id}/track", ctx)


@mcp.tool(annotations=hints("Cancel order", destructive=True))
async def cancel_order(ctx: Context, order_id: PathId) -> dict[str, Any]:
    """Cancel an owned order before it is out for delivery.

    order_id comes from place_order. Succeeds while status is PLACED, ACCEPTED, or PREPARING;
    fails once OUT_FOR_DELIVERY or DELIVERED.
    """
    return await api("POST", f"/orders/{order_id}/cancel", ctx)


if __name__ == "__main__":
    mcp.run(transport="streamable-http")
