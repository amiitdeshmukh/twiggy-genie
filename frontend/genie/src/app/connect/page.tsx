"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, ArrowRight, Check, ChevronRight, Copy,
  ExternalLink, Link2, ShieldCheck, Sparkles, Terminal, Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Wordmark } from "@/components/screens/login";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

const LIVE_MCP_URL = "https://twiggy-backend-1nuu.onrender.com/mcp";
const envMcpUrl = process.env.NEXT_PUBLIC_MCP_URL || "";
// Cloud AI apps (ChatGPT, Claude) can only connect to a public HTTPS URL, never 127.0.0.1.
const serverUrl = envMcpUrl.startsWith("https://") ? envMcpUrl : LIVE_MCP_URL;

const prompts = [
  "Find a veg biryani under ₹400",
  "Add the best rated one to my cart",
  "Apply a coupon and show me the total",
  "Order it to my home address, then track it",
];

type ClientApp = {
  id: string;
  name: string;
  badge: string;
  badgeClass: string;
  tagline: string;
  hint: string;
  steps: { title: string; detail: string }[];
  installLink?: string;
};

const clients: ClientApp[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    badge: "GPT",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    tagline: "Web, iOS & Desktop",
    hint: "Paste link · sign in · Approve",
    steps: [
      { title: "Open custom connectors", detail: "In ChatGPT, go to Settings → Apps & Connectors → Add custom MCP server." },
      { title: "Paste the Twiggy link", detail: "Name it Twiggy Genie, paste the link below, and keep Authentication on OAuth." },
      { title: "Approve access", detail: "Tick the confirmation box, tap Create, sign in to Twiggy and tap Approve." },
    ],
  },
  {
    id: "claude",
    name: "Claude",
    badge: "CL",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    tagline: "Web, iOS & Desktop",
    hint: "Paste link · sign in · Approve",
    steps: [
      { title: "Open custom connectors", detail: "In Claude, go to Settings → Connectors → Add custom connector." },
      { title: "Paste the Twiggy link", detail: "Paste the link below into Server URL and tap Continue." },
      { title: "Approve access", detail: "Sign in to Twiggy when prompted and tap Approve." },
    ],
  },
  {
    id: "cursor",
    name: "Cursor",
    badge: "CR",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    tagline: "Desktop editor",
    hint: "One click · sign in · Approve",
    installLink: "cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config="
      + encodeURIComponent(btoa(JSON.stringify({ url: serverUrl }))),
    steps: [
      { title: "Install in one click", detail: "Tap Add to Cursor below, or paste the link in Settings → Tools & MCP." },
      { title: "Confirm in Cursor", detail: "Tap Install when Cursor asks to add Twiggy." },
      { title: "Approve access", detail: "Sign in to Twiggy and tap Approve." },
    ],
  },
];

type Connection = {
  client_id: string;
  name: string;
  connected_at: number;
  expires_at: number;
};

function CopyButton({ value, label, primary, className }: {
  value: string; label: string; primary?: boolean; className?: string;
}) {
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied!");
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus(""), 2000);
  }

  return (
    <Button type="button" variant={primary ? "default" : "outline"} onClick={copy} aria-live="polite"
      className={`h-10 rounded-xl px-4 font-bold shadow-none ${className ?? ""}`}>
      {status === "Copied!" ? <Check size={16} /> : <Copy size={16} />}
      {status || label}
    </Button>
  );
}

