const diets: Record<string, { label: string; color: string }> = {
  veg: { label: "Vegetarian", color: "text-green-500" },
  nonveg: { label: "Non-vegetarian", color: "text-red-500" },
  egg: { label: "Contains egg", color: "text-amber-500" },
};

export function DietMark({ type }: { type: string }) {
  const diet = diets[type];
  if (!diet) return null;
  return (
    <span role="img" aria-label={diet.label} title={diet.label}
      className={`mt-[3px] grid size-3.5 shrink-0 place-items-center rounded-[3px] border ${diet.color}`}>
      <span className="size-1.5 rounded-full bg-current" />
    </span>
  );
}
