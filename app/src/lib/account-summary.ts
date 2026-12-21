import type { GuardSkip, Stack, Subscription } from "@/lib/database.types";
import type { NicheStack } from "./niche-stacks.ts";
import { viewStack } from "./niche-stacks.ts";
import { guardSavings } from "./purchase-guard.ts";
import { STATUS_LABEL, daysBetween, formatDate, isNeglected, money, relativeDays, sortForList, summarize, type Status } from "./subscriptions.ts";

/**
 * The signed-in member's list as plain text, for Ask Subastian. Every total comes from the same
 * functions as the dashboard, so the assistant and the screen always show the same numbers.
 * No name, email or account id goes in.
 */

const MAX_TOOLS = 150;

/** Names are typed by users: one line, sane length. */
function clean(s: string, max = 80): string {
  return s.replace(/\s+/g, " ").trim().slice(0, max);
}

function toolLine(s: Subscription, today: string, stackName: Map<string, string>): string {
  const parts = [
    STATUS_LABEL[s.status as Status] ?? s.status,
    `${money(s.monthly_cost)}/mo${s.billing_cycle === "yearly" && s.status !== "trial" ? ` (billed yearly, ${money(Math.round(s.monthly_cost * 1200) / 100)}/yr)` : ""}`,
    s.category,
  ];
  const date = s.status === "trial" ? s.trial_ends_at : s.status === "active" ? s.renewal_date : null;
  if (date) parts.push(`${s.status === "trial" ? "trial ends" : "renews"} ${formatDate(date)} (${relativeDays(daysBetween(today, date))})`);
  else if (s.status === "trial" || s.status === "active") parts.push(`no ${s.status === "trial" ? "trial end" : "renewal"} date entered, so no alerts`);
  if (s.status === "active") {
    parts.push(s.last_used_at ? `last used ${formatDate(s.last_used_at)}` : `no last-used date, added ${formatDate(s.created_at.slice(0, 10))}`);
    if (isNeglected(s, today)) parts.push("FLAGGED UNUSED 30+ DAYS");
  }
  if (s.trial_outcome === "cancelled") parts.push("cancelled during its trial");
  const stack = stackName.get(s.stack_id ?? "");
  if (stack) parts.push(`stack: ${clean(stack)}`);
  return `- ${clean(s.tool_name)}: ${parts.join("; ")}`;
}

export function accountSummary(input: {
  subs: Subscription[];
  stacks: Stack[];
  guardSkips: GuardSkip[];
  niche: NicheStack | null;
  today: string;
  alertsEnabled: boolean;
  timeZone: string;
  plan: string;
}): string {
  const { subs, stacks, guardSkips, niche, today } = input;
  const s = summarize(subs, today);
  const guarded = guardSavings(guardSkips, subs);
  const unused = subs.filter((x) => isNeglected(x, today));
  const unusedCost = unused.reduce((sum, x) => sum + x.monthly_cost, 0);
  const out: string[] = [
    `Today: ${formatDate(today)}. Time zone: ${input.timeZone.replace(/_/g, " ")}.`,
    `Subastian plan: ${input.plan}. Email alerts: ${input.alertsEnabled ? "on" : "off"}.`,
  ];
  if (!subs.length) return [...out, "This member hasn't added any subscriptions yet."].join("\n");

  out.push(
    "",
    "TOTALS (same as their dashboard)",
    `- Monthly spend: ${money(s.monthlySpend)} across ${s.activeCount} active tools (${money(s.monthlySpend * 12)} a year)`,
    `- Free trials: ${s.openTrials}, ${s.trialsEndingSoon} ending within 7 days`,
    `- Renewing in the next 30 days: ${s.renewalsNext30} tools, ${money(s.renewalsNext30Cost)} in monthly cost`,
    `- Neglect Radar: ${unused.length ? `${unused.length} unused 30+ days, ${money(unusedCost)}/mo: ${unused.map((x) => clean(x.tool_name)).join(", ")}` : "nothing flagged"}`,
    `- Possible overlap: ${s.overlapCategories.length ? s.overlapCategories.map((o) => `${o.category} (${o.tools.map((t) => clean(t)).join(", ")})`).join("; ") : "none"}`,
    `- Not paying for: ${money(s.savedMonthly + guarded.monthly)}/mo (${money(s.savedMonthly)} from cancelled trials, ${money(guarded.monthly)} from ${guarded.count} tools Purchase Guard stopped)`,
  );

  if (niche) {
    const v = viewStack(niche, subs);
    const missing = [
      ...v.singles.filter((t) => t.state === "none" || t.state === "dropped").map((t) => t.tool.job),
      ...v.groups.filter((g) => !g.tools.some((t) => t.state === "have" || t.state === "trying")).map((g) => g.tools[0].tool.job),
    ];
    out.push("", `NICHE STACK: ${niche.niche}`,
      `- Jobs covered: ${v.covered} of ${v.jobs}. They pay ${money(v.yourMonthly)}/mo for this stack's tools; the lean version is ${money(v.leanMonthly)}/mo.`,
      `- Jobs not covered: ${missing.length ? missing.join("; ") : "none"}`);
  } else out.push("", "NICHE STACK: not picked yet");

  const names = new Map(stacks.map((x) => [x.id, x.name]));
  if (stacks.length) {
    out.push("", "THEIR STACKS", ...stacks.slice(0, 50).map((st) => {
      const mine = subs.filter((x) => x.stack_id === st.id && x.status === "active");
      return `- ${clean(st.name)}: ${mine.length} active, ${money(mine.reduce((a, b) => a + b.monthly_cost, 0))}/mo`;
    }));
  }
  const sorted = sortForList(subs);
  out.push("", "TOOLS", ...sorted.slice(0, MAX_TOOLS).map((x) => toolLine(x, today, names)));
  if (sorted.length > MAX_TOOLS) out.push(`(${sorted.length - MAX_TOOLS} more not shown)`);
  return out.join("\n");
}
