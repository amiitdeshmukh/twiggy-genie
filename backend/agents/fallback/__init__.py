"""Deterministic fallback concierge used when Gemini is unavailable."""
from .handlers import reply
from .parser import intent, normalize
from .rules import CHECKOUT, CRAVINGS

__all__ = ["CHECKOUT", "CRAVINGS", "intent", "normalize", "reply"]
