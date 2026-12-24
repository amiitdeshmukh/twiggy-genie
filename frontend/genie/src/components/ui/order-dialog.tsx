"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function OrderDialog({ title, description, icon, pending, onClose, children }: {
  title: string; description: string; icon: ReactNode; pending?: boolean; onClose: () => void; children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/45" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-3xl border border-border bg-card shadow-xl outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:w-[min(40rem,calc(100%-3rem))] sm:-translate-1/2 sm:rounded-3xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!document.querySelector('[role="dialog"]') && document.activeElement === document.body) {
              document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message Genie"]')?.focus();
            }
          }}>
          <header className="relative flex shrink-0 items-center gap-3 border-b border-border px-5 py-5 pr-16 sm:px-7">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-primary">{icon}</span>
            <div>
              <Dialog.Title className="text-xl leading-tight font-semibold tracking-tight">{title}</Dialog.Title>
              <Dialog.Description className="mt-0.5 text-sm text-muted-foreground">{description}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Close" disabled={pending}
                className="absolute top-4 right-4"><X /></Button>
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
