"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  CHANGE_PASSWORD_PATH,
  HOME_PATH,
  LOGIN_PATH,
  SESSION_COOKIE,
} from "@/presentation/auth/access-proxy";
import type { ChangePasswordFormState } from "@/presentation/auth/change-password-form";
import type { LoginFormState } from "@/presentation/auth/login-form";
import { getAuthService } from "@/service";

// Server Actions (D-17) of the login and password screens. The service checks every input (D-22).

export async function login(_previous: LoginFormState, formData: FormData): Promise<LoginFormState> {
  const service = getAuthService();
  const result = await service.login(formData.get("password"));
  if (!result.ok) return { errors: result.errors };

  (await cookies()).set(SESSION_COOKIE, result.session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: service.secureCookies,
    path: "/",
    expires: result.session.expiresAt,
  });
  // Straight to the password screen when a change is due, so the address bar matches the page.
  const access = await service.access(result.session.token);
  redirect(access === "change-password" ? CHANGE_PASSWORD_PATH : HOME_PATH);
}

export async function changePassword(
  _previous: ChangePasswordFormState,
  formData: FormData,
): Promise<ChangePasswordFormState> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const result = await getAuthService().changePassword(token, {
    newPassword: formData.get("newPassword"),
    confirmation: formData.get("confirmation"),
  });
  if (!result.ok) return { errors: result.errors };
  redirect(HOME_PATH);
}

export async function logout(): Promise<void> {
  const store = await cookies();
  await getAuthService().logout(store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  redirect(LOGIN_PATH);
}

/**
 * Every Server Action that reads or writes data calls this first: the proxy already guards the pages,
 * but an action is a public HTTP entry point and checks again.
 */
export async function requireAccess(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const access = await getAuthService().access(token);
  if (access === "login") redirect(LOGIN_PATH);
  if (access === "change-password") redirect(CHANGE_PASSWORD_PATH);
}
