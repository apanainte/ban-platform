// Auth users never store a real address. The local part is the emails row id,
// so two emails of one person can both stay signed in.

export function internalAuthEmail(emailId: string): string {
  return `${emailId.toLowerCase()}@users.invalid`;
}

export function authUserAlreadyExists(message: string): boolean {
  return /already.+registered|already exists|email_exists/i.test(message);
}

// getUserById reports a deleted Auth user as not found. Any other error
// is a failed lookup, and the link row stays.
export function authUserIsGone(error: {
  status?: number;
  code?: string;
  message?: string;
} | null): boolean {
  if (!error) {
    return true;
  }
  if (error.status === 404 || error.code === "user_not_found") {
    return true;
  }
  return /user not found/i.test(error.message ?? "");
}
