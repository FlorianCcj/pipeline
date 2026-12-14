/**
 * The business model shared by the service and the data layer (issue #14, D-31): types and the
 * repository interfaces the service needs. Pure declarations: it imports no layer, no framework, no
 * database client. The data layer implements these interfaces; the presentation goes through the service.
 */
export { PROSPECT_STAGES } from "./prospect";
export type { NewProspect, Prospect, ProspectChanges, ProspectDetails, ProspectRepository, Stage } from "./prospect";
export type { ContactRepository, Exchange, NewExchange, PlannedContact } from "./contact";
export type { AuthRepository, StoredPassword, StoredSession } from "./auth";
