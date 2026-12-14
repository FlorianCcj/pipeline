// The prospect model and the repository the service needs (issue #14, D-31): no layer owns it.

/** The stages of the life cycle, as stored (D-02). The rules between them live in the service. */
export const PROSPECT_STAGES = ["nouveau", "contacte", "en-discussion", "gagne", "perdu"] as const;
export type Stage = (typeof PROSPECT_STAGES)[number];

export interface Prospect {
  id: string;
  lastName: string;
  firstName: string | null;
  stage: Stage;
}

/** A new prospect always starts at the « nouveau » stage. */
export type NewProspect = Pick<Prospect, "lastName" | "firstName">;

/** The whole sheet of a prospect (lot 3). */
export interface ProspectDetails extends Prospect {
  /** Calendar date, YYYY-MM-DD. */
  birthDate: string | null;
  emails: string[];
  phones: string[];
}

/** What the sheet changes: everything but the id and the stage. */
export type ProspectChanges = Omit<ProspectDetails, "id" | "stage">;

export interface ProspectRepository {
  add(prospect: NewProspect): Promise<Prospect>;
  /** All prospects, sorted by last name then first name. */
  list(): Promise<Prospect[]>;
  get(id: string): Promise<ProspectDetails | null>;
  /** Replaces the whole sheet. Null when the prospect does not exist. */
  update(id: string, changes: ProspectChanges): Promise<ProspectDetails | null>;
  /** Null when the prospect does not exist. */
  setStage(id: string, stage: Stage): Promise<Prospect | null>;
  /** Erases the prospect and everything about it. False when it did not exist. */
  remove(id: string): Promise<boolean>;
}
