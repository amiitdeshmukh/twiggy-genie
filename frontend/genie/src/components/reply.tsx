"use client";

/* Genie replies are markdown (Gemini) or plain text (fallback). Render both
   compactly; never show literal **, #, or list markers. While streaming, an
   unclosed ** would flash as raw syntax, so drop a dangling marker. */
import ReactMarkdown from "react-markdown";
import { rupees } from "@/lib/api";

function clean(text: string) {
  let out = text.replace(/₹\s*(\d[\d,]*(?:\.\d+)?)/g,
    (_, amount: string) => rupees(Number(amount.replaceAll(",", ""))));
  if ((out.match(/\*\*/g) ?? []).length % 2 === 1) {
    out = out.replace(/\*\*(?=[^*]*$)/, "");
  }
  // No emoji in Genie replies, even if the model adds a star.
  out = out.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F]/gu, "");
  return out.replace(/\s{2,}/g, " ").replace(/\n\*\s*$/, "\n").trim();
}

export function Reply({ text }: { text: string }) {
  return (
    <div aria-live="polite" className="min-w-0 text-body leading-[1.5] [overflow-wrap:anywhere]">
      <ReactMarkdown
        components={{
          p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,
          ul: ({ children }) => <ul className="mb-1.5 list-disc space-y-0.5 pl-4 last:mb-0">{children}</ul>,
          ol: ({ children }) => <ol className="mb-1.5 list-decimal space-y-0.5 pl-4 last:mb-0">{children}</ol>,
          li: ({ children }) => <li className="[&>p]:mb-0">{children}</li>,
          strong: ({ children }) => <strong className="font-bold">{children}</strong>,
          em: ({ children }) => <em>{children}</em>,
          a: ({ children, href }) => (
            <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-primary underline">
              {children}
            </a>
          ),
          h1: ({ children }) => <p className="mb-1 font-bold">{children}</p>,
          h2: ({ children }) => <p className="mb-1 font-bold">{children}</p>,
          h3: ({ children }) => <p className="mb-1 font-bold">{children}</p>,
          code: ({ children }) => (
            <code className="rounded bg-muted px-1 py-px font-mono text-[12.5px]">{children}</code>
          ),
          blockquote: ({ children }) => (
            <blockquote className="mb-1.5 border-l-2 border-border pl-2.5 text-muted-foreground">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-2 border-border" />,
        }}
      >
        {clean(text)}
      </ReactMarkdown>
    </div>
  );
}
