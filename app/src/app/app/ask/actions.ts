"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { accountSummary } from "@/lib/account-summary";
import { PLAN_LABEL, STATUS_TEXT, hasAccess } from "@/lib/billing";
import { getNicheStack } from "@/lib/niche-stacks-data";
import { todayIn } from "@/lib/subscriptions";

export type Turn = { role: "user" | "assistant"; content: string };
export type AskResult = { answer: string; link: string | null; human: boolean } | { error: "limit" | "auth" | "other" };

const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/ask-subastian`;

/** True when the assistant has its key. The page shows the chat only then. */
export async function assistantOn(): Promise<boolean> {
  try {
    const r = await fetch(FN, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    return r.ok && (await r.json()).on === true;
  } catch {
    return false;
  }
}

/** Sends the question with a fresh summary of the member's own rows (RLS limits them). */
export async function askSubastian(messages: Turn[]): Promise<AskResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  // Only used to forward the token; the user was just checked with getUser().
  const { data: s } = await supabase.auth.getSession();
  if (!auth.user || !s.session) return { error: "auth" };

  const [profile, subs, stacks, skips] = await Promise.all([
    supabase.from("profiles").select("niche, plan_tier, subscription_status, time_zone, alerts_enabled").eq("id", auth.user.id).maybeSingle(),
    supabase.from("subscriptions").select("*"),
    supabase.from("stacks").select("*").order("name"),
    supabase.from("guard_skips").select("*"),
  ]);
  // Never answer from half a list.
  if (profile.error || subs.error || stacks.error || skips.error) return { error: "other" };

  const p = profile.data;
  const timeZone = (await cookies()).get("tz")?.value ?? p?.time_zone ?? "America/Denver";
  const status = p?.subscription_status ?? null;
  const account = accountSummary({
    subs: subs.data.map((x) => ({ ...x, monthly_cost: Number(x.monthly_cost) })),
    stacks: stacks.data,
    guardSkips: skips.data.map((g) => ({ ...g, monthly_cost: g.monthly_cost === null ? null : Number(g.monthly_cost) })),
    niche: getNicheStack(p?.niche),
    today: todayIn(timeZone),
    alertsEnabled: p?.alerts_enabled ?? true,
    timeZone,
    plan: hasAccess(status) ? `${PLAN_LABEL[p!.plan_tier] ?? p!.plan_tier} (${STATUS_TEXT[status!]})` : "none, private early build, not charged",
  });

  try {
    const r = await fetch(FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session.access_token}` },
      body: JSON.stringify({ messages: messages.slice(-11), account }),
      signal: AbortSignal.timeout(50_000),
    });
    if (r.ok) return (await r.json()) as AskResult;
    return { error: r.status === 429 ? "limit" : r.status === 401 ? "auth" : "other" };
  } catch {
    return { error: "other" };
  }
}
