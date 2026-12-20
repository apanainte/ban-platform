// R46: a field people never see. A form that fills it in was sent by a
// script: it gets the normal "thank you" page, and nothing is saved or sent.
export const spamTrapField = "website";

export function spamTrapFilled(formData: FormData): boolean {
  const value = formData.get(spamTrapField);
  return typeof value === "string" && value.trim().length > 0;
}
