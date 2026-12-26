"""Cart and coupon request/response models."""
from pydantic import BaseModel, Field


class AddCartItemRequest(BaseModel):
    dish_id: str
    qty: int = Field(1, ge=1, le=50, strict=True)
    idempotency_key: str | None = Field(None, pattern=r"^[A-Za-z0-9_-]{1,64}$")


class UpdateCartItemRequest(BaseModel):
    qty: int = Field(ge=0, le=50, strict=True)


class ApplyCouponRequest(BaseModel):
    code: str


class CartItem(BaseModel):
    id: str
    dish_id: str
    name: str
    price: float
    qty: int
    line_total: float
    veg_type: str


class CartTotals(BaseModel):
    subtotal: float
    discount: float
    delivery_fee: float
    gst: float
    total: float


class CartResponse(BaseModel):
    restaurant_id: str | None
    restaurant_name: str | None
    items: list[CartItem]
    coupon: str | None
    totals: CartTotals
