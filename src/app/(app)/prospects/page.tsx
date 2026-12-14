import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/presentation/components/ui/button";
import { ProspectList } from "@/presentation/prospects/prospect-list";
import { prospectService } from "@/service";

export const metadata: Metadata = {
  title: "Prospects · Pipeline",
};

export default function ProspectsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold text-foreground">Prospects</h1>
        <Link href="/prospects/nouveau" className={buttonVariants()}>
          Ajouter
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Chargement des prospects…</p>}>
        <Prospects />
      </Suspense>
    </main>
  );
}

async function Prospects() {
  // Read on every request, never prerendered nor cached (D-16).
  await connection();
  return <ProspectList prospects={await prospectService.list()} />;
}

