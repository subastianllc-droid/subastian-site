"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { askSubastian, type Turn } from "./actions";

type Msg = Turn & { link?: string | null; human?: boolean; failed?: boolean };

const LINKS: Record<string, [string, string]> = {
  dashboard: ["Open your dashboard", "/app"],
  import: ["Import a statement", "/app/import"],
  niche: ["Open Niche Stacks", "/app/niche"],
  billing: ["Open Billing", "/app/billing"],
  "audit-service": ["See the $49 audit", "https://subastian.us/audit-service/?src=ask"],
  refunds: ["Refund policy", "https://subastian.us/refund-policy/"],
  privacy: ["Privacy Policy", "https://subastian.us/privacy/"],
  bonus: ["Get the free tools", "https://subastian.us/bonus/"],
};

const STARTERS = ["What renews next?", "Which tools might be duplicates?", "What should I cut first?", "How does Neglect Radar work?"];

const ERRORS = {
  limit: "You've asked a lot of questions in a short time. Please try again in an hour.",
  auth: "You've been signed out. Sign in again to keep going.",
  other: "I can't answer right now. Please try again in a minute.",
};

export function AskChat() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (msgs.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [msgs, pending]);

  function ask(raw: string) {
    const q = raw.trim();
    if (!q || pending) return;
    // A failed question isn't sent again as history.
    const history = msgs.filter((m, i) => !m.failed && !msgs[i + 1]?.failed);
    const next: Turn[] = [...history.map(({ role, content }) => ({ role, content })), { role: "user", content: q }];
    setMsgs((m) => [...m, { role: "user", content: q }]);
    setText("");
    start(async () => {
      let reply: Msg;
      try {
        const r = await askSubastian(next);
        reply = "error" in r
          ? { role: "assistant", content: ERRORS[r.error], failed: true, human: r.error !== "auth" }
          : { role: "assistant", content: r.answer, link: r.link, human: r.human };
      } catch {
        reply = { role: "assistant", content: ERRORS.other, failed: true, human: true };
      }
      setMsgs((m) => [...m, reply]);
      input.current?.focus();
    });
  }

  return (
    <section aria-label="Chat" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div role="log" aria-live="polite" className="grid gap-3">
        {msgs.map((m, i) => (
          <div
            key={i}
            className={`max-w-[92%] rounded-2xl px-4 py-2.5 leading-relaxed break-words whitespace-pre-line sm:max-w-[85%] ${
              m.role === "user" ? "justify-self-end bg-accent-fill text-white" : "justify-self-start bg-band"
            }`}
          >
            {m.content}
            {(m.human || (m.link && LINKS[m.link])) && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
                {m.link && LINKS[m.link] && (
                  <a href={LINKS[m.link][1]} className="text-accent hover:underline">{LINKS[m.link][0]}</a>
                )}
                {m.human && (
                  <a
                    href={`mailto:daniel@subastian.us?subject=${encodeURIComponent("Question about Subastian")}&body=${encodeURIComponent(msgs[i - 1]?.content ?? "")}`}
                    className="text-accent hover:underline"
                  >
                    Email Daniel
                  </a>
                )}
              </div>
            )}
          </div>
        ))}
        {pending && <div className="justify-self-start rounded-2xl bg-band px-4 py-2.5 text-ink-soft">Checking your list…</div>}
        <div ref={end} />
      </div>

      {msgs.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {STARTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ask(s)}
              className="rounded-full border border-line px-4 py-2.5 text-left text-sm font-semibold text-ink-soft hover:border-accent hover:text-accent"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="mt-4 flex gap-2"
      >
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          aria-label="Your question"
          placeholder="Type your question"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2.5 text-base outline-none focus:border-accent"
        />
        <button disabled={pending || !text.trim()} className="rounded-lg bg-accent-fill px-5 py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-50">
          Ask
        </button>
      </form>
      <p className="mt-3 text-sm text-ink-soft">
        AI can make mistakes, and it can&apos;t change anything in your account. Don&apos;t share passwords or card numbers.{" "}
        <a href="https://subastian.us/privacy/#ask-subastian" className="underline hover:text-ink">How we handle questions</a>
      </p>
    </section>
  );
}
