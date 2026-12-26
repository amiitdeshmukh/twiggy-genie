"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Copy, ExternalLink, Trash2 } from "lucide-react";
import { Wordmark } from "@/components/screens/login";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

const serverUrl = process.env.NEXT_PUBLIC_MCP_URL || "http://127.0.0.1:8000/mcp";
const prompts = [
  "Find a veg biryani under ₹400",
  "Add the best rated one to my cart",
  "Apply a coupon and show me the total",
  "Order it to my home address, then track it",
];

type ClientApp = {
  name: string;
  hint: string;
  steps: string[];
  installLink?: string;
};

const clients: ClientApp[] = [
  {
    name: "ChatGPT",
    hint: "Paste link · sign in · Approve",
    steps: [
      "Open ChatGPT → Settings → Apps & Connectors → Add custom server.",
      "Name it Twiggy Genie, paste the link below, and leave sign-in as OAuth.",
      "Tick the confirmation box, tap Create, then sign in to Twiggy and tap Approve.",
    ],
  },
  {
    name: "Claude",
    hint: "Paste link · sign in · Approve",
    steps: [
      "Open Claude → Settings → Connectors → Add custom connector.",
      "Paste the link below and tap Continue.",
      "Sign in to Twiggy when asked and tap Approve.",
    ],
  },
  {
    name: "Cursor",
    hint: "One click · sign in · Approve",
    installLink: "cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config="
      + encodeURIComponent(btoa(JSON.stringify({ url: serverUrl }))),
    steps: [
      "Tap Add to Cursor below (or paste the link in Settings → Tools).",
      "Tap Install when Cursor asks.",
      "Sign in to Twiggy and tap Approve.",
    ],
  },
];

type Connection = {
  client_id: string;
  name: string;
  connected_at: number;
  expires_at: number;
};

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

function ConnectedApps({ token }: { token: string }) {
  const [items, setItems] = useState<Connection[]>([]);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(() => {
    api<{ connections: Connection[] }>("/auth/connections", {}, token)
      .then((data) => setItems(data.connections))
      .catch(() => {});
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function revoke(clientId: string) {
    setBusyId(clientId);
    try {
      await api(`/auth/connections/${encodeURIComponent(clientId)}`, { method: "DELETE" }, token);
      setItems((prev) => prev.filter((item) => item.client_id !== clientId));
    } finally {
      setBusyId("");
    }
  }

  if (!items.length) return null;

  return (
    <section className="mt-8">
      <h2 className="text-name font-bold">Connected apps</h2>
      <ul className="mt-3 space-y-2">
        {items.map((conn) => (
          <li key={conn.client_id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-bold">{conn.name}</p>
              <p className="text-meta text-muted-foreground">
                Connected {new Date(conn.connected_at * 1000).toLocaleDateString()}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={busyId === conn.client_id}
              onClick={() => void revoke(conn.client_id)} className="h-9 rounded-xl px-3 font-bold text-destructive">
              <Trash2 size={14} aria-hidden />Revoke
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AdvancedDeveloperSection({ token }: { token?: string }) {
  const claudeCmd = token
    ? `claude mcp add --transport http twiggy ${serverUrl} --header "Authorization: Bearer ${token}"`
    : `claude mcp add --transport http twiggy ${serverUrl}`;
  const jsonSnippet = JSON.stringify({
    mcpServers: {
      twiggy: {
        type: "http",
        url: serverUrl,
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      },
    },
  }, null, 2);

  return (
    <details className="mt-6 rounded-2xl border border-border px-4 py-3">
      <summary className="cursor-pointer text-meta font-bold text-muted-foreground">
        Advanced (for developers)
      </summary>
      <div className="mt-3 space-y-3 text-meta">
        <div>
          <p className="text-muted-foreground">MCP Streamable HTTP endpoint</p>
          <p className="mt-1 font-mono break-all">{serverUrl}</p>
        </div>
        {token && (
          <div>
            <p className="text-muted-foreground">Bearer token (24h fallback)</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="font-mono">{token.slice(0, 6)}…</code>
              <CopyButton label="Copy token" value={token} />
            </div>
          </div>
        )}
        <div>
          <p className="text-muted-foreground">Claude Code CLI</p>
          <pre className="mt-1 rounded-xl bg-muted p-3 font-mono text-[12px] whitespace-pre-wrap [overflow-wrap:anywhere]">
            {token ? claudeCmd.replaceAll(token, `${token.slice(0, 4)}…`) : claudeCmd}
          </pre>
          <CopyButton label="Copy command" value={claudeCmd} className="mt-2" />
        </div>
        <div>
          <p className="text-muted-foreground">JSON config</p>
          <pre className="mt-1 rounded-xl bg-muted p-3 font-mono text-[12px] whitespace-pre-wrap [overflow-wrap:anywhere]">
            {token ? jsonSnippet.replaceAll(token, "<token>") : jsonSnippet}
          </pre>
          <CopyButton label="Copy JSON" value={jsonSnippet} className="mt-2" />
        </div>
      </div>
    </details>
  );
}

export default function Connect() {
  const { session } = useSession();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState(clients[0]);
  const go = (next: number) => { setStep(next); window.scrollTo(0, 0); };

  return (
    <main className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10">
      <header className="flex h-16 items-center justify-between">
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
            Pick your app — sign in once and tap Approve. No setup files needed.
          </p>
          <ul className="mt-5 space-y-3">
            {clients.map((choice) => (
              <li key={choice.name}>
                <button type="button" onClick={() => { setSelected(choice); go(1); }}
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
          {session && <ConnectedApps token={session.token} />}
          <AdvancedDeveloperSection token={session?.token} />
        </section>
      )}

      {step === 1 && (
        <section className="mt-8">
          <h1 className="text-title font-extrabold tracking-tight">Connect {selected.name}</h1>
          <ol className="mt-5 space-y-3">
            {selected.steps.map((text, index) => (
              <li key={text} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-meta font-bold text-accent-foreground">
                  {index + 1}
                </span>
                <span className="pt-0.5">{text}</span>
              </li>
            ))}
          </ol>

          <div className="mt-6 rounded-2xl border border-border bg-card p-4">
            <p className="text-meta font-semibold text-muted-foreground">Twiggy server link</p>
            <p className="mt-1 font-mono text-meta break-all">{serverUrl}</p>
            <CopyButton label="Copy link" value={serverUrl} className="mt-3 w-full" />
          </div>

          {selected.installLink && (
            <a href={selected.installLink}
              className="mt-3 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-extrabold text-primary-foreground">
              Add to {selected.name}<ExternalLink size={18} aria-hidden />
            </a>
          )}

          <p className="mt-3 text-meta text-muted-foreground">
            You can disconnect any app whenever you like from the Connected apps list.
          </p>
          <AdvancedDeveloperSection token={session?.token} />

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
            Try saying one of these in {selected.name}. Your cart and orders stay in sync here too.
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
