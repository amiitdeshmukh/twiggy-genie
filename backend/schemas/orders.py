"""Order and delivery tracking request/response models."""
from pydantic import BaseModel

from schemas.auth import Address
from schemas.cart import CartItem, CartTotals


class PlaceOrderRequest(BaseModel):
    address_id: str | None = None
    confirmation_id: str | None = None
    confirm_high_value: bool = False


class PreviewOrderRequest(BaseModel):
    address_id: str | None = None


class OrderPreviewResponse(BaseModel):
    confirmation_id: str
    expires_at: float
    restaurant_id: str
    restaurant_name: str
    items: list[CartItem]
    coupon: str | None
    totals: CartTotals
    address: Address
    eta_mins: int
    requires_high_value_confirm: bool
    budget: int | None = None
    budget_exceeded: bool = False
    warning: str | None = None


class OrderResponse(BaseModel):
    id: str
    user_id: str
    restaurant_id: str | None
    restaurant_name: str | None
    items: list[CartItem]
    coupon: str | None
    totals: CartTotals
    address: Address
    status: str
    placed_at: float
    eta_mins: int


class OrderListResponse(BaseModel):
    orders: list[OrderResponse]


class TrackingStage(BaseModel):
    status: str
    at: float


class OrderTrackingResponse(BaseModel):
    order_id: str
    status: str
    placed_at: float
    timeline: list[TrackingStage]
    eta_mins: int
