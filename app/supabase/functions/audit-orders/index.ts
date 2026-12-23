// Subastian $49 done-for-you audit orders (Supabase Edge Function, Stripe webhook only).
//
// Stripe webhook endpoint (live): https://yhasuhzqykikacwezwyu.supabase.co/functions/v1/audit-orders
// Events: checkout.session.completed, charge.refunded. Deploy with JWT verification off.
//
// checkout.session.completed from the audit payment link -> mail.record_audit_order(): saves the order,
//   queues the intake email (what to send) now and one reminder in 2 days, and alerts Daniel.
// charge.refunded (full refund) -> mail.record_audit_refund(): marks the order refunded, cancels the reminder.
//
// Secret: mail.settings.stripe_audit_whsec (the whsec_ of this endpoint; the mail schema isn't exposed to the
// public API). No Stripe API key is needed.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
import Stripe from "npm:stripe@23.1.0";

const AUDIT_PAYMENT_LINKS = new Set(["plink_1UnJeXQxvCpwtwSM14pyAcZu"]);
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1 });
const stripe = new Stripe("unused-only-verifying-signatures", { httpClient: Stripe.createFetchHttpClient() });
const json = (b: unknown, status = 200) => Response.json(b, { status });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const [cfg] = await sql<{ w: string | null }[]>`select stripe_audit_whsec w from mail.settings`;
  const secret = cfg?.w;
  const sig = req.headers.get("stripe-signature");
  if (!secret || !sig) return json({ error: "not configured or unsigned" }, 400);

  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, sig, secret, undefined, Stripe.createSubtleCryptoProvider());
  } catch {
    return json({ error: "Bad signature" }, 400);
  }

  try {
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as Stripe.Checkout.Session;
      const link = typeof s.payment_link === "string" ? s.payment_link : s.payment_link?.id;
      if (!link || !AUDIT_PAYMENT_LINKS.has(link)) return json({ ignored: "not the audit payment link" });
      // "no_payment_required" = a 100%-off promo code (the payment link allows promo codes). That buyer
      // still needs the intake email and an order row, or the audit would never get delivered.
      if (s.payment_status !== "paid" && s.payment_status !== "no_payment_required") {
        return json({ ignored: `payment_status ${s.payment_status}` });
      }
      const email = s.customer_details?.email ?? "";
      const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null;
      // customer_details.name is the business when the buyer enters one, so greet them by individual_name.
      const c = s as unknown as Record<string, { individual_name?: string | null } | null | undefined>;
      const name = c.collected_information?.individual_name || c.customer_details?.individual_name || s.customer_details?.name || null;
      const [{ r }] = await sql<{ r: string }[]>`
        select mail.record_audit_order(${s.id}, ${pi}, ${email}, ${name}, ${s.amount_total ?? null}) r`;
      return json({ ok: true, result: r });
    }
    if (event.type === "charge.refunded") {
      const c = event.data.object as Stripe.Charge;
      if (!c.refunded) return json({ ignored: "partial refund" });
      const pi = typeof c.payment_intent === "string" ? c.payment_intent : c.payment_intent?.id;
      if (!pi) return json({ ignored: "no payment intent" });
      const [{ r }] = await sql<{ r: string }[]>`select mail.record_audit_refund(${pi}) r`;
      return json({ ok: true, result: r });
    }
    return json({ ignored: event.type });
  } catch (e) {
    console.error(e);
    return json({ error: "temporary failure" }, 500); // Stripe retries
  }
});
