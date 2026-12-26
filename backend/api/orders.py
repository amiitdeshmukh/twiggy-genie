"""Order checkout, history and tracking routes."""
from fastapi import APIRouter, Depends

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
    return order_service.preview_order(user_id, body.address_id if body else None)


@router.post("/orders", status_code=201, response_model=OrderResponse)
def place_order(body: PlaceOrderRequest, user_id: str = Depends(current_user)):
    return order_service.place_order(
        user_id,
        body.address_id,
        confirmation_id=body.confirmation_id,
        confirm_high_value=body.confirm_high_value,
    )


@router.get("/orders", response_model=OrderListResponse)
def list_orders(user_id: str = Depends(current_user)):
    return order_service.list_orders(user_id)


@router.get("/orders/{id}", response_model=OrderResponse)
def order_details(id: str, user_id: str = Depends(current_user)):
    return order_service.get_order(user_id, id)


@router.get("/orders/{id}/track", response_model=OrderTrackingResponse)
def track_order(id: str, user_id: str = Depends(current_user)):
    return order_service.track_order(user_id, id)


@router.post("/orders/{id}/cancel", response_model=OrderTrackingResponse)
def cancel_order(id: str, user_id: str = Depends(current_user)):
    return order_service.cancel_order(user_id, id)
