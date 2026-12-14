import "server-only";
import { authRepository, prospectRepository } from "@/data";
import { readAuthConfig } from "./auth-config";
import { createAuthService, type AuthService } from "./auth-service";
import { readAppConfig, todayIn } from "./clock";
import { createProspectService } from "./prospect-service";

/** Today's calendar date in APP_TIME_ZONE, read on each call. */
const today = () => todayIn(readAppConfig().timeZone, new Date());

// Wires the services to the repositories chosen by the data layer.
export const prospectService = createProspectService(prospectRepository, { today });

let authService: AuthService | undefined;

/** Built on first use, so that building the app never needs the authentication settings. */
export function getAuthService(): AuthService {
  authService ??= createAuthService({ config: readAuthConfig(), repository: authRepository });
  return authService;
}

export type { Prospect, ProspectDetails } from "@/data";
export type {
  AddProspectResult,
  ProspectErrors,
  ProspectInput,
  ProspectSheetErrors,
  ProspectSheetInput,
} from "./prospect-service";
export type { Access, AuthService, ChangePasswordErrors } from "./auth-service";
