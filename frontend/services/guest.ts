/**
 * Guest mode.
 *
 * A guest is never signed in to Firebase, so the database rules keep every
 * user-related node closed to them. Shared content (mantras, calendar, Ekadashi,
 * forum questions) is read from `publicContent/*` instead — a copy the server
 * publishes with every name, id and email removed.
 */
let guest = false;

export const setGuestMode = (on: boolean) => {
  guest = on;
};

export const isGuestMode = () => guest;

/** Database path for shared content: the public copy for guests, the live node for members. */
export const contentPath = (path: string) => (guest ? `publicContent/${path}` : path);
