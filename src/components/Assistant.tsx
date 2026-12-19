"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Turn = { role: "user" | "assistant"; content: string; sources?: { url: string; title: string }[]; error?: boolean };

const GENERAL_STARTERS = [
  "Who should I call today and why?",
  "Summarize my active pipeline in a table",
  "What uses are permitted in Toronto's E (Employment Industrial) zone?",
  "Draft a one-page business plan for growing my industrial leasing business next year",
];
const CLIENT_STARTERS = [
  "Summarize this client and suggest next steps",
  "Draft a follow-up email",
  "Which matching properties should I send first, and why?",
  "Write a short requirements report I can send them",
];

export default function Assistant({ clientId, compact = false }: { clientId?: string; compact?: boolean }) {
  const storageKey = `crm-assistant:${clientId ?? "general"}`;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the conversation for this browser tab only, so a page refresh doesn't lose it.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) setTurns(JSON.parse(saved));
    } catch {}
  }, [storageKey]);
  useEffect(() => {
    if (!busy) sessionStorage.setItem(storageKey, JSON.stringify(turns));
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns, busy, storageKey]);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const history: Turn[] = [...turns.filter((t) => !t.error), { role: "user", content: q }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    setStatus("Thinking");
    const update = (fn: (t: Turn) => Turn) =>
      setTurns((all) => [...all.slice(0, -1), fn(all[all.length - 1])]);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, messages: history.map(({ role, content }) => ({ role, content })) }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "The assistant isn't available right now.");
      }
      if (!res.headers.get("content-type")?.includes("ndjson")) {
        throw new Error("Your session has expired. Please refresh the page and sign in again.");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line) continue;
          const e = JSON.parse(line);
          if (e.t === "text") {
            setStatus("");
            update((t) => ({ ...t, content: t.content + e.d }));
          } else if (e.t === "status") setStatus(e.d);
          else if (e.t === "sources") update((t) => ({ ...t, sources: e.d }));
          else if (e.t === "error") update((t) => ({ ...t, content: (t.content ? t.content + "\n\n" : "") + e.d, error: !t.content }));
        }
      }
      update((t) => (t.content ? t : { ...t, content: "No reply came back. Please try again.", error: true }));
    } catch (err) {
      update((t) => ({ ...t, content: err instanceof Error ? err.message : "Something went wrong.", error: true }));
    } finally {
      setBusy(false);
      setStatus("");
    }
  }

  const starters = clientId ? CLIENT_STARTERS : GENERAL_STARTERS;

  return (
    <div className="flex flex-col gap-3">
      <div className={`flex flex-col gap-3 overflow-y-auto ${compact ? "max-h-[28rem]" : "min-h-[40vh] max-h-[65vh]"}`} aria-live="polite">
        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {starters.map((s) => (
              <button key={s} type="button" className="btn text-sm text-left !min-h-9" onClick={() => ask(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="self-end max-w-[85%] bg-deep text-white rounded-2xl rounded-br-md px-4 py-2.5 whitespace-pre-wrap">
              {t.content}
            </div>
          ) : (
            <div key={i} className={`self-start w-full rounded-2xl px-4 py-3 border border-line ${t.error ? "bg-redbg text-red" : "bg-bg"}`}>
              {t.content ? (
                <div className="ai-md text-[15px]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{t.content}</ReactMarkdown>
                </div>
              ) : (
                <p className="text-mute text-sm animate-pulse">{status || "Thinking"}…</p>
              )}
              {busy && i === turns.length - 1 && t.content && status && (
                <p className="text-mute text-sm animate-pulse mt-2">{status}…</p>
              )}
              {t.sources && t.sources.length > 0 && (
                <div className="mt-3 text-sm">
                  <b>Sources</b>
                  <ul className="list-disc pl-5">
                    {t.sources.map((s) => (
                      <li key={s.url}>
                        <a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {t.content && !t.error && !(busy && i === turns.length - 1) && (
                <button type="button" className="text-sm text-mute underline mt-2" onClick={() => navigator.clipboard.writeText(t.content)}>
                  Copy
                </button>
              )}
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex gap-2 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <label htmlFor={`ask-${clientId ?? "general"}`} className="sr-only">Ask the assistant</label>
        <textarea
          id={`ask-${clientId ?? "general"}`}
          className="field resize-none"
          rows={compact ? 2 : 3}
          value={input}
          placeholder={clientId ? "Ask about this client, or ask for a draft" : "Ask anything: clients, drafts, reports, zoning"}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(input);
            }
          }}
        />
        <button className="btn btn-pri" disabled={busy || !input.trim()}>
          {busy ? "Working…" : "Ask"}
        </button>
      </form>
      <div className="flex justify-between text-xs text-mute">
        <span>AI can make mistakes. Check drafts and zoning answers before sending.</span>
        {turns.length > 0 && !busy && (
          <button type="button" className="underline" onClick={() => setTurns([])}>
            New chat
          </button>
        )}
      </div>
    </div>
  );
}
