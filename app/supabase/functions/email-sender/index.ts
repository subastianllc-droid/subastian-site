// Subastian email sender (Supabase Edge Function, sends through Resend).
//
// POST  (header x-cron-secret)            send every due email in mail.outbox, within the daily cap,
//                                         then any pending owner alerts (mail.owner_alerts)
// POST  (header x-cron-secret) {test_to}  send one of each email to that address, marked [TEST]
// GET   ?u=<email>&t=<token>              old-style link: redirects to subastian.us/email-off/ to confirm
// POST  ?u=<email>&t=<token>              unsubscribes (the confirm page's button, or the mail
//                                         app's one-click unsubscribe, RFC 8058)
//
// Nothing is sent from the queue while mail.settings.sending_enabled is false.
// Secrets: RESEND_API_KEY (set by Daniel in the dashboard). Everything else lives in mail.settings.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
import { buildEmail, cleanReport, hasPlaceholder, type Ctx, type Kind, type Mail } from "./emails.ts";
import { sendOwnerAlerts } from "./alerts.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2 });
const FN_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-sender`;
const OFF_PAGE = "https://subastian.us/email-off/";
const CORS = { "Access-Control-Allow-Origin": "https://subastian.us" };

type Settings = {
  sending_enabled: boolean; daily_cap: number; from_address: string; reply_to: string;
  postal_address: string; cron_secret: string; unsub_secret: string; referral_kit_url: string | null;
};

async function settings(): Promise<Settings> {
  const [s] = await sql<Settings[]>`select * from mail.settings`;
  return s;
}

async function token(email: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(email.toLowerCase())));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

function render(mail: Mail, unsubUrl: string, postal: string) {
  const footer = ["--", `You're getting this because ${mail.footerWhy}.`, `Unsubscribe: ${unsubUrl}`, postal];
  const v = mail.video;
  // The video goes right after the greeting (line 0) and its blank line.
  const at = Math.min(2, mail.lines.length);
  const textLines = v ? [...mail.lines.slice(0, at), v.caption, v.href, "", ...mail.lines.slice(at)] : mail.lines;
  const text = [...textLines, "", ...footer].join("\n");
  const linkify = (s: string) => escapeHtml(s).replace(/https:\/\/[^\s<)]+/g, (u) => `<a href="${u}" style="color:#6D28D9">${u}</a>`);
  const toHtml = (ls: string[]) => ls.map((l) => (l === "" ? "<br>" : `<div>${linkify(l)}</div>`)).join("");
  const videoHtml = v
    ? `<div style="margin:4px 0 18px">` +
      `<a href="${escapeHtml(v.href)}" style="display:block;text-decoration:none"><img src="${escapeHtml(v.img)}" alt="${escapeHtml(v.alt)}" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:12px"></a>` +
      `<div style="margin-top:8px;font-size:13px;color:#6b6880"><a href="${escapeHtml(v.href)}" style="color:#6D28D9;font-weight:600">&#9654; Watch my welcome (0:37)</a> &middot; made with an AI-generated version of me</div></div>`
    : "";
  const body = v ? toHtml(mail.lines.slice(0, at)) + videoHtml + toHtml(mail.lines.slice(at)) : toHtml(mail.lines);
  const html = `<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f1d2b;max-width:560px">${body}` +
    `<div style="margin-top:28px;padding-top:12px;border-top:1px solid #e5e3ee;font-size:12px;color:#6b6880">` +
    `You're getting this because ${escapeHtml(mail.footerWhy)}. <a href="${unsubUrl}" style="color:#6b6880">Unsubscribe</a>.<br>${escapeHtml(postal)}</div></div>`;
  return { text, html };
}

