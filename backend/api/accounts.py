"""Account routes: login, auth dependency and saved addresses."""
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from schemas.auth import LoginRequest, LoginResponse
from services import auth_service

router = APIRouter()


def current_user(request: Request) -> str:
    return auth_service.resolve_user(request.headers.get("Authorization", ""))


@router.post("/auth/login", response_model=LoginResponse)
def login(credentials: LoginRequest):
    return auth_service.login(credentials.email, credentials.password)


@router.get("/addresses")
def addresses(request: Request):
    user_id = current_user(request)
    return JSONResponse({"addresses": auth_service.list_addresses(user_id)}, headers={"X-Twiggy-User": user_id})
