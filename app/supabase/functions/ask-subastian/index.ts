// Ask Subastian (Supabase Edge Function): answers customer questions with Claude.
// Deploy with JWT verification off: the public Help page has no signed-in user, and members are
// checked here.
//
// POST {messages:[{role,content}]}                        from https://subastian.us -> visitor
// POST {messages, account} + Authorization: user's JWT    from the app's server     -> member
//   -> {answer, link, human}
// GET -> {on}: whether the key is set. Both pages show the chat only when it's on.
//
// It can only answer. It has no tools and changes nothing in a customer's account.
// `account` is the member's own summary, built by the app from rows RLS let them read.
//
// Secrets: ANTHROPIC_API_KEY (required), ASK_MODEL (optional). Without the key it returns 503
// and both pages fall back to the written answers.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { accountBlock, cleanTurns, FALLBACK, LIMITS, parseReply, redact, systemPrompt, type Mode, type Reply } from "./logic.ts";

const env = (k: string) => Deno.env.get(k);
const API = env("ANTHROPIC_API_URL") ?? "https://api.anthropic.com/v1/messages";
const MODEL = env("ASK_MODEL") ?? "claude-haiku-5-5";
const sql = postgres(env("SUPABASE_DB_URL")!, { prepare: false, max: 2 });
const auth = createClient(env("SUPABASE_URL")!, env("SUPABASE_ANON_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  "Access-Control-Allow-Origin": "https://subastian.us",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  Vary: "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** A visitor's rate-limit key: a keyed hash of their address that changes daily. The address isn't stored. */
async function visitorKey(req: Request): Promise<string> {
  const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(env("SUPABASE_SERVICE_ROLE_KEY") ?? "dev"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${day}:${ip}`)));
  return "v:" + [...sig.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function askClaude(mode: Mode, messages: { role: string; content: string }[], account: string | null) {
  const system: unknown[] = [{ type: "text", text: systemPrompt(mode), cache_control: { type: "ephemeral" } }];
  if (account) system.push({ type: "text", text: accountBlock(account) });
  const res = await fetch(API, {
    method: "POST",
    headers: { "x-api-key": env("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 4000, system, messages }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`Claude ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const out = await res.json();
  const text = (out.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  const reply: Reply = out.stop_reason === "end_turn" ? parseReply(text, mode) : FALLBACK;
  return { reply, tokensIn: out.usage?.input_tokens ?? null, tokensOut: out.usage?.output_tokens ?? null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method === "GET") return json({ on: Boolean(env("ANTHROPIC_API_KEY")) });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    if (!env("ANTHROPIC_API_KEY")) return json({ error: "off" }, 503);
    const raw = await req.text();
    if (raw.length > 80_000) return json({ error: "size" }, 413);
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { return json({ error: "input" }, 400); }

    const turns = cleanTurns(body?.messages);
    if (!turns) return json({ error: "input" }, 400);
    const messages = turns.map((t) => ({ ...t, content: redact(t.content) }));

    // Member only with a valid token; a bad token is an error, not a silent downgrade.
    let mode: Mode = "visitor";
    let userId: string | null = null;
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (token) {
      const { data, error } = await auth.auth.getUser(token);
      if (error || !data.user) return json({ error: "auth" }, 401);
      mode = "member";
      userId = data.user.id;
    }
    const account = mode === "member" && typeof body.account === "string" ? body.account : null;

    // Reserve the row first, so a burst of requests can't slip past the limit.
    const who = userId ? `m:${userId}` : await visitorKey(req);
    const question = messages[messages.length - 1].content;
    const [slot] = await sql<{ id: number | null }[]>`
      select support.start_question(${who}, ${userId}, ${mode}, ${question},
        ${mode === "member" ? LIMITS.memberPerHour : LIMITS.visitorPerHour}, ${LIMITS.everyonePerDay}) as id`;
    if (!slot?.id) return json({ error: "limit" }, 429);

    try {
      const { reply, tokensIn, tokensOut } = await askClaude(mode, messages, account);
      await sql`
        update support.questions set answer = ${reply.answer}, needs_human = ${reply.human}, model = ${MODEL},
          tokens_in = ${tokensIn}, tokens_out = ${tokensOut} where id = ${slot.id}`;
      return json(reply);
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 300);
      console.error(msg);
      await sql`update support.questions set error = ${msg}, needs_human = true where id = ${slot.id}`;
      return json({ error: "failed" }, 502);
    }
  } catch (e) {
    console.error(e);
    return json({ error: "failed" }, 500);
  }
});
