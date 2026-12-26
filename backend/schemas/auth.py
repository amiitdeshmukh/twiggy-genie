"""Auth, profile and eval-token request/response models."""
from typing import Literal

from pydantic import BaseModel, Field

City = Literal["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]
Diet = Literal["veg", "jain", "eggetarian", "nonveg"]


class LoginRequest(BaseModel):
    email: str = ""
    password: str = ""


class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    city: City = "Bengaluru"
    address_line: str = Field(min_length=3, max_length=200)
    pincode: str = Field("560001", pattern=r"^\d{6}$")
    diet: Diet = "nonveg"
    allergens: list[str] = Field(default_factory=list)
    budget: int | None = Field(None, ge=50, le=50000)


class EvalTokenRequest(BaseModel):
    diet: Diet = "nonveg"
    allergens: list[str] = Field(default_factory=list)
    city: str = "Bengaluru"
    budget: int | None = Field(None, ge=50, le=50000)


class ProfileUpdateRequest(BaseModel):
    diet: Diet | None = None
    allergens: list[str] | None = None
    budget: int | None = Field(None, ge=50, le=50000)


class UserPublic(BaseModel):
    id: str
    name: str
    email: str


class LoginResponse(BaseModel):
    token: str
    user: UserPublic


class Address(BaseModel):
    id: str
    label: str
    line: str
    city: str
    pincode: str


class AddressListResponse(BaseModel):
    addresses: list[Address]
