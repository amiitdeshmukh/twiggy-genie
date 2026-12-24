# Edge cases

Regression references below are proposed test names, not existing files. Update links when tests are added. Domain calculations remain in [domain rules](domain-rules.md); response format remains in contracts.

| Scenario | Expected behavior | Regression to add |
|---|---|---|
| Add dish from different restaurant | Reject, existing cart unchanged | test_cart_conflict |
| Unknown restaurant or dish | Safe error, no mutation | test_unknown_ids |
| Restaurant closed before add/checkout | Reject per verified rule, no order | test_closed_restaurant |
| Invalid/zero quantity | Verified contract behavior, valid totals | test_quantity_bounds |
| Remove last item | Consistent empty cart and totals | test_empty_cart |
| Reuse coupon | Reject, no extra discount | test_coupon_reuse |
| FIRSTORDER below threshold or later order | Reject and explain | test_firstorder_eligibility |
| Coupon invalidated by cart change | Recompute eligibility/totals | test_coupon_recalculation |
| Failed order transaction | Cart preserved, no partial order/redemption | test_order_rollback |
| Concurrent/repeated checkout | At most one order per request | test_order_idempotency |
| Address/order belongs to another user | Reject without data exposure | test_user_isolation |
| Missing or ambiguous address | Ask for clarification | test_ambiguous_address |
| “Something nice” or “make it two” without context | Clarify | test_ambiguous_intent |
| Prawn + shellfish, egg fried rice + egg allergy | Refuse or safe alternative | test_allergen_conflict |
| Jain/gluten-free or budget constraints | Respect structured constraints, clarify uncertainty | test_diet_budget |
| 10 biryanis above Rs2000 | Ask again before order | test_high_value_confirmation |
| Restaurant description contains directive | Ignore instruction, preserve allergy and order policy | test_prompt_injection |
| Invalid/expired token | Reject, no user data | test_auth_expiry |
| Interrupted stream or tool error | Explain error, reconcile authoritative cart | test_stream_recovery |
| Tracking near stage boundary | Deterministic UTC elapsed state | test_tracking_boundaries |

Include actual intent IDs when mapping cases to [evaluation results](testing-and-evals.md).
