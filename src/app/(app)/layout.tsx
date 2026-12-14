import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { logout } from "@/app/auth-actions";
import { Button, buttonVariants } from "@/presentation/components/ui/button";
import { getAuthService } from "@/service";

const NAV_LINK = buttonVariants({ variant: "ghost" });

/** The pages of the app: a header to move between the lists, and to sign out. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-rule">
        <nav aria-label="Navigation principale" className="mx-auto flex w-full max-w-3xl items-center gap-1 px-6 py-3">
          <Link href="/prospects" className={NAV_LINK}>
            Prospects
          </Link>
          <Link href="/a-contacter" className={NAV_LINK}>
            À contacter
          </Link>
          <Link href="/calendriers" className={NAV_LINK}>
            Calendriers
          </Link>
          <div className="ml-auto">
            <Suspense>
              <LogoutButton />
            </Suspense>
          </div>
        </nav>
      </header>
      {children}
    </>
  );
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
