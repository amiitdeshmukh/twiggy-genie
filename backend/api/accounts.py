"""Account routes: login, auth dependency, saved addresses and connected OAuth apps."""
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from core.errors import NotFoundError
from schemas.auth import EvalTokenRequest, LoginRequest, LoginResponse, ProfileUpdateRequest, SignupRequest
from services import auth_service, oauth_service

router = APIRouter()


def current_user(request: Request) -> str:
    """FastAPI dependency that resolves the authenticated user ID from Bearer auth."""
    return auth_service.resolve_user(request.headers.get("Authorization", ""))


@router.post("/eval/token")
def eval_token(body: EvalTokenRequest):
    """Create a fresh isolated user with the requested diet/allergen/city/budget profile for automated tests."""
    return auth_service.create_eval_user(
        diet=body.diet,
        allergens=body.allergens,
        city=body.city,
        budget=body.budget,
    )


@router.post("/auth/signup", status_code=201, response_model=LoginResponse)
def signup(body: SignupRequest):
    """Register a new user account with hashed password, address and dietary profile."""
    return auth_service.signup(
        name=body.name,
        email=body.email,
        password=body.password,
        city=body.city,
        address_line=body.address_line,
        pincode=body.pincode,
        diet=body.diet,
        allergens=body.allergens,
        budget=body.budget,
    )


@router.post("/auth/login", response_model=LoginResponse)
def login(credentials: LoginRequest):
    """Authenticate email and password and issue a 24-hour Bearer token."""
    return auth_service.login(credentials.email, credentials.password)


@router.post("/auth/logout")
def logout(request: Request):
    """Revoke the caller's current Bearer session token."""
    auth_service.revoke_session(request.headers.get("Authorization", ""))
    return {"logged_out": True}


@router.get("/profile")
def get_profile(user_id: str = Depends(current_user)):
    """Return the signed-in user's diet, allergens, city and budget profile."""
    return auth_service.get_profile(user_id)


@router.patch("/profile")
def patch_profile(body: ProfileUpdateRequest, user_id: str = Depends(current_user)):
    """Update the signed-in user's dietary preferences, allergens or budget."""
    return auth_service.update_profile(
        user_id, diet=body.diet, allergens=body.allergens, budget=body.budget
    )


@router.get("/addresses")
def addresses(request: Request):
    """Return the signed-in user's saved delivery addresses."""
    user_id = current_user(request)
    return JSONResponse({"addresses": auth_service.list_addresses(user_id)}, headers={"X-Twiggy-User": user_id})


@router.get("/auth/connections")
def list_connections(user_id: str = Depends(current_user)):
    """List active OAuth 2.1 apps connected to the signed-in user."""
    return {"connections": oauth_service.list_connected_apps(user_id)}


@router.delete("/auth/connections/{client_id}")
def revoke_connection(client_id: str, user_id: str = Depends(current_user)):
    """Revoke all OAuth access and refresh tokens for a connected app."""
    if not oauth_service.revoke_connected_app(user_id, client_id):
        raise NotFoundError("Connected app not found")
    return {"revoked": True, "client_id": client_id}
