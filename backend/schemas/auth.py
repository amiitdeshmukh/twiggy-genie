"""Auth and address request/response models."""
from typing import Literal

from pydantic import BaseModel, Field

City = Literal["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]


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
