"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  ArrowLeft, Check, Copy, Eye, EyeOff, MapPin, MinusCircle, PackageCheck, Plug,
  Receipt, Search, ShieldAlert, ShoppingBag, ShoppingCart, SlidersHorizontal, Ticket, Utensils,
} from "lucide-react";
import { accounts, Wordmark } from "@/components/login";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";

const tools = [
  [Search, "search_restaurants", "Search by cuisine or rating."],
  [Utensils, "get_menu", "Find dishes by name or category."],
  [ShoppingBag, "add_to_cart", "Add a dish to your cart."],
  [ShoppingCart, "view_cart", "Check items, fees and totals."],
  [SlidersHorizontal, "update_cart_item", "Change a dish’s quantity."],
  [MinusCircle, "remove_from_cart", "Remove a dish from your cart."],
  [Ticket, "apply_coupon", "Apply an eligible discount code."],
  [MapPin, "list_addresses", "See saved delivery addresses."],
  [Receipt, "place_order", "Place an order after confirmation."],
  [PackageCheck, "track_order", "Check the status of your order."],
] as const;

const { email, password } = accounts[0];
const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";
const curl = `curl -X POST '${api}/auth/login' \\
  -H 'Content-Type: application/json' \\
  -d '${JSON.stringify({ email, password })}'`;

function CopyButton({ value, label, chip }: { value: string; label: string; chip?: boolean }) {
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus(""), 2200);
  }

  return (
    <Button size="sm" variant="outline" onClick={copy} aria-live="polite"
      className={chip ? "rounded-full bg-accent text-accent-foreground" : "text-foreground"}>
      {status === "Copied" ? <Check /> : <Copy />}{status || label}
    </Button>
  );
}

function Step({ number, children }: { number: number; children: React.ReactNode }) {
  return (
    <h2 className="mb-2 flex items-center gap-3 text-lg font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-full bg-primary text-sm text-primary-foreground">{number}</span>
      {children}
    </h2>
  );
}

function Token({ token }: { token: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <div className="flex items-center gap-1 rounded-xl border border-border bg-background p-1.5">
        <input aria-label="Bearer token" className="min-w-0 flex-1 px-2 font-mono text-sm" readOnly
          type={visible ? "text" : "password"} value={token} />
        <Button size="icon" variant="ghost" aria-label={visible ? "Hide token" : "Show token"}
          onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</Button>
        <CopyButton label="Copy token" value={token} />
      </div>
      <p className="mt-3 flex gap-2 text-sm text-accent-foreground">
        <ShieldAlert className="size-4 shrink-0" />Keep this token private. Anyone with it can place orders as you.
      </p>
    </>
  );
}

function ClientSetup({ url }: { url: string }) {
  const [client, setClient] = useState("Cursor");
  const server = {
    ...(client === "Claude Code" && { type: "http" }),
    url,
    headers: { Authorization: "Bearer <token>" },
  };
  const inspector = client === "Inspector";
  const snippet = inspector ? "npx @modelcontextprotocol/inspector"
    : JSON.stringify({ mcpServers: { twiggy: server } }, null, 2);

  return (
    <section>
      <Step number={3}>Configure your client</Step>
      <div className="my-4 flex rounded-xl bg-muted p-1">
        {["Cursor", "Claude Code", "Inspector"].map((name) => (
          <button key={name} aria-pressed={client === name} onClick={() => setClient(name)}
            className="flex-1 rounded-lg py-2 text-xs font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-accent-foreground aria-pressed:shadow-sm sm:text-sm">
            {name}
          </button>
        ))}
      </div>
      <div className="rounded-2xl bg-foreground p-4 text-background">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-mono text-xs text-accent">
            {inspector ? "Terminal" : client === "Cursor" ? "mcp.json" : ".mcp.json"}
          </span>
          <CopyButton label={inspector ? "Copy command" : "Copy JSON"} value={snippet} />
        </div>
        <pre className="text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere] sm:text-[13px]">{snippet}</pre>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {inspector ? <>Run the command and open MCP Inspector. Choose Streamable HTTP, paste the URL and add
          the custom header <code>Authorization: Bearer &lt;token&gt;</code>. Replace &lt;token&gt; with your token,
          connect and select Tools → List Tools.</>
          : <>Replace <code>&lt;token&gt;</code> with the token from step 1. Keep the file private and out of Git.</>}
      </p>
    </section>
  );
}

const subscribe = () => () => {};

export default function Connect() {
  const { session } = useSession();
  const origin = useSyncExternalStore(subscribe, () => location.origin, () => "");
  const url = process.env.NEXT_PUBLIC_MCP_URL || origin + "/mcp-server";

  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
          <Wordmark />
          <Link href="/" className="flex items-center gap-2 text-sm font-medium hover:text-primary">
            <ArrowLeft size={16} />Back to Genie
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <p className="flex items-center gap-2 text-sm font-bold text-primary"><Plug size={17} />Remote MCP</p>
        <h1 className="mt-3 text-4xl leading-tight font-semibold tracking-[-0.055em] sm:text-5xl">
          Order from Claude, ChatGPT or Cursor
        </h1>
        <p className="mt-3 text-muted-foreground">
          Twiggy uses Bearer tokens only. OAuth is unsupported. For ChatGPT, use a bridge that can send the Authorization header.
        </p>
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
          <div className="min-w-0 divide-y divide-border rounded-3xl border border-border bg-card px-5 shadow-card sm:px-7 [&>section]:py-6">
            <section>
              <Step number={1}>Get your Bearer token</Step>
              {session ? <Token key={session.token} token={session.token} /> : <>
                <p className="mb-3 text-sm text-muted-foreground">Run this demo login in a terminal and save the token from the response.</p>
                <CopyButton label="Copy curl" value={curl} />
              </>}
            </section>
            <section>
              <Step number={2}>Copy the MCP URL</Step>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background p-2">
                <code className="min-w-0 pl-1 text-sm break-all">{url}</code>
                <CopyButton label="Copy URL" value={url} />
              </div>
            </section>
            <ClientSetup url={url} />
          </div>
          <aside className="min-w-0 rounded-3xl border border-border bg-card p-5 shadow-card sm:p-7">
            <h2 className="text-xl font-semibold tracking-tight">10 available tools</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              {tools.map(([Icon, name, description]) => (
                <li key={name} className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                    <Icon size={17} aria-hidden />
                  </span>
                  <div>
                    <code className="text-sm font-semibold">{name}</code>
                    <p className="text-sm text-muted-foreground">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
            <h2 className="mt-6 border-t border-border pt-5 font-semibold">Copy an example prompt</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {["Find veg biryani under ₹400", "Reorder my usual"].map((prompt) => (
                <CopyButton key={prompt} chip label={prompt} value={prompt} />
              ))}
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
