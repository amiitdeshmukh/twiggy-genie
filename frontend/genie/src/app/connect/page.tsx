"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowLeft, Check, Copy, Eye, EyeOff, ShieldAlert } from "lucide-react";
import { accounts, Wordmark } from "@/components/login";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";

const tools = [
  ["search_restaurants", "Filter cuisine or rating"],
  ["get_menu", "Find menu items"],
  ["add_to_cart", "Add a dish"],
  ["view_cart", "See items and totals"],
  ["update_cart_item", "Change quantity"],
  ["remove_from_cart", "Remove a dish"],
  ["apply_coupon", "Apply a discount"],
  ["list_addresses", "List saved addresses"],
  ["place_order", "Place confirmed order"],
  ["track_order", "Check delivery status"],
] as const;

const { email, password } = accounts[0];
const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";
const curl = `curl -X POST '${api}/auth/login' \\
  -H 'Content-Type: application/json' \\
  -d '${JSON.stringify({ email, password })}'`;

function CopyButton({ value, label }: { value: string; label: string }) {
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
      className="h-8 rounded-lg bg-card px-2.5 shadow-none">
      {status === "Copied" ? <Check /> : <Copy />}{status || label}
    </Button>
  );
}

function Step({ number, children }: { number: number; children: React.ReactNode }) {
  return (
    <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
      <span className="mr-2 text-primary">{number}.</span>{children}
    </h2>
  );
}

function Token({ token }: { token: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <div className="flex items-center gap-1 rounded-lg border border-border bg-muted p-1">
        <input aria-label="Bearer token" className="min-w-0 flex-1 truncate px-2 font-mono text-[12.5px]" readOnly
          type={visible ? "text" : "password"} value={token} />
        <Button size="icon" variant="ghost" aria-label={visible ? "Hide token" : "Show token"}
          onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</Button>
        <CopyButton label="Copy token" value={token} />
      </div>
      <p className="mt-2 flex gap-1.5 text-xs text-muted-foreground">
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
      <Step number={3}>Configure your client — developer config</Step>
      <div className="mb-2 flex border-b border-border">
        {["Cursor", "Claude Code", "Inspector"].map((name) => (
          <button key={name} aria-pressed={client === name} onClick={() => setClient(name)}
            className="-mb-px flex-1 border-b-2 border-transparent py-2 text-xs font-semibold text-muted-foreground aria-pressed:border-primary aria-pressed:text-foreground">
            {name}
          </button>
        ))}
      </div>
      <div className="rounded-lg bg-muted p-3 font-mono text-[11.5px]">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-muted-foreground">
            {inspector ? "Terminal" : client === "Cursor" ? "mcp.json" : ".mcp.json"}
          </span>
          <CopyButton label={inspector ? "Copy command" : "Copy JSON"} value={snippet} />
        </div>
        <pre className="leading-[1.45] whitespace-pre-wrap [overflow-wrap:anywhere]">{snippet}</pre>
      </div>
      <p className="mt-2 text-muted-foreground">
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
        <div className="mx-auto flex h-13 max-w-7xl items-center justify-between px-3 sm:px-4">
          <Wordmark />
          <Link href="/" className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-medium hover:bg-muted">
            <ArrowLeft size={14} />Back to Genie
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-5 text-[13px] sm:px-4 sm:py-6">
        <h1 className="text-xl font-bold tracking-tight">Connect to Twiggy MCP</h1>
        <p className="mt-1 text-muted-foreground">
          Use a Bearer token in Cursor or Claude Code. ChatGPT needs a bridge that sends the Authorization header. OAuth is unsupported.
        </p>
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="min-w-0 divide-y divide-border rounded-2xl border border-border bg-card px-4 [&>section]:py-3.5">
            <section>
              <Step number={1}>Get your Bearer token</Step>
              {session ? <Token key={session.token} token={session.token} /> : <>
                <p className="mb-2 text-muted-foreground">Run this demo login in a terminal and save the returned token.</p>
                <CopyButton label="Copy curl" value={curl} />
              </>}
            </section>
            <section>
              <Step number={2}>Copy the MCP URL</Step>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-2">
                <code className="min-w-0 flex-1 pl-1 text-[12px] break-all">{url}</code>
                <CopyButton label="Copy URL" value={url} />
              </div>
            </section>
            <ClientSetup url={url} />
          </div>
          <aside className="min-w-0 rounded-2xl border border-border bg-card p-4">
            <h2 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">10 available tools</h2>
            <dl className="mt-2 divide-y divide-border border-y border-border">
              {tools.map(([name, description]) => (
                <div key={name} className="grid grid-cols-[9.25rem_minmax(0,1fr)] gap-x-2 py-2 max-[380px]:grid-cols-1">
                  <dt className="font-mono">{name}</dt>
                  <dd className="text-muted-foreground">{description}</dd>
                </div>
              ))}
            </dl>
            <h2 className="mt-4 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Copy an example prompt</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {["Find veg biryani under ₹400", "Add the best-rated one to my cart"].map((prompt) => (
                <CopyButton key={prompt} label={prompt} value={prompt} />
              ))}
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
