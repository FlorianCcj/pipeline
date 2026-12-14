import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/presentation/components/ui/button";
import { ProspectList } from "@/presentation/prospects/prospect-list";
import { StageFilter } from "@/presentation/prospects/stage-filter";
import { stageFromParam } from "@/presentation/prospects/stage-labels";
import { lifecycleService } from "@/service";

export const metadata: Metadata = {
  title: "Prospects · Pipeline",
};

export default function ProspectsPage({ searchParams }: PageProps<"/prospects">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold text-foreground">Prospects</h1>
        <Link href="/prospects/nouveau" className={buttonVariants()}>
          Ajouter
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Chargement des prospects…</p>}>
        <Prospects searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Prospects({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Read on every request, never prerendered nor cached (D-16).
  await connection();
  const stage = stageFromParam((await searchParams).etape);
  return (
    <div className="flex flex-col gap-4">
      <StageFilter current={stage} />
      <ProspectList prospects={await lifecycleService.list(stage ?? undefined)} />
    </div>
  );
}

