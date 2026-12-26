"use client";

/* The catalog lists each size or version of a dish as its own row. Show one row
   per dish and pick the version in a bottom sheet. Dish IDs stay untouched. */
import { X } from "lucide-react";
import { useRef } from "react";
import { DietMark } from "@/components/diet-mark";
import { AddControl, addButton, DishCard, Rating, type Dish, type DishActions } from "@/components/food-card";
import { Button } from "@/components/ui/button";
import { rupees } from "@/lib/api";

const versionSuffix = /\s*\((Regular|Large|Combo|Special)\)$/;

export type DishGroup = { key: string; name: string; veg_type: string; rating: number; options: Dish[] };

export function groupDishes(dishes: Dish[]): DishGroup[] {
  const groups = new Map<string, DishGroup>();
  for (const dish of dishes) {
    const name = dish.name.replace(versionSuffix, "");
    const key = `${name}|${dish.veg_type}`;
    const group = groups.get(key) ?? { key, name, veg_type: dish.veg_type, rating: 0, options: [] };
    group.rating = Math.max(group.rating, dish.rating ?? 0);
    group.options.push(dish);
    groups.set(key, group);
  }
  for (const group of groups.values()) group.options.sort((a, b) => a.price - b.price);
  return [...groups.values()].sort((a, b) => b.rating - a.rating);
}

function facts(dish: Dish) {
  const spice = dish.spice_level ?? 0;
  return [
    dish.prep_minutes && `${dish.prep_minutes} min`,
    spice >= 4 ? "Hot" : spice >= 2 ? "Medium spice" : "Mild",
    dish.allergens?.length && `Contains ${dish.allergens.join(", ")}`,
  ].filter(Boolean).join(" · ");
}

export function DishGroupRow({ group, actions }: { group: DishGroup; actions: DishActions }) {
  const sheet = useRef<HTMLDialogElement>(null);
  if (group.options.length === 1) return <DishCard row={group.options[0]} actions={actions} />;

  const first = group.options[0];
  const inCart = group.options.reduce((sum, dish) => sum + actions.qtyOf(dish.id), 0);
  return (
    <article className="flex items-center gap-3 py-4">
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => sheet.current?.showModal()}>
        <span className="flex items-start gap-1.5">
          <DietMark type={group.veg_type} />
          <span className="text-[16px] leading-snug font-bold tracking-tight">{group.name}</span>
        </span>
        <span className="mt-1.5 flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <span className="text-[15px] font-extrabold text-foreground tabular-nums">
            <span className="text-[12px] font-medium text-muted-foreground">from </span>{rupees(first.price)}
          </span>
          <Rating value={group.rating} />
          <span>· {group.options.length} options</span>
        </span>
      </button>
      {!actions.closed && (
        <button type="button" aria-label={`Choose ${group.name}`} onClick={() => sheet.current?.showModal()}
          className={addButton}>
          {inCart ? `${inCart} added` : "Choose"}
        </button>
      )}

      <dialog ref={sheet} aria-label={`${group.name} options`} className="sheet"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <form method="dialog" className="flex items-center gap-2 px-4 pt-4">
          <DietMark type={group.veg_type} />
          <h2 className="min-w-0 flex-1 text-[17px] font-bold tracking-tight">{group.name}</h2>
          <button aria-label="Close" className="grid size-8 place-items-center rounded-full bg-muted">
            <X size={16} aria-hidden />
          </button>
        </form>
        <ul className="divide-y divide-border px-4">
          {group.options.map((dish) => (
            <li key={dish.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                  {dish.name.match(versionSuffix)?.[1] ?? "Standard"}
                  {typeof dish.rating === "number" && <span className="text-[12px]"><Rating value={dish.rating} /></span>}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">{facts(dish)}</p>
              </div>
              <span className="text-[14px] font-extrabold tabular-nums">{rupees(dish.price)}</span>
              <AddControl dish={dish} actions={actions} />
            </li>
          ))}
        </ul>
        <form method="dialog" className="px-4 pt-2 pb-4">
          <Button className="h-11 w-full rounded-xl font-bold">
            {inCart ? `Done · ${inCart} added` : "Done"}
          </Button>
        </form>
      </dialog>
    </article>
  );
}
