from services.pricing import evaluate_coupon


def test_coupon_rules_are_data_driven():
    assert evaluate_coupon("TWIGGY50", 15_000) == ("TWIGGY50", 7_500, False)
    assert evaluate_coupon("TWIGGY50", 30_000) == ("TWIGGY50", 10_000, False)
    assert evaluate_coupon("FREEDEL", 10_000) == ("FREEDEL", 0, True)
    assert evaluate_coupon("FIRSTORDER", 29_900) == (None, 0, False)
    assert evaluate_coupon("FIRSTORDER", 30_000) == ("FIRSTORDER", 7_500, False)
    assert evaluate_coupon("UNKNOWN", 50_000) == (None, 0, False)
