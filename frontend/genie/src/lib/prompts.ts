/* Cuisine order and Genie suggestions, built from what the delivery city has. */
const cuisineOrder = [
  "Biryani", "North Indian", "South Indian", "Chinese", "Street Food", "Seafood", "Healthy", "Desserts",
];

export const cityCuisines = (rows: { cuisines: string[] }[] | null) =>
  cuisineOrder.filter((name) => rows?.some((row) => row.cuisines.includes(name)));

export function mealSlot(hour = new Date().getHours()) {
  if (hour >= 6 && hour < 11) return { greeting: "Good morning — what’s for breakfast?", pick: "South Indian breakfast" };
  if (hour >= 11 && hour < 16) return { greeting: "Lunchtime — what are you craving?", pick: "Quick veg lunch under ₹300" };
  if (hour >= 16 && hour < 19) return { greeting: "Evening snack cravings?", pick: "Street Food snacks" };
  if (hour >= 19 && hour < 22) return { greeting: "What’s for dinner tonight?", pick: "Veg dinner for 2" };
  return { greeting: "Late-night cravings?", pick: "Quick comfort food" };
}

export function cityPrompts(cuisines: string[]) {
  const slot = mealSlot();
  if (!cuisines.length) return [slot.pick, "Something sweet", "Biryani under ₹300"];
  const [first, second = first, third = second] = cuisines;
  return [slot.pick, `${first} under ₹300`, `Quick ${third}`];
}