async function send(s: Settings, to: string, mail: Mail, idempotencyKey: string, test = false) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) throw new Error("RESEND_API_KEY is not set");
  const query = `?u=${encodeURIComponent(to)}&t=${await token(to, s.unsub_secret)}`;
  const unsubUrl = `${FN_URL}${query}`; // one-click POST target for the List-Unsubscribe header
  // The footer link opens a confirm page, so mail-app link scanners can't unsubscribe anyone.
  const { text, html } = render(mail, `${OFF_PAGE}${query}`, s.postal_address);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({
      from: s.from_address, to: [to], reply_to: s.reply_to,
      subject: (test ? "[TEST] " : "") + mail.subject, text, html,
      headers: { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${JSON.stringify(out).slice(0, 300)}`);
  return out.id as string;
}

/* ------------------------------- per-email data ------------------------------- */

type Row = { id: number; to_email: string; first_name: string | null; kind: Kind; broadcast_id: number | null };
type Skip = { skip: string };

async function context(r: Row, s: Settings): Promise<Ctx | Skip> {
  const [w] = await sql<{ work_type: string | null; leak_report: unknown; referral_code: string | null; kit_buyer: boolean }[]>`
    select work_type, leak_report, referral_code, kit_buyer from public.waitlist
    where lower(email) = ${r.to_email.toLowerCase()} and not is_test limit 1`;
  const [k] = await sql`select 1 from mail.kit_buyers where email = ${r.to_email.toLowerCase()} and not refunded`;
  const kitBuyer = Boolean(w?.kit_buyer || k);

  const ctx: Ctx = {
    first: r.first_name,
    workType: w?.work_type ?? null,
    report: cleanReport(w?.leak_report),
    referralCode: w?.referral_code ?? null,
    kitBuyer,
    referralKitUrl: s.referral_kit_url,
  };

  if (r.kind === "partner_kit") {
    const [p] = await sql<{ code: string }[]>`
      select l.code from public.partners p
      join public.affiliate_links l on l.partner_id = p.id and l.is_active
      where lower(p.email) = ${r.to_email.toLowerCase()} and p.status = 'approved'
      order by l.created_at limit 1`;
    ctx.partnerCode = p?.code ?? null;
  }
  if (r.kind === "roster_day5" && kitBuyer) return { skip: "already bought the Audit Kit" };
  if (r.kind === "roster_day9") {
    const [a] = await sql`select 1 from mail.audit_orders where email = ${r.to_email.toLowerCase()}`;
    if (a) return { skip: "bought the audit" };
  }
  if (r.kind === "audit_reminder") {
    const [a] = await sql<{ status: string }[]>`
      select status from mail.audit_orders where email = ${r.to_email.toLowerCase()} order by created_at desc limit 1`;
    if (!a || a.status !== "paid") return { skip: `audit is ${a?.status ?? "missing"}` };
  }
  if (r.kind === "referral_reward" && !/^https:\/\//.test(s.referral_kit_url ?? "")) return { skip: "WAIT referral_kit_url not set" };
  if (r.kind === "broadcast") {
    const [b] = await sql<{ subject: string; body: string; approved_at: string | null }[]>`
      select subject, body, approved_at from mail.broadcasts where id = ${r.broadcast_id}`;
    if (!b || !b.approved_at) return { skip: "broadcast not approved" };
    if (hasPlaceholder(b.subject + b.body)) return { skip: "broadcast still has [PLACEHOLDERS]" };
    ctx.broadcast = { subject: b.subject, body: b.body };
  }
  return ctx;
}

/* ------------------------------- handlers ------------------------------- */

async function unsubscribe(url: URL, s: Settings) {
  const u = (url.searchParams.get("u") || "").trim().toLowerCase();
  const t = url.searchParams.get("t") || "";
  if (!u || !safeEqual(t, await token(u, s.unsub_secret))) {
    return new Response("That unsubscribe link isn't valid. Reply to any Subastian email and we'll remove you by hand.", { status: 400, headers: CORS });
  }
  await sql`insert into mail.unsubscribes (email) values (${u}) on conflict do nothing`;
  await sql`update mail.outbox set status = 'skipped', last_error = 'unsubscribed' where lower(to_email) = ${u} and status = 'pending'`;
  return new Response("You're unsubscribed. You won't get any more emails from Subastian.", { headers: { ...CORS, "content-type": "text/plain; charset=utf-8" } });
}

async function processQueue(s: Settings) {
  if (!s.sending_enabled) return { sent: 0, note: "sending is switched off in mail.settings" };
  if (!Deno.env.get("RESEND_API_KEY")) return { sent: 0, note: "RESEND_API_KEY not set yet" };
  const [{ n }] = await sql`select count(*)::int n from mail.outbox where status = 'sent' and sent_at > now() - interval '24 hours'`;
  const room = Math.max(0, Math.min(25, s.daily_cap - n));
  if (!room) return { sent: 0, note: "daily cap reached; the rest wait" };

  // Claim due rows so two overlapping runs never send the same email.
  const rows = await sql<Row[]>`
    update mail.outbox o set attempts = attempts + 1, send_after = now() + interval '30 minutes'
    where o.id in (
      select id from mail.outbox where status = 'pending' and send_after <= now() and kind <> 'test'
      order by send_after limit ${room} for update skip locked)
    returning o.id, o.to_email, o.first_name, o.kind, o.broadcast_id`;

  let sent = 0;
  const errors: string[] = [];
  for (const r of rows) {
    // Order emails for a paid audit are transactional: they still go to people who left the marketing list.
    const transactional = r.kind === "audit_intake" || r.kind === "audit_reminder";
    const [unsub] = transactional ? [] : await sql`select 1 from mail.unsubscribes where email = ${r.to_email.toLowerCase()}`;
    if (unsub) { await sql`update mail.outbox set status = 'skipped', last_error = 'unsubscribed' where id = ${r.id}`; continue; }
    try {
      const ctx = await context(r, s);
      if ("skip" in ctx) {
        if (ctx.skip.startsWith("WAIT")) {
          // Not ready yet (e.g. the free-kit link isn't set). Try again in 6 hours; don't use up attempts.
          await sql`update mail.outbox set attempts = attempts - 1, send_after = now() + interval '6 hours', last_error = ${ctx.skip} where id = ${r.id}`;
        } else {
          await sql`update mail.outbox set status = 'skipped', last_error = ${ctx.skip} where id = ${r.id}`;
        }
        continue;
      }
      const id = await send(s, r.to_email, buildEmail(r.kind, ctx), `outbox-${r.id}`);
      await sql`update mail.outbox set status = 'sent', sent_at = now(), resend_id = ${id}, last_error = null where id = ${r.id}`;
      sent++;
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 500);
      errors.push(msg);
      await sql`update mail.outbox set last_error = ${msg}, status = case when attempts >= 5 then 'failed' else 'pending' end where id = ${r.id}`;
    }
  }
  return { sent, claimed: rows.length, errors };
}

// One of each email to one address, filled with sample data, marked [TEST]. Works while sending is off.
async function sendTests(s: Settings, to: string) {
  const report = {
    score: 66, band: "Leaking", monthly: 90, yearly: 1080, leaks: 5, avg: 18,
    fixes: [
      { title: "Cancel or pause what you haven't used in 30 days", step: "List every subscription you didn't use in the last 30 days." },
      { title: "Keep one of each pair of overlapping tools", step: "Write one line next to each subscription saying what job it does." },
    ],
  };
  const base: Ctx = { first: "Daniel", referralCode: "ab12cd34", referralKitUrl: s.referral_kit_url ?? "https://subastian.gumroad.com/l/subscription-audit-kit/EXAMPLE" };
  const cases: [string, Kind, Ctx][] = [
    ["day0-with-report", "roster_welcome", { ...base, report }],
    ["day0-no-report", "roster_welcome", base],
    ["day2-agency", "roster_day2", { ...base, workType: "agency" }],
    ["day2-affiliate", "roster_day2", { ...base, workType: "affiliate" }],
    ["day2-creator", "roster_day2", { ...base, workType: "creator" }],
    ["day2-other", "roster_day2", base],
    ["day5", "roster_day5", base],
    ["day9-audit-offer", "roster_day9", base],
    ["audit-intake", "audit_intake", base],
    ["audit-reminder", "audit_reminder", base],
    ["kit-followup", "kit_followup", base],
    ["referral-reward", "referral_reward", base],
    ["partner-kit", "partner_kit", { ...base, partnerCode: "example-partner" }],
  ];
  const results: Record<string, string> = {};
  for (const [label, kind, ctx] of cases) {
    try { results[label] = "sent " + (await send(s, to, buildEmail(kind, ctx), `test-${label}-${to}-${Date.now()}`, true)); }
    catch (e) { results[label] = "FAILED " + (e instanceof Error ? e.message : String(e)); }
  }
  return results;
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const s = await settings();
    if (url.searchParams.has("u")) {
      // A GET can come from a mail app's link scanner, so it only shows the confirm page.
      if (req.method === "GET") return Response.redirect(`${OFF_PAGE}${url.search}`, 302);
      return await unsubscribe(url, s);
    }
    if (req.method !== "POST") return new Response("Subastian", { status: 200 });

    if (!safeEqual(req.headers.get("x-cron-secret") || "", s.cron_secret)) return new Response("forbidden", { status: 403 });
    const body = await req.json().catch(() => ({}));
    if (body?.test_to) return Response.json(await sendTests(s, String(body.test_to)));
    const queue = await processQueue(s);
    let alerts: unknown;
    try { alerts = await sendOwnerAlerts(sql, s); }
    catch (e) { alerts = { error: String(e instanceof Error ? e.message : e).slice(0, 300) }; }
    return Response.json({ ...queue, alerts });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });
  }
});

