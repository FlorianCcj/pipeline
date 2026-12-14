import type { Metadata } from "next";
import { LoginForm } from "@/presentation/auth/login-form";
import { login } from "../auth-actions";

export const metadata: Metadata = {
  title: "Connexion · Pipeline",
};

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold text-foreground">Pipeline</h1>
      <LoginForm action={login} />
    </main>
  );
}
