import { NextResponse, type NextRequest } from "next/server";
import type { Access } from "@/service/auth-service";

export const SESSION_COOKIE = "pipeline_session";
export const LOGIN_PATH = "/connexion";
export const CHANGE_PASSWORD_PATH = "/mot-de-passe";
export const HOME_PATH = "/prospects";
/** Shown when the session cannot be checked, for example when the database does not answer (issue #10). */
export const UNAVAILABLE_PATH = "/indisponible";
/** The iCal feed: read by Google Agenda and Outlook without a session, protected by its secret token (D-29). */
const FEED_PATH = /^\/agenda\/[^/]+\/pipeline\.ics$/;

/** Where a request must go instead of the page it asked for, or null to let it through. */
export function accessRedirect(access: Access, path: string): string | null {
  switch (access) {
    case "login":
      return path === LOGIN_PATH ? null : LOGIN_PATH;
    case "change-password":
      return path === CHANGE_PASSWORD_PATH ? null : CHANGE_PASSWORD_PATH;
    case "granted":
      return path === LOGIN_PATH || path === CHANGE_PASSWORD_PATH ? HOME_PATH : null;
  }
}

/** Checks every request against the session before any page renders (lot 2). */
export function createAccessProxy(getAccess: (token: string | undefined) => Promise<Access>) {
  return async function proxy(request: NextRequest): Promise<NextResponse> {
    const path = request.nextUrl.pathname;
    if (path === UNAVAILABLE_PATH || FEED_PATH.test(path)) return NextResponse.next();
    let access: Access;
    try {
      access = await getAccess(request.cookies.get(SESSION_COOKIE)?.value);
    } catch (error) {
      // No access without a checked session: show why, keep the address, so that a reload retries.
      console.error("Accès impossible à vérifier :", error instanceof Error ? error.message : error);
      return NextResponse.rewrite(new URL(UNAVAILABLE_PATH, request.url));
    }
    const target = accessRedirect(access, request.nextUrl.pathname);
    return target ? NextResponse.redirect(new URL(target, request.url)) : NextResponse.next();
  };
}
