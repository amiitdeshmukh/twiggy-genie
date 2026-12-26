// Food photography from Unsplash (images.unsplash.com), one small pool per
// restaurant cuisine. Menu rows have no photos: stock shots can't match dishes.
// See docs/design-reference.md for attribution.
const photo = (id: string, width = 800) =>
  `https://images.unsplash.com/photo-${id}?w=${width}&q=80&auto=format&fit=crop`;

const cuisinePhotos: Record<string, string[]> = {
  Biryani: ["1563379091339-03b21ab4a4f8", "1589302168068-964664d93dc0"],
  "South Indian": ["1630383249896-424e482df921", "1589301760014-d929f3979dbc"],
  "North Indian": ["1631452180519-c014fe946bc7", "1585937421612-70a008356fbe", "1565557623262-b51c2513a641"],
  Chinese: ["1585032226651-759b368d7246", "1569718212165-3a8278d5f624"],
  "Street Food": ["1601050690597-df0568f70950", "1606491956689-2ea866880c84"],
  Healthy: ["1512621776951-a57141f2eefd", "1546069901-ba9599a7e63c", "1547592180-85f173990554"],
  Desserts: ["1551024506-0bccd828d307", "1578985545062-69928b1d9587", "1563805042-7684c019e1cb", "1565958011703-44f9829ba187"],
  Seafood: ["1559742811-822873691df8", "1559847844-5315695dadae"],
};

function hash(text: string) {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

/** Photo for a restaurant, chosen by cuisine, varied by id. */
export function restaurantPhoto(id: string, cuisines: string[], width = 800) {
  const pool = cuisinePhotos[cuisines[0]] ?? cuisinePhotos["North Indian"];
  return photo(pool[hash(id) % pool.length], width);
}

export const cuisinePhoto = (cuisine: string) =>
  photo((cuisinePhotos[cuisine] ?? cuisinePhotos["North Indian"])[0], 240);

export const loginPhoto = photo("1589302168068-964664d93dc0", 1200);
