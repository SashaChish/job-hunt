/** A fixed id. The first migration inserts this row, and until accounts exist every row of the database belongs to it. */
export const OWNER_ID = '0b504bcd-45a2-4101-bcbe-4764892f7f6c';

/** The person a request belongs to: the owner, until accounts exist. */
export const currentUserId = (): string => OWNER_ID;
