import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/presentation/components/ui/button";
import { ProspectForm } from "@/presentation/prospects/prospect-form";
import { addProspect } from "@/app/(app)/prospects/actions";

export const metadata: Metadata = {
  title: "Nouveau prospect · Pipeline",
};

export default function NewProspectPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 py-16">
      <Link href="/prospects" className={buttonVariants({ variant: "link", className: "self-start px-0" })}>
        Retour à la liste
      </Link>
      <h1 className="text-3xl font-semibold text-foreground">Nouveau prospect</h1>
      <ProspectForm action={addProspect} />
    </main>
  );
}
