"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAccess } from "@/app/auth-actions";
import { CALENDAR_STATE_COOKIE, CALENDARS_PATH } from "@/presentation/calendars/calendar-state";
import { getAuthService, getCalendarService } from "@/service";

/** Sends the user to the provider to grant access to their calendar (lot 6). */
export async function connectCalendar(formData: FormData): Promise<void> {
  await requireAccess();
  const provider = formData.get("provider");
  const result = getCalendarService().startConnection(provider);
  if (!result.ok) redirect(`${CALENDARS_PATH}?resultat=non-configure`);

  (await cookies()).set(CALENDAR_STATE_COOKIE, `${String(provider)}.${result.state}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: getAuthService().secureCookies,
    maxAge: 600,
    path: CALENDARS_PATH,
  });
  redirect(result.url);
}

export async function disconnectCalendar(formData: FormData): Promise<void> {
  await requireAccess();
  await getCalendarService().disconnect(formData.get("provider"));
  refresh();
}

/** Publishes again, for example after a calendar was unreachable. */
export async function syncCalendars(): Promise<void> {
  await requireAccess();
  await getCalendarService().reconcile();
  refresh();
}
