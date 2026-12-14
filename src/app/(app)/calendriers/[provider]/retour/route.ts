import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { requireAccess } from "@/app/auth-actions";
import { CALENDAR_STATE_COOKIE, CALENDARS_PATH } from "@/presentation/calendars/calendar-state";
import { getCalendarService } from "@/service";

/** The provider sends the user back here with a code, or an error (lot 6). */
export async function GET(request: NextRequest, { params }: RouteContext<"/calendriers/[provider]/retour">) {
  await requireAccess();
  const { provider } = await params;

  const store = await cookies();
  const saved = store.get(CALENDAR_STATE_COOKIE)?.value ?? "";
  store.delete({ name: CALENDAR_STATE_COOKIE, path: CALENDARS_PATH });
  const separator = saved.indexOf(".");
  const savedProvider = separator > 0 ? saved.slice(0, separator) : "";
  const expectedState = separator > 0 ? saved.slice(separator + 1) : "";

  const query = request.nextUrl.searchParams;
  if (query.has("error")) redirect(`${CALENDARS_PATH}?resultat=refuse`);

  const result =
    savedProvider === provider
      ? await getCalendarService().completeConnection(provider, {
          code: query.get("code"),
          state: query.get("state"),
          expectedState,
        })
      : { ok: false };
  redirect(`${CALENDARS_PATH}?resultat=${result.ok ? "connecte" : "echec"}`);
}
