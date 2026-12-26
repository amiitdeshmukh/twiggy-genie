"""Account routes: login, auth dependency, saved addresses and connected OAuth apps."""
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from core.errors import NotFoundError
from schemas.auth import LoginRequest, LoginResponse, SignupRequest
from services import auth_service, oauth_service

router = APIRouter()


def current_user(request: Request) -> str:
    return auth_service.resolve_user(request.headers.get("Authorization", ""))


@router.post("/auth/signup", status_code=201, response_model=LoginResponse)
def signup(body: SignupRequest):
    return auth_service.signup(
        name=body.name,
        email=body.email,
        password=body.password,
        city=body.city,
        address_line=body.address_line,
        pincode=body.pincode,
    )


@router.post("/auth/login", response_model=LoginResponse)
def login(credentials: LoginRequest):
    return auth_service.login(credentials.email, credentials.password)


@router.get("/addresses")
def addresses(request: Request):
    user_id = current_user(request)
    return JSONResponse({"addresses": auth_service.list_addresses(user_id)}, headers={"X-Twiggy-User": user_id})


@router.get("/auth/connections")
def list_connections(user_id: str = Depends(current_user)):
    return {"connections": oauth_service.list_connected_apps(user_id)}


@router.delete("/auth/connections/{client_id}")
def revoke_connection(client_id: str, user_id: str = Depends(current_user)):
    if not oauth_service.revoke_connected_app(user_id, client_id):
        raise NotFoundError("Connected app not found")
    return {"revoked": True, "client_id": client_id}
