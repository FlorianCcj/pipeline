import "server-only";
import { prospectRepository } from "@/data";
import { createProspectService } from "./prospect-service";

// Wires the services to the repositories chosen by the data layer.
export const prospectService = createProspectService(prospectRepository);

export type { Prospect } from "@/data";
export type { AddProspectResult, ProspectErrors, ProspectInput } from "./prospect-service";
