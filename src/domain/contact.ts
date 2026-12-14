// The contact model and the repository the service needs (issue #14, D-31).

/** A contact with a prospect, closed with the date of the next one (lot 4). */
export interface Exchange {
  id: string;
  prospectId: string;
  /** YYYY-MM-DD */
  date: string;
  note: string;
  /** YYYY-MM-DD */
  nextContactDate: string;
}

export type NewExchange = Omit<Exchange, "id">;

/** The next contact of a prospect: an event of the app's calendar. At most one per prospect. */
export interface PlannedContact {
  id: string;
  prospectId: string;
  /** YYYY-MM-DD */
  date: string;
}

export interface ContactRepository {
  /** Records the exchange and plans the next contact: moves the prospect's event, or creates it. */
  closeExchange(exchange: NewExchange): Promise<{ exchange: Exchange; plannedContact: PlannedContact }>;
  /** Newest first. */
  listExchanges(prospectId: string): Promise<Exchange[]>;
  getPlannedContact(prospectId: string): Promise<PlannedContact | null>;
  /** Null when the prospect has no planned contact. */
  movePlannedContact(prospectId: string, date: string): Promise<PlannedContact | null>;
  /** Every planned contact, soonest first. */
  listPlannedContacts(): Promise<PlannedContact[]>;
  /** False when the prospect had no planned contact. */
  removePlannedContact(prospectId: string): Promise<boolean>;
}
