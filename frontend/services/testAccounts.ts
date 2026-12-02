/**
 * Testing accounts.
 *
 * - damodar@testing.com can be used for any number of profiles. Firebase allows one account
 *   per email, so each profile name maps to its own alias (damodar+<name>@testing.com).
 *   Anything under @testing.com counts as a testing account and is the only kind an admin may delete.
 * - damodar@registration.com is a dry run of the sign-up flow: no account is created and
 *   nothing is written to the database or the device.
 */
export const TEST_EMAIL = 'damodar@testing.com';
export const REG_DRY_RUN_EMAIL = 'damodar@registration.com';

const norm = (e?: string | null) => (e || '').trim().toLowerCase();

export const isSharedTestEmail = (email?: string | null) => norm(email) === TEST_EMAIL;
export const isRegistrationDryRun = (email?: string | null) => norm(email) === REG_DRY_RUN_EMAIL;
/** True for damodar@testing.com and every alias created from it */
export const isTestingAccount = (email?: string | null) => /@testing\.com$/.test(norm(email));

/** The real sign-in email for a testing profile, or null when the name has no usable letters */
export const testAuthEmail = (name: string): string | null => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 30);
  return slug ? `damodar+${slug}@testing.com` : null;
};
