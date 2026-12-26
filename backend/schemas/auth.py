"""Auth and address request/response models."""
from pydantic import BaseModel


class LoginRequest(BaseModel):
    email: str = ""
    password: str = ""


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
