// Food photography from Unsplash (images.unsplash.com). Patterns studied from
// Blinkit/Zomato/Swiggy/EatClub; photos and code are our own. See
// docs/design-reference.md for attribution and the measured design system.
const photo = (id: string, width = 800) =>
  `https://images.unsplash.com/photo-${id}?w=${width}&q=80&auto=format&fit=crop`;

export const cuisinePhotos: Record<string, string> = {
  Biryani: photo("1563379091339-03b21ab4a4f8", 400),
  "North Indian": photo("1585937421612-70a008356fbe", 400),
  "South Indian": photo("1630383249896-424e482df921", 400),
  Chinese: photo("1585032226651-759b368d7246", 400),
  "Street Food": photo("1601050690597-df0568f70950", 400),
  Healthy: photo("1512621776951-a57141f2eefd", 400),
  Desserts: photo("1551024506-0bccd828d307", 400),
  Seafood: photo("1615141982883-c7ad0e69fd62", 400),
};

// Each group stays on-topic: a Desserts restaurant never gets a curry photo.
const groups: [RegExp, string[]][] = [
  [/biryani|pulao/i, ["1563379091339-03b21ab4a4f8", "1589302168068-964664d93dc0", "1606491956689-2ea866880c84"]],
  [/dosa|idli|uttapam|sambar|south/i, ["1630383249896-424e482df921", "1589301760014-d929f3979dbc"]],
  [/noodle|hakka|schezwan|manchurian|chinese|ramen/i, ["1585032226651-759b368d7246", "1569718212165-3a8278d5f624", "1621996346565-e3dbc646d9a9"]],
  [/chaat|samosa|pav|vada|street|snack/i, ["1601050690597-df0568f70950", "1604908176997-125f25cc6f3d"]],
  [/salad|healthy|quinoa|sprout/i, ["1512621776951-a57141f2eefd", "1476224203421-9ac39bcb3327", "1546069901-ba9599a7e63c"]],
  [/jamun|dessert|sweet|cake|brownie|ice ?cream|kulfi|rasmalai|halwa|kheer/i,
    ["1551024506-0bccd828d307", "1578985545062-69928b1d9587", "1563805042-7684c019e1cb", "1565958011703-44f9829ba187"]],
  [/fish|prawn|seafood|crab/i, ["1615141982883-c7ad0e69fd62", "1559742811-822873691df8", "1559847844-5315695dadae"]],
  [/pizza/i, ["1513104890138-7c749659a591"]],
  [/burger|sandwich/i, ["1568901346375-23c9450c58cd"]],
  [/paneer|curry|masala|butter chicken|dal|north|tikka|kebab|indian/i,
    ["1631452180519-c014fe946bc7", "1585937421612-70a008356fbe", "1565557623262-b51c2513a641"]],
  [/thali|meal|combo|bowl|rice/i, ["1546833999-b9f581a1996d", "1512058564366-18510be2db19", "1547592180-85f173990554"]],
  [/soup/i, ["1547592166-23ac45744acd"]],
];

const fallbacks = [
  "1589302168068-964664d93dc0", "1565557623262-b51c2513a641",
  "1546833999-b9f581a1996d", "1504674900247-0877df9cc836",
];

function hash(text: string) {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

function pick(id: string, text: string, width: number) {
  const group = groups.find(([pattern]) => pattern.test(text));
  const pool = group ? group[1] : fallbacks;
  return photo(pool[hash(id) % pool.length], width);
}

/** Photo for a restaurant, chosen by its cuisines, varied by id. */
export const restaurantPhoto = (id: string, cuisines: string[], width = 800) =>
  pick(id, cuisines.join(" "), width);

/** Photo for a dish, chosen by name/category keywords. */
export const dishPhoto = (id: string, name: string, category = "", width = 400) =>
  pick(id, `${name} ${category}`, width);

export const loginPhoto = photo("1589302168068-964664d93dc0", 1200);
