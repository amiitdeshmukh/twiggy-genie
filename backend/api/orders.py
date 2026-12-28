"""Order checkout, history, tracking and live SSE tracking stream."""
import asyncio
import json

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from schemas.orders import (
    OrderListResponse,
    OrderPreviewResponse,
    OrderResponse,
    OrderTrackingResponse,
    PlaceOrderRequest,
    PreviewOrderRequest,
)
from services import order_service

from .accounts import current_user

router = APIRouter()


@router.post("/orders/preview", response_model=OrderPreviewResponse)
def preview_order(body: PreviewOrderRequest | None = None, user_id: str = Depends(current_user)):
    """Validate cart and guardrails and mint a 5-minute confirmation_id."""
    return order_service.preview_order(user_id, body.address_id if body else None)


@router.post("/orders", status_code=201, response_model=OrderResponse)
def place_order(body: PlaceOrderRequest, user_id: str = Depends(current_user)):
    """Place a new order from the user's cart and clear the cart atomically."""
    return order_service.place_order(
        user_id,
        body.address_id,
        confirmation_id=body.confirmation_id,
        confirm_high_value=body.confirm_high_value,
    )


@router.get("/orders", response_model=OrderListResponse)
def list_orders(user_id: str = Depends(current_user)):
    """Return the signed-in user's past and active orders with live status."""
    return order_service.list_orders(user_id)


@router.get("/orders/{id}", response_model=OrderResponse)
def order_details(id: str, user_id: str = Depends(current_user)):
    """Return an owned order snapshot with its live derived status."""
    return order_service.get_order(user_id, id)


@router.get("/orders/{id}/track", response_model=OrderTrackingResponse)
def track_order(id: str, user_id: str = Depends(current_user)):
    """Return the live delivery status, ETA and stage timeline for an order."""
    return order_service.track_order(user_id, id)


@router.post("/orders/{id}/cancel", response_model=OrderTrackingResponse)
def cancel_order(id: str, user_id: str = Depends(current_user)):
    """Cancel an owned order if it is not yet out for delivery."""
    return order_service.cancel_order(user_id, id)


@router.get("/orders/{id}/stream")
async def stream_order_tracking(id: str, request: Request, user_id: str = Depends(current_user)):
    """Push live order status updates over SSE until DELIVERED or CANCELLED (G3)."""
    initial = order_service.track_order(user_id, id)

    async def events():
        """Yield SSE frames whenever the order's status or ETA changes."""
        last = None
        for _ in range(120):
            if await request.is_disconnected():
                break
            snapshot = initial if last is None else order_service.track_order(user_id, id)
            key = (snapshot["status"], snapshot["eta_mins"], len(snapshot["timeline"]))
            if key != last:
                last = key
                yield f"data: {json.dumps(snapshot)}\n\n"
            if snapshot["status"] in ("DELIVERED", "CANCELLED"):
                break
            await asyncio.sleep(5)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
