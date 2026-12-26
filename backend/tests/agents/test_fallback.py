"""Rule-based intents and the replies they produce through the chat endpoint."""
from agents.fallback import intent
from tests.agents.harness import ChatTestCase


class FallbackTests(ChatTestCase):
    def test_intents(self):
        for message, expected in [
            ("Find veg biryani in Pune rated 4.5+",
             ("search_restaurants", {"q": "pune", "cuisine": "Biryani", "veg": True, "rating": 4.5})),
            ("Menu of R005", ("get_menu", {"restaurant_id": "R005"})),
            ("Show menu of The Curry Cart (R005)", ("get_menu", {"restaurant_id": "R005", "name": "The Curry Cart"})),
            ("Show my cart", ("view_cart", {})),
            ("Apply TWIGGY50", ("apply_coupon", {"code": "TWIGGY50"})),
            ("Show addresses", ("list_addresses", {})),
            ("Track ORD123", ("track_order", {"order_id": "ORD123"})),
        ]:
            with self.subTest(message=message):
                self.assertEqual(intent(message), expected)

    def test_cravings(self):
        for message, cuisine in [
            ("find something sweet", "Desserts"), ("I want something sweet", "Desserts"),
            ("dessert please", "Desserts"), ("something spicy", "North Indian"),
            ("healthy lunch", "Healthy"), ("spicy biryani", "Biryani"),
            ("meetha", "Desserts"), ("breakfast", "South Indian"), ("momos", "Chinese"),
            ("fish", "Seafood"), ("chaat", "Street Food"),
        ]:
            with self.subTest(message=message):
                events = self.chat(message)
                self.assertEqual(self.calls[-1], ("search_restaurants", {"cuisine": cuisine}))
                self.assertIn("picks: Tadka (4.8★, 25 min, ₹₹) and Saffron (4.6★, 32 min, ₹₹₹). "
                              "Tap a place to open its menu, or say “open it”.", events[-2]["delta"])

    def test_search_filters_and_filler(self):
        self.assertEqual(intent("show me Tadka please"), ("name", {"name": "tadka"}))
        for message, args in [
            ("something sweet in Pune", {"q": "pune", "cuisine": "Desserts"}),
            ("cheap veg biryani", {"veg": True, "cuisine": "Biryani", "sort": "price_low"}),
            ("quick delivery non-veg", {"sort": "delivery_time", "max_delivery_mins": 35}),
            ("pure veg under ₹300", {"veg": True, "budget": 300}),
        ]:
            with self.subTest(message=message):
                self.assertEqual(intent(message), ("search_restaurants", args))

    def test_missing_food(self):
        for food in ("pizza", "burger"):
            events = self.chat(f"{food} please")
            self.assertEqual(self.calls[-1], ("search_restaurants", {"cuisine": "Street Food"}))
            self.assertIn(f"No {food} in the Twiggy catalog yet — closest good options below. "
                          "Street Food picks: Tadka", events[-2]["delta"])

    def test_broaden_empty_search(self):
        self.results["search_restaurants"] = [{"restaurants": []}] * 2 + [self.results["search_restaurants"]]
        events = self.chat("veg dessert in Pune")
        self.assertEqual([args for _, args in self.calls], [
            {"q": "pune", "cuisine": "Desserts", "veg": True},
            {"cuisine": "Desserts", "veg": True}, {"veg": True},
        ])
        self.assertNotIn("dropping", events[-2]["delta"])
        self.assertIn("No Desserts places match right now — closest good options: "
                      "Closest picks: Tadka", events[-2]["delta"])

    def test_retry_stops_at_first_match_and_keeps_menu_context(self):
        match = {"restaurants": self.results["search_restaurants"]["restaurants"][:1]}
        self.results["search_restaurants"] = [{"restaurants": []}, match] * 2
        events = self.chat("something sweet in Pune")
        self.assertEqual(len(self.calls), 2)
        self.assertIn("Nothing matching in Pune, so here are the best options overall. "
                      "Dessert picks: Tadka", events[-2]["delta"])
        self.chat("show menu", "something sweet in Pune")
        self.assertEqual(self.calls[-1], ("get_menu", {"restaurant_id": "R005"}))

    def test_menu_context_and_exact_dish_add(self):
        events = self.chat("show menu", "find biryani in Pune")
        self.assertEqual(self.calls[-1], ("get_menu", {"restaurant_id": "R005"}))
        self.assertEqual(events[-2]["delta"], "Here’s the menu at Tadka — tap Add on anything you like.")
        self.chat("add Dal Rice", "find biryani in Pune", "show menu")
        self.assertEqual(self.calls[-2:], [
            ("get_menu", {"restaurant_id": "R005", "q": "dal rice"}), ("add_to_cart", {"dish_id": "D0123"}),
        ])
        self.chat("Add first dish", "Menu of R005")
        self.assertEqual(self.calls[-2:], [
            ("get_menu", {"restaurant_id": "R005"}), ("add_to_cart", {"dish_id": "D0123"}),
        ])
        events = self.chat("Add dish D0123")
        self.assertEqual(self.calls[-1], ("add_to_cart", {"dish_id": "D0123"}))
        self.assertEqual(events[-2]["delta"], "Added Dal Rice. Your cart total is ₹250.00.")

    def test_order_requires_confirmation(self):
        command = "Place order to my first address"
        self.chat(command)
        self.chat("Don't confirm place order to my first address")
        self.assertEqual([name for name, _ in self.calls], ["list_addresses", "view_cart"] * 2)
        self.chat("Confirm", command)
        self.assertEqual(self.calls[-2:], [
            ("preview_order", {"address_id": "A001"}),
            ("place_order", {"confirmation_id": "CNF123", "confirm_high_value": False}),
        ])

    def test_high_total_requires_second_confirmation(self):
        self.results["view_cart"]["totals"]["total"] = 2001
        command = "Confirm place order to my first address"
        events = self.chat(command, "Place order to my first address")
        self.assertEqual(self.calls[-1][0], "view_cart")
        self.assertIn("confirm high value", events[-2]["delta"])
        self.chat("Confirm high value place order to my first address", command)
        self.assertEqual(self.calls[-1][0], "place_order")

    def test_selected_address_checkout(self):
        self.results["list_addresses"]["addresses"].append({"id": "A002", "label": "Work", "line": "Second Lane"})
        self.chat("Place order to address A002")
        self.chat("Confirm place order to address A003")
        self.assertNotIn("place_order", [name for name, _ in self.calls])
        self.chat("Confirm place order to address A002", "Place order to address A002")
        self.assertEqual(self.calls[-2:], [
            ("preview_order", {"address_id": "A002"}),
            ("place_order", {"confirmation_id": "CNF123", "confirm_high_value": False}),
        ])
        self.results["view_cart"]["totals"]["total"] = 2001
        self.chat("Confirm high value place order to address A002", "Confirm place order to address A001")
        self.assertEqual(self.calls[-1][0], "view_cart")
        self.chat("Confirm high value place order to address A002", "Confirm place order to address A002")
        self.assertEqual(self.calls[-2:], [
            ("preview_order", {"address_id": "A002"}),
            ("place_order", {"confirmation_id": "CNF123", "confirm_high_value": True}),
        ])

    def test_multi_turn_make_it_two_and_first_turn_confirm_blocked(self):
        # First-turn confirm with empty history must NOT place an order
        self.chat("Confirm place order to my first address")
        self.assertNotIn("place_order", [name for name, _ in self.calls])

        # "make it two" with empty cart asks a clarifying question
        self.results["view_cart"] = {"items": [], "totals": {"total": 0}}
        empty_events = self.chat("make it two")
        self.assertIn("?", empty_events[-2]["delta"])

        # "make it two" with item in cart calls update_cart_item(qty=2)
        self.results["view_cart"] = {"items": [{"id": "D0123", "name": "Dal Rice", "qty": 1}], "totals": {"total": 200}}
        self.results["update_cart_item"] = {"items": [{"id": "D0123", "name": "Dal Rice", "qty": 2}], "totals": {"total": 400}}
        self.chat("make it two")
        self.assertEqual(self.calls[-1], ("update_cart_item", {"item_id": "D0123", "qty": 2}))

    def test_swap_matches_named_item_and_adds_before_removing(self):
        self.results["view_cart"] = {
            "restaurant_id": "R005",
            "restaurant_name": "Tadka",
            "items": [
                {"id": "D1", "name": "Paneer Tikka", "qty": 1},
                {"id": "D2", "name": "Jeera Rice", "qty": 1},
            ],
            "totals": {"total": 400},
        }
        self.results["get_menu"] = {
            "dishes": [
                {"id": "D1", "name": "Paneer Tikka", "price": 250, "spice_level": 4},
                {"id": "D3", "name": "Dal Makhani", "price": 220, "spice_level": 1},
            ]
        }
        self.results["add_to_cart"] = {"items": [{"id": "D1"}, {"id": "D2"}, {"id": "D3"}], "totals": {"total": 620}}
        self.results["remove_from_cart"] = {"items": [{"id": "D2"}, {"id": "D3"}], "totals": {"total": 370}}
        events = self.chat("swap paneer for something less spicy")
        self.assertEqual(self.calls[-2:], [
            ("add_to_cart", {"dish_id": "D3", "qty": 1}),
            ("remove_from_cart", {"item_id": "D1"}),
        ])
        self.assertIn("Swapped Paneer Tikka for Dal Makhani", events[-2]["delta"])

    def test_hinglish_queries(self):
        self.assertEqual(intent("kuch meetha mangwao"), ("search_restaurants", {"cuisine": "Desserts"}))
        self.assertEqual(
            intent("teekha veg 300 ke andar jaldi bhejo"),
            ("search_restaurants", {"budget": 300, "cuisine": "North Indian", "veg": True, "sort": "delivery_time", "max_delivery_mins": 35}),
        )

    def test_messy_typing_and_constraints(self):
        for message, args in [
            ("Can you orderbiryani for me?", {"cuisine": "Biryani"}),
            ("order biryani for me", {"cuisine": "Biryani"}),
            ("biriyani pls", {"cuisine": "Biryani"}),
            ("biryani under 300", {"cuisine": "Biryani", "budget": 300}),
            ("veg dinner for 2", {"cuisine": "North Indian", "veg": True, "meal": "dinner", "people": 2}),
            ("spicy chinese", {"cuisine": "Chinese"}),
            ("healthy lunch under 250", {"cuisine": "Healthy", "budget": 250}),
        ]:
            with self.subTest(message=message):
                self.assertEqual(intent(message), ("search_restaurants", args))

    def test_budget_checked_against_menu_prices(self):
        self.results["get_menu"] = {"dishes": [{"id": "D1", "name": "Chicken Biryani", "price": 249}]}
        events = self.chat("biryani under 300")
        self.assertIn("Chicken Biryani ₹249", events[-2]["delta"])
        self.results["get_menu"] = {"dishes": [{"id": "D1", "name": "Chicken Biryani", "price": 450}]}
        events = self.chat("biryani under 300")
        self.assertIn("Nothing under ₹300 — cheapest I found is ₹450", events[-2]["delta"])

    def test_veg_dinner_for_two_answer(self):
        events = self.chat("veg dinner for 2")
        self.assertEqual(self.calls[-1], ("search_restaurants",
                                          {"cuisine": "North Indian", "veg": True}))
        self.assertIn("Veg dinner picks: Tadka", events[-2]["delta"])
        self.assertIn("Good for 2", events[-2]["delta"])

    def test_nonsense_and_followups(self):
        self.results["search_restaurants"] = {"restaurants": [], "total": 0}
        events = self.chat("asdf qwer")
        self.assertIn("couldn’t find “asdf qwer”", events[-2]["delta"])
        self.results["search_restaurants"] = {"restaurants": [
            {"id": "R005", "name": "Tadka", "rating": 4.8, "delivery_mins": 25, "price_band": 2},
        ], "total": 1}
        self.chat("yes", "find biryani")
        self.assertEqual(self.calls[-1], ("get_menu", {"restaurant_id": "R005"}))
        events = self.chat("track my order")
        self.assertIn("Orders below", events[-2]["delta"])

    def test_mood_and_vague_get_comfort_picks(self):
        for message in ["Hi i am unhappy and want to order something!",
                        "surprise me", "I had a long day"]:
            with self.subTest(message=message):
                events = self.chat(message)
                self.assertEqual(self.calls[-1], ("search_restaurants",
                                                  {"cuisine": "North Indian"}))
                self.assertIn("Comfort picks: Tadka", events[-2]["delta"])
                self.assertNotIn("couldn’t find", events[-2]["delta"])

    def test_coupon_error_is_human(self):
        self.results["apply_coupon"] = "Error executing tool apply_coupon: Coupon already used"
        events = self.chat("apply TWIGGY50")
        self.assertIn("TWIGGY50 is already used on this account", events[-2]["delta"])
        self.assertNotIn("Error executing tool", events[-2]["delta"])
