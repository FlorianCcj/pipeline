import type { ProspectDetails } from "@/service";
import type { ProspectSheetFormState, ProspectSheetValues } from "./prospect-sheet";

/** The form values of a saved sheet. */
export function sheetValues(prospect: ProspectDetails): ProspectSheetValues {
  return {
    lastName: prospect.lastName,
    firstName: prospect.firstName ?? "",
    birthDate: prospect.birthDate ?? "",
    emails: [...prospect.emails],
    phones: [...prospect.phones],
  };
}

export function initialSheetState(prospect: ProspectDetails): ProspectSheetFormState {
  return { values: sheetValues(prospect), errors: {}, saved: false, revision: 0 };
}
