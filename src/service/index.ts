import "server-only";
import { authRepository, prospectRepository } from "@/data";
import { readAuthConfig } from "./auth-config";
import { createAuthService, type AuthService } from "./auth-service";
import { createProspectService } from "./prospect-service";

// Wires the services to the repositories chosen by the data layer.
export const prospectService = createProspectService(prospectRepository);

let authService: AuthService | undefined;

/** Built on first use, so that building the app never needs the authentication settings. */
export function getAuthService(): AuthService {
  authService ??= createAuthService({ config: readAuthConfig(), repository: authRepository });
  return authService;
}

export type { Prospect } from "@/data";
export type { AddProspectResult, ProspectErrors, ProspectInput } from "./prospect-service";
export type { Access, AuthService, ChangePasswordErrors } from "./auth-service";