function Stepper({ step, onSelect }: { step: number; onSelect: (next: number) => void }) {
  const labels = ["Choose app", "Connect", "Try it"];
  return (
    <nav aria-label="Connect steps" className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-1.5">
      {labels.map((label, index) => {
        const active = index === step;
        const done = index < step;
        return (
          <button key={label} type="button" aria-current={active ? "step" : undefined}
            onClick={() => onSelect(index)}
            className={`flex items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-meta font-bold transition-colors ${
              active
                ? "bg-primary text-primary-foreground"
                : done
                  ? "bg-accent/70 text-accent-foreground hover:bg-accent"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}>
            <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-extrabold ${
              active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-background/70"
            }`}>
              {done ? <Check size={12} /> : index + 1}
            </span>
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </nav>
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
      <div className="flex items-center justify-between">
        <h2 className="text-name font-bold">Connected apps</h2>
        <span className="text-meta text-muted-foreground">{items.length} active</span>
      </div>
      <ul className="mt-3 space-y-2.5">
        {items.map((conn) => (
          <li key={conn.client_id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="size-2.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
              <div className="min-w-0">
                <p className="truncate font-bold">{conn.name}</p>
                <p className="text-meta text-muted-foreground">
                  Connected {new Date(conn.connected_at * 1000).toLocaleDateString()}
                </p>
              </div>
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
  const [devTab, setDevTab] = useState<"claude" | "codex" | "json">("claude");
  const claudeCmd = token
    ? `claude mcp add --transport http twiggy ${serverUrl} --header "Authorization: Bearer ${token}"`
    : `claude mcp add --transport http twiggy ${serverUrl}`;
  const codexCmd = token
    ? `export TWIGGY_TOKEN=${token}\ncodex mcp add twiggy --url ${serverUrl} --bearer-token-env-var TWIGGY_TOKEN`
    : `codex mcp add twiggy --url ${serverUrl}`;
  const jsonSnippet = JSON.stringify({
    mcpServers: {
      twiggy: {
        type: "http",
        url: serverUrl,
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      },
    },
  }, null, 2);

  const activeValue = devTab === "claude" ? claudeCmd : devTab === "codex" ? codexCmd : jsonSnippet;
  const displayValue = token
    ? activeValue.replaceAll(token, devTab === "json" ? "<token>" : `${token.slice(0, 4)}…`)
    : activeValue;

  return (
    <details className="mt-6 rounded-2xl border border-border bg-card/60 px-4 py-3.5">
      <summary className="flex cursor-pointer list-none items-center justify-between text-meta font-bold text-muted-foreground">
        <span className="flex items-center gap-2"><Terminal size={15} aria-hidden />Advanced (for developers)</span>
        <ChevronRight size={16} aria-hidden className="transition-transform [[open]>&]:rotate-90" />
      </summary>
      <div className="mt-4 space-y-4 border-t border-border pt-4 text-meta">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-muted-foreground">Streamable HTTP endpoint</p>
            <p className="mt-0.5 font-mono break-all">{serverUrl}</p>
          </div>
          {token && <CopyButton label="Copy Bearer token" value={token} />}
        </div>

        <div className="flex gap-1.5 rounded-xl bg-background p-1">
          {([["claude", "Claude Code"], ["codex", "Codex CLI"], ["json", "JSON"]] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setDevTab(id)}
              className={`flex-1 rounded-lg py-1.5 text-[12.5px] font-bold transition-colors ${
                devTab === id ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}>
              {label}
            </button>
          ))}
        </div>

        <div className="rounded-xl bg-background p-3.5">
          <pre className="font-mono text-[12px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
            {displayValue}
          </pre>
          <CopyButton label="Copy" value={activeValue} className="mt-3 w-full" />
        </div>
      </div>
    </details>
  );
}

export default function Connect() {
  const { session } = useSession();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState(clients[0]);
  const go = (next: number) => { setStep(next); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 pt-2 pb-14 lg:pt-6">
      <header className="flex h-16 items-center justify-between">
        <Wordmark />
        <Link href="/" className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-meta font-bold text-muted-foreground hover:bg-card hover:text-foreground">
          <ArrowLeft size={16} aria-hidden />Back to app
        </Link>
      </header>

      <div className="mt-3">
        <Stepper step={step} onSelect={go} />
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>

          {step === 0 && (
            <section className="mt-8">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[12px] font-bold text-accent-foreground">
                <Sparkles size={13} aria-hidden />One-time setup
              </p>
              <h1 className="mt-3 text-display font-extrabold tracking-tight">Order food from your AI app</h1>
              <p className="mt-2 text-body text-muted-foreground">
                Choose your assistant below. Paste one link, sign in once, and tap Approve.
              </p>

              <ul className="mt-6 grid gap-3 sm:grid-cols-3">
                {clients.map((choice) => {
                  const active = selected.id === choice.id;
                  return (
                    <li key={choice.id}>
                      <button type="button" onClick={() => { setSelected(choice); go(1); }}
                        className={`group flex h-full w-full flex-col justify-between rounded-2xl border p-4 text-left transition-all hover:border-primary ${
                          active ? "border-primary/70 bg-card" : "border-border bg-card/70"
                        }`}>
                        <div>
                          <div className="flex items-center justify-between">
                            <span className={`grid size-10 place-items-center rounded-xl border text-[13px] font-extrabold ${choice.badgeClass}`}>
                              {choice.badge}
                            </span>
                            <ChevronRight size={18} className="text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
                          </div>
                          <span className="mt-4 block text-name font-extrabold">{choice.name}</span>
                          <span className="mt-0.5 block text-[12.5px] text-muted-foreground">{choice.tagline}</span>
                        </div>
                        <span className="mt-4 block text-[12px] font-semibold text-primary">{choice.hint}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {session && <ConnectedApps token={session.token} />}
              <AdvancedDeveloperSection token={session?.token} />
            </section>
          )}

          {step === 1 && (
            <section className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-title font-extrabold tracking-tight">Connect {selected.name}</h1>
                  <p className="mt-1 text-meta text-muted-foreground">Takes less than a minute.</p>
                </div>
                <div className="flex gap-1.5 rounded-full border border-border bg-card p-1">
                  {clients.map((c) => (
                    <button key={c.id} type="button" onClick={() => setSelected(c)}
                      className={`rounded-full px-3 py-1 text-[12.5px] font-bold transition-colors ${
                        selected.id === c.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                      }`}>
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary copyable link card */}
              <div className="mt-6 rounded-2xl border border-primary/40 bg-accent/50 p-4 sm:p-5">
                <div className="flex items-center gap-2 text-meta font-bold text-accent-foreground">
                  <Link2 size={15} aria-hidden />Twiggy server link
                </div>
                <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <code className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-[13px] break-all">
                    {serverUrl}
                  </code>
                  <CopyButton primary label="Copy link" value={serverUrl} className="sm:shrink-0" />
                </div>
                {selected.installLink && (
                  <a href={selected.installLink}
                    className="mt-3 flex h-11 items-center justify-center gap-2 rounded-xl border border-primary/50 bg-background font-bold text-primary hover:bg-card">
                    Add directly to {selected.name}<ExternalLink size={16} aria-hidden />
                  </a>
                )}
              </div>

              {/* Numbered steps */}
              <ol className="mt-5 space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
                {selected.steps.map((item, index) => (
                  <li key={item.title} className="flex gap-3.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-meta font-extrabold text-accent-foreground">
                      {index + 1}
                    </span>
                    <div>
                      <p className="font-bold">{item.title}</p>
                      <p className="mt-0.5 text-meta text-muted-foreground">{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <p className="mt-4 flex items-center gap-2 text-meta text-muted-foreground">
                <ShieldCheck size={16} className="shrink-0 text-primary" aria-hidden />
                You stay in control — revoke any connected app anytime in Step 1.
              </p>

              <AdvancedDeveloperSection token={session?.token} />

              <div className="mt-6 flex gap-3">
                <Button variant="outline" className="h-12 rounded-xl px-5 font-bold" onClick={() => go(0)}>Back</Button>
                <Button className="h-12 flex-1 rounded-xl font-extrabold" onClick={() => go(2)}>
                  I&apos;m connected — next<ArrowRight size={17} aria-hidden />
                </Button>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="mt-8">
              <h1 className="text-title font-extrabold tracking-tight">Try asking {selected.name}</h1>
              <p className="mt-1.5 text-body text-muted-foreground">
                Copy any prompt below into {selected.name}. Your cart and live order tracking stay synced in Twiggy.
              </p>
              <ul className="mt-6 space-y-3">
                {prompts.map((prompt) => (
                  <li key={prompt} className="flex items-center gap-3 rounded-2xl border border-border bg-card py-2.5 pr-2.5 pl-4">
                    <span className="min-w-0 flex-1 font-medium">{prompt}</span>
                    <CopyButton label="Copy" value={prompt} />
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex gap-3">
                <Button variant="outline" className="h-12 rounded-xl px-5 font-bold" onClick={() => go(1)}>Back</Button>
                <Link href="/" className="flex h-12 flex-1 items-center justify-center rounded-xl bg-primary font-extrabold text-primary-foreground">
                  Open Twiggy Genie
                </Link>
              </div>
            </section>
          )}
        </motion.div>
      </AnimatePresence>
    </main>
  );
}
