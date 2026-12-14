import { NextResponse, type NextRequest } from "next/server";
import type { Access } from "@/service/auth-service";

export const SESSION_COOKIE = "pipeline_session";
export const LOGIN_PATH = "/connexion";
export const CHANGE_PASSWORD_PATH = "/mot-de-passe";
export const HOME_PATH = "/prospects";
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
    if (FEED_PATH.test(request.nextUrl.pathname)) return NextResponse.next();
    const access = await getAccess(request.cookies.get(SESSION_COOKIE)?.value);
    const target = accessRedirect(access, request.nextUrl.pathname);
    return target ? NextResponse.redirect(new URL(target, request.url)) : NextResponse.next();
  };
}
