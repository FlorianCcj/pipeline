import type { Metadata } from "next";
import { ChangePasswordForm } from "@/presentation/auth/change-password-form";
import { changePassword } from "../auth-actions";

export const metadata: Metadata = {
  title: "Changer le mot de passe · Pipeline",
};

export default function ChangePasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold text-foreground">Changer le mot de passe</h1>
      <p className="text-muted-foreground">
        Votre mot de passe doit être changé avant de continuer : choisissez-en un nouveau, différent de l&apos;ancien.
      </p>
      <ChangePasswordForm action={changePassword} />
    </main>
  );
}
