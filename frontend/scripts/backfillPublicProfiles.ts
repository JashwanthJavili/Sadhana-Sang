import { ref, get } from 'firebase/database';
import { database, auth } from '../services/firebase';
import { publishProfile } from '../services/privacy';
import type { UserSettings } from '../types';

const ADMIN_EMAIL = 'jashwanthjavili7@gmail.com';

/**
 * ADMIN ONLY. Publishes the public "card" of every existing account that has not
 * opened the updated app yet, so they show up in Explore for new devotees.
 */
export const backfillPublicProfiles = async () => {
  if (auth.currentUser?.email !== ADMIN_EMAIL) throw new Error('Admin access required.');

  const [usersSnap, pubSnap, maleSnap, femaleSnap] = await Promise.all([
    get(ref(database, 'users')),
    get(ref(database, 'publicProfiles')),
    get(ref(database, 'circleProfiles/male')),
    get(ref(database, 'circleProfiles/female')),
  ]);
  const published = new Set([...Object.keys(pubSnap.val() || {}), ...Object.keys(maleSnap.val() || {}), ...Object.keys(femaleSnap.val() || {})]);

  const jobs: Promise<void>[] = [];
  let skipped = 0;
  usersSnap.forEach((child) => {
    const uid = child.key!;
    const d = child.val();
    const st = (d?.settings || {}) as UserSettings;
    const userName = st.userName || d?.userName;
    const gender = st.gender || d?.gender;
    if (published.has(uid) || !userName || !gender || st.isFirstTime) {
      skipped++;
      return;
    }
    const settings = { ...st, userName, gender, guruName: st.guruName || d.guruName, iskconCenter: st.iskconCenter || d.iskconCenter } as UserSettings;
    jobs.push(
      publishProfile(uid, settings, { photoURL: d.photoURL, createdAt: d.joinedDate || d.usage?.firstLogin }, { backfill: true, lastSeen: d.lastSeen || d.usage?.lastActive }).catch((e) =>
        console.warn('backfill failed for', uid, e)
      )
    );
  });
  await Promise.all(jobs);
  return { published: jobs.length, skipped };
};
