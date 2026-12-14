import { createAccessProxy } from "@/presentation/auth/access-proxy";
import { getAuthService } from "@/service";

// Runs before every page and Server Action (Node.js runtime): no data without access (lot 2).
export const proxy = createAccessProxy((token) => getAuthService().access(token));

export const config = {
  // Everything but the static files.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
