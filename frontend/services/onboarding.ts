import { getSettings, saveSettings } from './storage';
import { publishProfile } from './privacy';
import { createUserProfile, getUserProfile } from './chat';
import type { OnboardingData } from '../components/OnboardingModal';

/** Saves the answers from onboarding / sign-up as the devotee's settings, public card and chat profile. */
export const saveOnboardingProfile = async (
  user: { uid: string; photoURL?: string | null },
  data: OnboardingData,
  opts: { askTour?: boolean } = {}
) => {
  const settings = await getSettings(user.uid);
  const optional = Object.fromEntries(
    Object.entries({
      city: data.city,
      practiceDuration: data.practiceDuration,
      dailyRoundsGoal: data.dailyRoundsGoal,
      initiationStatus: data.initiationStatus,
      referralSource: data.referralSource,
      referredBy: data.referredBy,
      seeking: data.seeking,
      sankalpa: data.sankalpa,
    }).filter(([, v]) => v !== undefined)
  );
  const next = {
    ...settings,
    ...optional,
    userName: data.userName,
    gender: data.gender,
    guruName: data.guruName,
    iskconCenter: data.iskconCenter,
    // Matajis start with more protective defaults (changeable in Settings)
    ...(data.gender === 'female' ? { messagingPrivacy: 'connections-only' as const, showLastSeen: false } : {}),
    language: 'en' as const,
    isFirstTime: false,
    tourCompleted: false,
    // false = the guided-tour question is still to be asked on the first sign-in
    tourAsked: opts.askTour ? false : true,
  };
  await saveSettings(user.uid, next);
  publishProfile(user.uid, next, { photoURL: user.photoURL, createdAt: Date.now() }).catch(() => undefined);

  try {
    const existing = await getUserProfile(user.uid);
    if (!existing) {
      await createUserProfile(user.uid, {
        userName: data.userName,
        guruName: data.guruName,
        iskconCenter: data.iskconCenter,
        photoURL: user.photoURL || undefined,
        gender: data.gender,
      });
    }
  } catch (error) {
    console.error('Error creating user profile:', error);
  }
};
