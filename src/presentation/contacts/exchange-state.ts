/** State of the exchange form; plain module, usable on the server and in the browser. */
export interface ExchangeFormState {
  values: { date: string; note: string; nextContactDate: string };
  /** By field: `date`, `note`, `nextContactDate`, `form`. */
  errors: Partial<Record<string, string>>;
  saved: boolean;
  /** Changes on every answer of the server, so the fields start again from its values. */
  revision: number;
}

export function emptyExchangeForm(today: string): ExchangeFormState {
  return { values: { date: today, note: "", nextContactDate: "" }, errors: {}, saved: false, revision: 0 };
}
