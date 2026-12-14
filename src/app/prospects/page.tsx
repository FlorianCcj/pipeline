import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button, buttonVariants } from "@/presentation/components/ui/button";
import { ProspectList } from "@/presentation/prospects/prospect-list";
import { getAuthService, prospectService } from "@/service";
import { logout } from "../auth-actions";

export const metadata: Metadata = {
  title: "Prospects · Pipeline",
};

export default function ProspectsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold text-foreground">Prospects</h1>
        <div className="flex items-center gap-2">
          <Suspense>
            <LogoutButton />
          </Suspense>
          <Link href="/prospects/nouveau" className={buttonVariants()}>
            Ajouter
          </Link>
        </div>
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

async function LogoutButton() {
  await connection();
  if (getAuthService().mode === "off") return null;
  return (
    <form action={logout}>
      <Button type="submit" variant="ghost">
        Se déconnecter
      </Button>
    </form>
  );
}
