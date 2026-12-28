"""Server-side pricing in paise and data-driven coupon evaluation."""
from decimal import Decimal

from core.config import (
    COUPON_RULES,
    DELIVERY_FEE_PAISE,
    FREE_DELIVERY_MIN_PAISE,
    GST_DIVISOR,
    CouponRule,
)


def evaluate_coupon(code: str | None, subtotal_paise: int) -> tuple[str | None, int, bool]:
    """Return (active_code, discount_paise, free_delivery) for a subtotal."""
    rule: CouponRule | None = COUPON_RULES.get(code or "")
    if rule is None:
        return None, 0, False
    if rule.min_subtotal_paise and subtotal_paise <= rule.min_subtotal_paise:
        return None, 0, False

    discount = rule.flat_discount_paise
    if rule.percent_off:
        pct_discount = (subtotal_paise * rule.percent_off + 99) // 100
        discount = min(pct_discount, rule.max_discount_paise) if rule.max_discount_paise else pct_discount
    return rule.code, discount, rule.free_delivery


def build_cart_view(cart: dict, dishes_by_id: dict, restaurants: dict) -> dict:
    """Calculate item line totals, coupon discount, delivery fee, GST and grand total in paise."""
    restaurant_id = None
    items = []
    subtotal = 0

    for dish_id, qty in cart.get("items", {}).items():
        dish = dishes_by_id[dish_id]
        restaurant_id = dish["restaurant_id"]
        price = round(Decimal(str(dish["price"])) * 100)
        subtotal += price * qty
        items.append({
            "id": dish_id,
            "dish_id": dish_id,
            "name": dish["name"],
            "price": price / 100,
            "qty": qty,
            "line_total": price * qty / 100,
            "veg_type": dish["veg_type"],
        })

    active_coupon, discount, free_delivery = evaluate_coupon(cart.get("coupon"), subtotal)
    delivery_fee = 0 if (not items or subtotal >= FREE_DELIVERY_MIN_PAISE or free_delivery) else DELIVERY_FEE_PAISE
    taxable = subtotal - discount
    gst = (taxable + GST_DIVISOR // 2) // GST_DIVISOR

    return {
        "restaurant_id": restaurant_id,
        "restaurant_name": restaurants[restaurant_id]["name"] if restaurant_id else None,
        "items": items,
        "coupon": active_coupon,
        "totals": {
            "subtotal": subtotal / 100,
            "discount": discount / 100,
            "delivery_fee": delivery_fee / 100,
            "gst": gst / 100,
            "total": (taxable + delivery_fee + gst) / 100,
        },
    }
