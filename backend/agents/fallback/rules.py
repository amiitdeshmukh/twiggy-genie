"""Declarative rules, patterns and text constants for the fallback concierge."""
import re

CITIES = r"bengaluru|mumbai|delhi|hyderabad|chennai|pune"

# Order matters: a specific dish/cuisine beats a modifier (spicy biryani = Biryani).
CRAVINGS: dict[str, str] = {
    "Biryani": "biryani|biryanis|pulao",
    "Chinese": "chinese|noodles|momos|hakka|schezwan|manchurian|ramen",
    "Desserts": (
        "sweet|sweets|dessert|desserts|mithaas|meetha|meethi|ice cream|cake|"
        "brownie|gulab jamun|rasmalai|kulfi|chocolate|halwa|kheer"
    ),
    "South Indian": "south indian|breakfast|nashta|dosa|idli|uttapam|sambar",
    "Street Food": "street food|snack|snacks|chaat|samosa|pav bhaji|vada pav",
    "Seafood": "seafood|fish|prawn|prawns|crab",
    "Healthy": "healthy|light|halka|diet|salad|protein|quinoa",
    "North Indian": (
        "north indian|paneer|butter chicken|spicy|masaledar|teekha|chatpata|"
        "curry|tikka|kebab|dal makhani|thali"
    ),
}

CHECKOUT = "place order to my first address"
MOOD = (
    r"unhappy|sad|feeling down|down today|tired|stressed|stress|bored|"
    r"bad day|long day|comfort|cheer me|celebrat\w*|surprise me|bhook\w*|"
    r"anything|whatever|you choose|you pick|don t know|not sure|no idea|kuch bhi"
)
HELP = (
    "I can find food by craving, cuisine or budget — try “something sweet”, "
    "“biryani under ₹300”, “veg dinner for 2”, or “show my cart”."
)
OFFERS_TEXT = (
    "Today: TWIGGY50 — 50% off up to ₹100 · FREEDEL — free delivery · "
    "FIRSTORDER — ₹75 off over ₹299. Add dishes, then say “apply TWIGGY50”."
)
TRACK_HELP_TEXT = (
    "Tap Orders below for your latest tracking, "
    "or send me the order ID and I’ll check it here."
)
FILLER = (
    r"\b(find|search for|search|show me|show|i want|i need|something|anything|"
    r"please|pls|give me|get me|order|food|eat|hungry|restaurants?|places?|"
    r"i'd like|i would like|can you|could you|can i get|for me|near me|"
    r"i am craving|i'm craving|i feel like|looking for|want|need|get|"
    r"kuch|mangwa\w*|bhej\w*|khana|chahiye|karo|kar do|yaar|bhai|ke|andar|mein)\b"
)
VOCAB = (
    "order biryani veg vegetarian sweet spicy healthy chinese dessert dinner "
    "lunch breakfast chaat pizza burger track cart menu apply coupon "
    "biryani paneer dosa noodles momos salad thali kebab"
).split()
NUMBER_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6}

ADDRESS_CHECKOUT = re.compile(r"(?:confirm(?: high[ -]value)? )?place order to address (a\d+)")
CARD_MENU = re.compile(r"show menu of (.+) \((r\d+)\)", re.I | re.S)
DISH_WORD_BY_CUISINE = {"Biryani": "biryani", "Desserts": "jamun"}

GREETINGS = {"hi", "hello", "hey", "help"}
FOLLOWUP_YES = {"yes", "yeah", "yep", "ok", "okay", "open it", "open", "show it"}
ADD_FIRST = {"add that", "add it", "add this", "add the first one"}
