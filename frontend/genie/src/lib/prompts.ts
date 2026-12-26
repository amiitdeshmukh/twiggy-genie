/* Cuisine order and Genie suggestions, built from what the delivery city has. */
const cuisineOrder = [
  "Biryani", "North Indian", "South Indian", "Chinese", "Street Food", "Seafood", "Healthy", "Desserts",
];

export const cityCuisines = (rows: { cuisines: string[] }[] | null) =>
  cuisineOrder.filter((name) => rows?.some((row) => row.cuisines.includes(name)));

export function cityPrompts(cuisines: string[]) {
  if (!cuisines.length) return ["Something sweet", "Veg dinner for 2", "Biryani under ₹300"];
  const [first, second = first, third = second] = cuisines;
  return [`${first} under ₹300`, `Veg ${second} for 2`, `Quick ${third}`];
}
