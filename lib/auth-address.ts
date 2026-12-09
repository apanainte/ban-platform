// Auth users never store a real address. The local part is the emails row id,
// so two emails of one person can both stay signed in.

export function internalAuthEmail(emailId: string): string {
  return `${emailId.toLowerCase()}@users.invalid`;
}

export function authUserAlreadyExists(message: string): boolean {
  return /already.+registered|already exists|email_exists/i.test(message);
}
