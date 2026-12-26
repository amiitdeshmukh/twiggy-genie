"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Copy, ExternalLink } from "lucide-react";
import { GenieGlyph } from "@/components/food/genie-glyph";
import { Login, Wordmark } from "@/components/screens/login";
import { Button } from "@/components/ui/button";
import { saveSession, useSession } from "@/lib/session";

const url = process.env.NEXT_PUBLIC_MCP_URL || "http://127.0.0.1:8000/mcp";
const tools = [
  "search_restaurants", "get_menu", "add_to_cart", "view_cart", "update_cart_item",
  "remove_from_cart", "apply_coupon", "list_addresses", "place_order", "track_order",
];
const prompts = [
  "Find a veg biryani under ₹400",
  "Add the best rated one to my cart",
  "Apply a coupon and show me the total",
  "Order it to my home address, then track it",
];

type App = {
  name: string;
  hint: string;
  steps: string[];
  // One-click apps get a link; terminal apps get a command to paste.
  link?: (token: string) => string;
  command?: (token: string) => string;
};

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const apps: App[] = [
  {
    name: "Cursor",
    hint: "One click",
    link: (token) => "cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config="
      + encodeURIComponent(btoa(JSON.stringify({ url, headers: auth(token) }))),
    steps: ["Press the button on the computer that has Cursor.", "Cursor asks to add Twiggy. Press Install.",
      "Open a new chat in Cursor."],
  },
  {
    name: "VS Code",
    hint: "One click",
    link: (token) => "vscode:mcp/install?"
      + encodeURIComponent(JSON.stringify({ name: "twiggy", type: "http", url, headers: auth(token) })),
    steps: ["Press the button on the computer that has VS Code.", "VS Code shows Twiggy. Press Install.",
      "Open Copilot Chat and choose Agent."],
  },
  {
    name: "Claude Code",
    hint: "Terminal command",
    command: (token) => `claude mcp add --transport http twiggy ${url} --header "Authorization: Bearer ${token}"`,
    steps: ["Copy the command.", "Paste it in your terminal and press Enter.", "Start Claude with: claude"],
  },
  {
    name: "Codex",
    hint: "Terminal commands",
    command: (token) => `export TWIGGY_TOKEN=${token}\ncodex mcp add twiggy --url ${url} --bearer-token-env-var TWIGGY_TOKEN`,
    steps: ["Copy the commands.", "Paste them in your terminal and press Enter.",
      "Start Codex in the same window with: codex"],
  },
];

