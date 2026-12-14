import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/presentation/components/ui/button";
import { prospectName } from "@/presentation/prospects/prospect-list";
import { DeleteProspectButton, ProspectSheetForm } from "@/presentation/prospects/prospect-sheet";
import { initialSheetState } from "@/presentation/prospects/sheet-values";
import { prospectService } from "@/service";
import { deleteProspect, updateProspect } from "../actions";

export const metadata: Metadata = {
  title: "Fiche prospect · Pipeline",
};

export default function ProspectPage({ params }: PageProps<"/prospects/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-16">
      <Link href="/prospects" className={buttonVariants({ variant: "link", className: "self-start px-0" })}>
        Retour à la liste
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">Chargement de la fiche…</p>}>
        <ProspectSheet params={params} />
      </Suspense>
    </main>
  );
}

async function ProspectSheet({ params }: { params: Promise<{ id: string }> }) {
  // Read on every request (D-16).
  await connection();
  const { id } = await params;
  const prospect = await prospectService.get(id);
  if (!prospect) notFound();

  return (
    <>
      <h1 className="text-3xl font-semibold text-foreground">{prospectName(prospect)}</h1>
      <ProspectSheetForm initialState={initialSheetState(prospect)} action={updateProspect.bind(null, prospect.id)} />
      <section className="flex flex-col gap-3 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold text-foreground">Effacer</h2>
        <DeleteProspectButton action={deleteProspect.bind(null, prospect.id)} />
      </section>
    </>
  );
}
