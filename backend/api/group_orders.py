"""Group order routes: create shared link, guest item adds, and host merge into cart."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from services import group_service

from .accounts import current_user

router = APIRouter()


class CreateGroupRequest(BaseModel):
    restaurant_id: str


class AddGroupItemRequest(BaseModel):
    guest: str = Field(min_length=1, max_length=40)
    dish_id: str
    qty: int = Field(1, ge=1, le=20, strict=True)


@router.post("/group-orders", status_code=201)
def create_group(body: CreateGroupRequest, user_id: str = Depends(current_user)):
    """Create a shareable group order for a restaurant."""
    return group_service.create_group(user_id, body.restaurant_id)


@router.get("/group-orders/{code}")
def get_group(code: str):
    """Fetch a group order's current picks, total and restaurant menu."""
    return group_service.get_group(code)


@router.post("/group-orders/{code}/items")
def add_group_item(code: str, body: AddGroupItemRequest):
    """Add a friend's dish pick to an open group order."""
    return group_service.add_guest_item(code, body.guest, body.dish_id, body.qty)


@router.post("/group-orders/{code}/merge")
def merge_group(code: str, user_id: str = Depends(current_user)):
    """Merge all group order picks into the host's cart."""
    return group_service.merge_into_host_cart(code, user_id)
