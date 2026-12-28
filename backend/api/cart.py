"""Cart and coupon routes."""
from fastapi import APIRouter, Depends

from schemas.cart import AddCartItemRequest, ApplyCouponRequest, CartResponse, UpdateCartItemRequest
from services import cart_service

from .accounts import current_user

router = APIRouter()


@router.get("/cart", response_model=CartResponse)
def get_cart(user_id: str = Depends(current_user)):
    """Return the signed-in user's current cart and server-calculated totals."""
    return cart_service.get_cart(user_id)


@router.post("/cart/items", response_model=CartResponse)
def add_cart_item(body: AddCartItemRequest, user_id: str = Depends(current_user)):
    """Add a dish to the cart with optional idempotency key and safety checks."""
    return cart_service.add_item(user_id, body.dish_id, body.qty, body.idempotency_key)


@router.patch("/cart/items/{item_id}", response_model=CartResponse)
def update_cart_item(item_id: str, body: UpdateCartItemRequest, user_id: str = Depends(current_user)):
    """Set a cart line's quantity (0 removes the line)."""
    return cart_service.update_item(user_id, item_id, body.qty)


@router.delete("/cart/items/{item_id}", response_model=CartResponse)
def remove_cart_item(item_id: str, user_id: str = Depends(current_user)):
    """Remove a dish line completely from the cart."""
    return cart_service.update_item(user_id, item_id, 0)


@router.delete("/cart", response_model=CartResponse)
def clear_cart(user_id: str = Depends(current_user)):
    """Empty the signed-in user's cart."""
    return cart_service.clear_cart(user_id)


@router.post("/cart/coupon", response_model=CartResponse)
def apply_coupon(body: ApplyCouponRequest, user_id: str = Depends(current_user)):
    """Validate and attach an eligible coupon code to the cart."""
    return cart_service.apply_coupon(user_id, body.code)
