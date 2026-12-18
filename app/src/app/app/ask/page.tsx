import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { assistantOn } from "./actions";
import { AskChat } from "./ask-chat";

export const metadata: Metadata = { title: "Ask Subastian" };

export default function AskPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/app" className="flex items-center gap-2.5">
            <Image src="/emblem.png" alt="" width={32} height={32} priority />
            <span className="font-display text-lg font-extrabold tracking-tight">Subastian</span>
          </Link>
          <Link href="/app" className="rounded-lg px-2 py-1.5 text-sm font-medium text-ink-soft hover:text-ink">
            &larr; Dashboard
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-8">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Ask Subastian</h1>
        <p className="mt-1 text-ink-soft">
          Our AI assistant can see the tools you track here. Ask about your subscriptions or how anything works.
        </p>
        <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-2xl bg-band" aria-busy="true" />}>
          <Ask />
        </Suspense>
        <p className="mt-6 text-sm text-ink-soft">
          Prefer to read? See the <a href="https://subastian.us/help/" className="font-medium text-accent hover:underline">Help page</a>, or email{" "}
          <a href="mailto:daniel@subastian.us" className="font-medium text-accent hover:underline">daniel@subastian.us</a>.
        </p>
      </main>
    </div>
  );
}

async function Ask() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/app/ask");
  if (!(await assistantOn())) {
    return (
      <p className="mt-6 rounded-2xl border border-line bg-surface p-6 text-ink-soft">
        The assistant isn&apos;t available right now. The Help page has written answers.
      </p>
    );
  }
  return <AskChat />;
}
