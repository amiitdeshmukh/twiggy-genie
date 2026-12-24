"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function OrderDialog({ title, description, pending, onClose, children }: {
  title: string; description: string; pending?: boolean; onClose: () => void; children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="order-overlay fixed inset-0 z-40 bg-foreground/45" />
        <Dialog.Content
          className="order-dialog fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-2xl border border-border bg-card outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:w-[min(36rem,calc(100%-3rem))] sm:-translate-1/2 sm:rounded-2xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!document.querySelector('[role="dialog"]') && document.activeElement === document.body) {
              document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message Genie"]')?.focus();
            }
          }}>
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <Dialog.Title className="text-lg font-bold tracking-tight">{title}</Dialog.Title>
              <Dialog.Description className="text-[13px] text-muted-foreground">{description}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Close" disabled={pending}><X /></Button>
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