function CopyButton({ value, label, className }: { value: string; label: string; className?: string }) {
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
    <Button type="button" variant="outline" onClick={copy} aria-live="polite"
      className={`h-10 rounded-xl px-4 font-bold shadow-none ${className ?? ""}`}>
      {status === "Copied" ? <Check /> : <Copy />}{status || label}
    </Button>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <ol aria-label="Progress" className="grid grid-cols-3 gap-2">
      {["Choose app", "Connect", "Try it"].map((label, index) => (
        <li key={label} aria-current={index === step ? "step" : undefined}>
          <span aria-hidden className={`block h-1 rounded-full ${index <= step ? "bg-primary" : "bg-border"}`} />
          <span className={`mt-2 block text-meta font-bold ${index === step ? "text-foreground" : "text-muted-foreground"}`}>
            {index + 1}. {label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Advanced({ token }: { token: string }) {
  return (
    <details className="mt-6 rounded-2xl border border-border px-4 py-3">
      <summary className="cursor-pointer text-meta font-bold text-muted-foreground">Advanced (developers)</summary>
      <dl className="mt-3 space-y-3 text-meta">
        <div>
          <dt className="text-muted-foreground">MCP server (Streamable HTTP)</dt>
          <dd className="mt-1 font-mono break-all">{url}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Header</dt>
          <dd className="mt-1 font-mono break-all">Authorization: Bearer {token.slice(0, 4)}…</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Ten tools</dt>
          <dd className="mt-1 font-mono break-words">{tools.join(", ")}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyButton label="Copy address" value={url} />
        <CopyButton label="Copy key" value={token} />
      </div>
    </details>
  );
}

function ConnectStep({ app, token }: { app: App; token: string }) {
  const command = app.command?.(token);
  return (
    <>
      <ol className="mt-5 space-y-3">
        {app.steps.map((text, index) => (
          <li key={text} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-meta font-bold text-accent-foreground">
              {index + 1}
            </span>
            <span className="pt-0.5">{text}</span>
          </li>
        ))}
      </ol>
      {app.link && (
        <a href={app.link(token)}
          className="mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-extrabold text-primary-foreground">
          Add to {app.name}<ExternalLink size={18} aria-hidden />
        </a>
      )}
      {command && (
        <div className="mt-6 rounded-2xl bg-card p-4">
          {/* Show only the start of the key so it is safe to share a screen. */}
          <pre className="font-mono text-meta whitespace-pre-wrap [overflow-wrap:anywhere]">
            {command.replaceAll(token, `${token.slice(0, 4)}…`)}
          </pre>
          <CopyButton label="Copy" value={command} className="mt-3 w-full" />
        </div>
      )}
      <p className="mt-3 text-meta text-muted-foreground">
        This includes your private key, so don&apos;t share it. It works for 24 hours.
      </p>
      <Advanced token={token} />
    </>
  );
}

export default function Connect() {
  const { session } = useSession();
  const [step, setStep] = useState(0);
  const [app, setApp] = useState(apps[0]);
  const go = (next: number) => { setStep(next); window.scrollTo(0, 0); };

  if (step === 1 && !session) return <Login onLogin={saveSession} />;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10">
      <header className="flex h-14 items-center justify-between">
        <Wordmark />
        <Link href="/" className="flex items-center gap-1.5 text-meta font-bold text-muted-foreground">
          <ArrowLeft size={16} aria-hidden />Back to app
        </Link>
      </header>
      <div className="mt-2"><Progress step={step} /></div>

      {step === 0 && (
        <section className="mt-8">
          <h1 className="text-title font-extrabold tracking-tight">Order food from your AI app</h1>
          <p className="mt-2 text-muted-foreground">
            Claude and ChatGPT can&apos;t connect yet. Just want to order?
          </p>
          <Link href="/" className="mt-3 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-extrabold text-primary-foreground">
            <GenieGlyph size={20} />Ask Genie in the app
          </Link>
          <h2 className="mt-8 text-name font-bold">For developers</h2>
          <p className="mt-1 text-meta text-muted-foreground">Connect a coding tool you already use.</p>
          <ul className="mt-4 space-y-3">
            {apps.map((choice) => (
              <li key={choice.name}>
                <button type="button" onClick={() => { setApp(choice); go(1); }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card px-4 py-4 text-left hover:border-primary">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent font-extrabold text-accent-foreground">
                    {choice.name[0]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-name font-bold">{choice.name}</span>
                    <span className="block text-meta text-muted-foreground">{choice.hint}</span>
                  </span>
                  <ChevronRight className="text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {step === 1 && session && (
        <section className="mt-8">
          <h1 className="text-title font-extrabold tracking-tight">Connect {app.name}</h1>
          <p className="mt-2 text-muted-foreground">Signed in as {session.user.name}.</p>
          <ConnectStep app={app} token={session.token} />
          <div className="mt-6 flex gap-3">
            <Button variant="outline" className="h-12 rounded-xl px-5 font-bold" onClick={() => go(0)}>Back</Button>
            <Button className="h-12 flex-1 rounded-xl font-extrabold" onClick={() => go(2)}>
              Done, next<ArrowRight aria-hidden />
            </Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="mt-8">
          <h1 className="text-title font-extrabold tracking-tight">Now just ask</h1>
          <p className="mt-2 text-muted-foreground">
            Paste one of these into {app.name}. Your cart and orders also show up here in Twiggy.
          </p>
          <ul className="mt-5 space-y-3">
            {prompts.map((prompt) => (
              <li key={prompt} className="flex items-center gap-3 rounded-2xl bg-card py-2 pr-2 pl-4">
                <span className="min-w-0 flex-1">{prompt}</span>
                <CopyButton label="Copy" value={prompt} />
              </li>
            ))}
          </ul>
          <div className="mt-6 flex gap-3">
            <Button variant="outline" className="h-12 rounded-xl px-5 font-bold" onClick={() => go(1)}>Back</Button>
            <Link href="/" className="flex h-12 flex-1 items-center justify-center rounded-xl bg-primary font-extrabold text-primary-foreground">
              Open Twiggy
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
