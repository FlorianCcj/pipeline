import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ToContactList } from "@/presentation/contacts/to-contact-list";
import { contactService } from "@/service";

export const metadata: Metadata = {
  title: "À contacter · Pipeline",
};

export default function ToContactPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <h1 className="text-3xl font-semibold text-foreground">À contacter</h1>
      <Suspense fallback={<p className="text-muted-foreground">Chargement des contacts…</p>}>
        <ToContact />
      </Suspense>
    </main>
  );
}

async function ToContact() {
  // Read on every request (D-16): "due" depends on today.
  await connection();
  return <ToContactList contacts={await contactService.toContact()} />;
}
