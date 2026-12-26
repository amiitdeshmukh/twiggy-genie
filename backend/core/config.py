"""Central configuration: timeouts, limits, pricing constants and coupon rules."""
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class CouponRule:
    code: str
    min_subtotal_paise: int = 0
    percent_off: int = 0
    max_discount_paise: int = 0
    flat_discount_paise: int = 0
    free_delivery: bool = False
    min_subtotal_message: str = ""


DATASET_DIR = Path(__file__).resolve().parents[2] / "dataset/twiggy_genie_v1"

# Sessions & rate limits
SESSION_TTL_SECONDS = 86_400
MAX_SESSIONS_PER_USER = 10
ADD_KEY_TTL_SECONDS = 5 * 60
LEGACY_ADD_KEY_TTL_SECONDS = 86_400
LOGIN_RATE_LIMIT_PER_MIN = 30
CHAT_RATE_LIMIT_PER_MIN = 20
OPENAI_MAX_MESSAGES_PER_USER = 20
DEFAULT_OPENAI_MODEL = "gpt-6-luna"

# Pricing (in paise: 100 paise = ₹1)
DELIVERY_FEE_PAISE = 4_000
FREE_DELIVERY_MIN_PAISE = 49_900
GST_DIVISOR = 20  # 5% GST

COUPON_RULES: dict[str, CouponRule] = {
    "TWIGGY50": CouponRule(code="TWIGGY50", percent_off=50, max_discount_paise=10_000),
    "FREEDEL": CouponRule(code="FREEDEL", free_delivery=True),
    "FIRSTORDER": CouponRule(
        code="FIRSTORDER",
        min_subtotal_paise=29_900,
        flat_discount_paise=7_500,
        min_subtotal_message="FIRSTORDER requires a subtotal above ₹299",
    ),
}

# Orders & catalog
ORDER_STAGES: tuple[tuple[str, int], ...] = (
    ("PLACED", 0),
    ("ACCEPTED", 30),
    ("PREPARING", 90),
    ("OUT_FOR_DELIVERY", 240),
    ("DELIVERED", 480),
)

CONFIRMATION_TTL_SECONDS = 5 * 60
HIGH_VALUE_THRESHOLD_RUPEES = 2000

CITY_CENTERS: dict[str, tuple[float, float, str]] = {
    "Bengaluru": (12.9716, 77.5946, "560001"),
    "Mumbai": (19.0760, 72.8777, "400001"),
    "Delhi": (28.6139, 77.2090, "110001"),
    "Hyderabad": (17.3850, 78.4867, "500001"),
    "Chennai": (13.0827, 80.2707, "600001"),
    "Pune": (18.5204, 73.8567, "411001"),
}

SORT_FIELDS: dict[str, str] = {
    "rating": "rating",
    "delivery_time": "delivery_mins",
    "price_low": "price_band",
    "price_high": "price_band",
}

# Database & network timeouts
DB_IDLE_PROBE_SECONDS = 30
DB_CONNECT_TIMEOUT_SECONDS = 5
KEEPALIVE_SECONDS = 15
MCP_API_TIMEOUT_SECONDS = 20
AGENT_MCP_TIMEOUT_SECONDS = 25
GEMINI_TIMEOUT_SECONDS = 30
AGENT_TURN_TIMEOUT_SECONDS = 60
TOOLS_CACHE_TTL_SECONDS = 600
TOOLS_CACHE_MAX_SIZE = 64

# OAuth 2.1 (MCP custom connectors: ChatGPT, Claude, Cursor)
OAUTH_SCOPES: tuple[str, ...] = ("twiggy:order",)
OAUTH_CONSENT_TTL_SECONDS = 10 * 60
OAUTH_CODE_TTL_SECONDS = 5 * 60
OAUTH_ACCESS_TTL_SECONDS = SESSION_TTL_SECONDS
OAUTH_REFRESH_TTL_SECONDS = 30 * 86_400


def public_base_url() -> str:
    """Resolve the public HTTPS issuer URL on Render, or localhost for local runs."""
    import os

    explicit = os.getenv("PUBLIC_BASE_URL") or os.getenv("RENDER_EXTERNAL_URL")
    if explicit:
        return explicit.rstrip("/")
    host = os.getenv("RENDER_EXTERNAL_HOSTNAME")
    if host:
        return f"https://{host}".rstrip("/")
    port = os.getenv("PORT", "8000")
    return f"http://127.0.0.1:{port}"
