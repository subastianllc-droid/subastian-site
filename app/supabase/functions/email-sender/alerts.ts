// Instant "someone signed up" alerts for Daniel, sent through Resend.
// Rows come from mail.owner_alerts (filled by database triggers on new roster
// signups and partner applications). Alerts go to mail.settings.alert_to (falls back to reply_to).
import type postgres from "npm:postgres@3.4.5";

type Sql = ReturnType<typeof postgres>;
type S = { from_address: string; reply_to: string; alert_to?: string | null };

const OWN = /(padilla|subastianllc|horizonmarketingessentials|affiliatedp303|videopoweredmarketingsystem|@subastian\.us)/i;
const HQ = "https://claude.ai/artifact/E8oLfajGbNcT7TkJbc6uTs";

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}
function denver(d: Date) {
  return d.toLocaleString("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

async function totals(sql: Sql) {
  const [t] = await sql<{ roster: number; partners: number }[]>`
    select
      (select count(*)::int from public.waitlist where not coalesce(is_test,false) and email !~* ${OWN.source}) roster,
      (select count(*)::int from public.partners where status = 'approved' and email !~* ${OWN.source}) partners`;
  return t;
}

async function build(sql: Sql, kind: string, ref: string) {
  if (kind === "roster") {
    const [w] = await sql`
      select name, email, role, work_type, signup_form, utm_source, referrer, landing_path, partner_code,
             leak_report->>'score' as score, leak_report->>'yearly' as yearly, created_at
      from public.waitlist where id = ${ref}`;
    if (!w) return null;
    const test = OWN.test(w.email);
    const who = (w.name || "").trim() || w.email;
    const t = await totals(sql);
    const lines = [
      `New Founding Roster signup${test ? " (your own address, a test)" : ""}`,
      "",
      `Name: ${who}`,
      `Email: ${w.email}`,
      w.work_type || w.role ? `Work: ${[w.work_type, w.role].filter(Boolean).join(" / ")}` : "",
      `Signed up through: ${w.signup_form || "site form"}${w.landing_path ? ` (${w.landing_path})` : ""}`,
      w.utm_source || w.referrer ? `Came from: ${w.utm_source || w.referrer}` : "",
      w.partner_code ? `Sent by partner: ${w.partner_code}` : "",
      w.score ? `Leak Test score: ${w.score}/100${w.yearly ? `, estimated leak about $${Math.round(Number(w.yearly))}/yr` : ""}` : "",
      `When: ${denver(new Date(w.created_at))} (Denver)`,
      "",
      `Roster total now: ${t.roster} real signups · Partners: ${t.partners}`,
      "",
      "Next step: send a short personal reply within 24 hours and ask which subscription annoys them most.",
      `Live numbers: ${HQ}`,
    ].filter((l, i, a) => l !== "" || a[i - 1] !== "");
    return { subject: `${test ? "[TEST] " : ""}New roster signup: ${who}`, lines };
  }
  if (kind === "audit") {
    const [o] = await sql`select email, name, amount_cents, created_at from mail.audit_orders where id = ${ref}`;
    if (!o) return null;
    const test = OWN.test(o.email);
    const who = (o.name || "").trim() || o.email;
    const [n] = await sql<{ paid: number }[]>`
      select count(*)::int paid from mail.audit_orders where status <> 'refunded' and email !~* ${OWN.source}`;
    const lines = [
      `New $49 audit order${test ? " (your own address, a test)" : ""}`,
      "",
      `Name: ${who}`,
      `Email: ${o.email}`,
      `Paid: $${((o.amount_cents ?? 0) / 100).toFixed(2)}`,
      `When: ${denver(new Date(o.created_at))} (Denver)`,
      "",
      "They were emailed instructions to reply with their list of tools. If no list arrives in 2 days, they get one reminder automatically.",
      "",
      "Next step: when their list arrives, deliver the spreadsheet, one-page summary, renewal calendar and cancel scripts within 3 business days.",
      `Paid audits so far: ${n.paid}`,
    ].filter((l, i, a) => l !== "" || a[i - 1] !== "");
    return { subject: `${test ? "[TEST] " : ""}New audit order: ${who}`, lines };
  }
  const [a] = await sql`
    select a.full_name, a.email, a.company_or_brand, a.website_url, a.partner_type, a.audience_size,
           a.primary_promotion_channel, a.promotion_plan, a.status, a.notes, a.created_at, l.code
    from public.affiliate_applications a
    left join public.partners p on p.application_id = a.id
    left join public.affiliate_links l on l.partner_id = p.id
    where a.id = ${ref} order by l.created_at limit 1`;
  if (!a) return null;
  const test = OWN.test(a.email);
  const who = (a.full_name || "").trim() || a.company_or_brand || a.email;
  const t = await totals(sql);
  const lines = [
    `New partner application${test ? " (your own address, a test)" : ""}`,
    "",
    `Name: ${who}`,
    `Email: ${a.email}`,
    a.company_or_brand ? `Brand: ${a.company_or_brand}` : "",
    a.website_url ? `Website: ${a.website_url}` : "",
    `Type: ${a.partner_type || "-"} · Main channel: ${a.primary_promotion_channel || "-"} · Audience: ${a.audience_size ?? "-"}`,
    a.promotion_plan ? `How they'll promote: ${String(a.promotion_plan).slice(0, 300)}` : "",
    a.code
      ? `Status: approved automatically. Their tracked link: https://subastian.us/?ref=${a.code}`
      : `Status: ${a.status}${a.notes ? ` (${a.notes})` : ""}`,
    "They got the Partner Launch Kit email automatically.",
    `When: ${denver(new Date(a.created_at))} (Denver)`,
    "",
    `Partners now: ${t.partners} · Roster: ${t.roster} real signups`,
    "",
    "Next step: send them a quick personal welcome and ask where they plan to share Subastian first.",
    `Live numbers: ${HQ}`,
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "");
  return { subject: `${test ? "[TEST] " : ""}New partner: ${who}`, lines };
}

export async function sendOwnerAlerts(sql: Sql, s: S) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return { sent: 0, note: "RESEND_API_KEY not set" };
  const rows = await sql<{ id: number; kind: string; ref_id: string }[]>`
    update mail.owner_alerts o set attempts = attempts + 1
    where o.id in (select id from mail.owner_alerts where status = 'pending' order by created_at limit 10 for update skip locked)
    returning o.id, o.kind, o.ref_id`;
  let sent = 0;
  for (const r of rows) {
    try {
      const m = await build(sql, r.kind, r.ref_id);
      if (!m) { await sql`update mail.owner_alerts set status = 'failed', last_error = 'record not found' where id = ${r.id}`; continue; }
      const text = m.lines.join("\n");
      const html = `<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f1d2b;max-width:560px">` +
        m.lines.map((l, i) => l === "" ? "<br>" : i === 0 ? `<div style="font-weight:700;font-size:17px;color:#6D28D9">${esc(l)}</div>`
          : `<div>${esc(l).replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#6D28D9">${u}</a>`)}</div>`).join("") + `</div>`;
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `owner-alert-${r.id}` },
        body: JSON.stringify({ from: s.from_address, to: [s.alert_to || s.reply_to], subject: m.subject, text, html }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Resend ${res.status}: ${JSON.stringify(out).slice(0, 300)}`);
      await sql`update mail.owner_alerts set status = 'sent', sent_at = now(), resend_id = ${out.id ?? null}, last_error = null where id = ${r.id}`;
      sent++;
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 500);
      await sql`update mail.owner_alerts set last_error = ${msg}, status = case when attempts >= 5 then 'failed' else 'pending' end where id = ${r.id}`;
    }
  }
  return { sent, claimed: rows.length };
}

