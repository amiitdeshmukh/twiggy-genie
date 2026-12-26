"""Order and delivery tracking request/response models."""
from pydantic import BaseModel

from schemas.auth import Address
from schemas.cart import CartItem, CartTotals


class PlaceOrderRequest(BaseModel):
    address_id: str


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
