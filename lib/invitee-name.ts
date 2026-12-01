/**
 * Invitations only take the email: until the person signs in, they show up as the part of the mail before the @.
 * When they join, the DB swaps in the name they typed on their account (migration 0063).
 */
export const inviteeName = (email: string | null | undefined, fullName?: string | null): string =>
  fullName?.trim() || (email ? email.trim().split("@")[0]! : "Sin nombre");
