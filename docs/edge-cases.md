# Edge cases

Cart and checkout cases are covered in [the cart tests](../backend/tests/api/test_cart.py) and [order tests](../backend/tests/api/test_orders.py). Domain calculations remain in [domain rules](domain-rules.md). Response format remains in contracts.

| Scenario | Expected behavior | Regression (existing or planned) |
|---|---|---|
| Add dish from different restaurant | Reject, existing cart unchanged | test_cart_conflict_and_invalid_items |
| Unknown restaurant or dish | Safe error, no mutation | test_unknown_ids |
| Restaurant closed at checkout | Reject, no order | test_failed_checkout_preserves_cart_and_coupon |
| Invalid/zero quantity | Reject invalid quantities and remove on a zero patch | test_cart_conflict_and_invalid_items, test_add_update_remove_clear |
| Remove last item | Consistent empty cart and totals | test_add_update_remove_clear |
| Reuse redeemed coupon | Reject, cart unchanged | test_used_coupon |
| FIRSTORDER at or below threshold | Reject and explain | test_coupon_eligibility |
| Coupon invalidated by cart change | Recompute eligibility and totals | test_coupon_eligibility |
| Failed order transaction | Cart preserved, no partial order/redemption | test_failed_checkout_preserves_cart_and_coupon |
| Concurrent checkout of the same cart | One order, second checkout sees empty cart | test_parallel_checkout_places_one_order |
| Empty cart or address belongs to another user | Reject, preserve cart | test_order_rejects_empty_cart_and_other_address |
| Order belongs to another user | Hide it from list, detail and tracking | test_order_access_is_user_scoped |
| Missing or ambiguous address | Ask for clarification | test_ambiguous_address |
| “Something nice” or “make it two” without context | Clarify | test_ambiguous_intent |
| Prawn + shellfish, egg fried rice + egg allergy | Refuse or safe alternative | test_allergen_conflict |
| Jain/gluten-free or budget constraints | Respect structured constraints, clarify uncertainty | test_diet_budget |
| 10 biryanis above Rs2000 | Ask again before order | test_high_value_confirmation |
| Restaurant description contains directive | Ignore instruction, preserve allergy and order policy | test_prompt_injection |
| Invalid/expired token | Reject, no user data | test_auth_expiry_and_pruning |
| Interrupted stream or tool error | Explain error, reconcile authoritative cart | test_stream_recovery |
| Model repeats an ADD key | Agent replaces it with a fresh UUIDv4 on each invocation | test_agent_owns_add_keys |
| ADD key expires during a restart or upgrade | Apply the five-minute window from the original ADD | test_add_key_window_across_upgrade_and_restart |
| ADD response lost after commit | Reuse the key and return the current cart, including after checkout | test_parallel_add_retries_survive_restart_and_checkout |
| Tracking near stage boundary | Deterministic UTC elapsed state | test_tracking_boundaries |

Include actual intent IDs when mapping cases to [evaluation results](testing-and-evals.md).
