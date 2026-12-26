"use client";

import { Button } from "@/components/ui/button";

/* A cart holds one restaurant, so adding from another needs a yes or no. */
export function ReplaceCart({ from, dish, onKeep, onReplace }: {
  from?: string | null; dish: string; onKeep: () => void; onReplace: () => void;
}) {
  return (
    <dialog ref={(node) => { if (node && !node.open) node.showModal(); }} onClose={onKeep}
      aria-label="Start a new cart?" className="sheet">
      <div className="px-4 pt-5 pb-4">
        <h2 className="text-[17px] font-bold tracking-tight">Start a new cart?</h2>
        <p className="mt-1.5 text-[13.5px] text-muted-foreground">
          Your cart has dishes from {from ?? "another restaurant"}. Adding {dish} will remove them.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-11 rounded-xl font-bold" onClick={onKeep}>Keep cart</Button>
          <Button className="h-11 rounded-xl font-bold" onClick={onReplace}>Start new cart</Button>
        </div>
      </div>
    </dialog>
  );
}
