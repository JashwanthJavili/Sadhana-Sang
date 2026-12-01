import { ref, get, set, child } from 'firebase/database';
import { db } from './firebase';
import { DailyEntry, UserSettings, INITIAL_METRICS, INITIAL_REFLECTIONS, DEFAULT_SETTINGS, WeeklyCardNotes, SadhanaCardProfile } from '../types';

// Helper to generate default slots
export const generateTimeSlots = () => {
  const slots = [];
  const startHour = 4;
  const endHour = 23;

  for (let h = startHour; h <= endHour; h++) {
    const hour = h > 12 ? h - 12 : h;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const nextH = h === 23 ? 0 : h + 1; 
    
    slots.push({
      time: `${hour}:00 – ${hour}:30 ${ampm}`,
      activity: '',
      focus: 0,
    });
    
    const nextHourDisplay = h === 23 ? '12' : (hour === 12 ? '1' : (h === 11 ? '12' : hour));
    const nextAmPm = h === 11 ? 'PM' : (h === 23 ? 'AM' : ampm);

    slots.push({
      time: `${hour}:30 – ${nextHourDisplay}:00 ${nextAmPm === ampm ? '' : nextAmPm}`,
      activity: '',
      focus: 0,
    });
  }
  return slots;
};

// --- Storage Logic ---

const isGuest = (userId: string) => {
  // CRITICAL: Only 'guest' user ID should use localStorage
  // This prevents ANY authenticated user from accidentally using local storage
  return userId === 'guest';
};

// SAFETY CHECK: Prevent authenticated users from ever touching localStorage
const validateGuestOnly = (userId: string, operation: string) => {
  if (!isGuest(userId)) {
    console.error(`CRITICAL ERROR: Attempted ${operation} with localStorage for authenticated user ${userId}`);
    throw new Error('Authenticated users cannot use localStorage. This is a critical security issue.');
  }
};

// Create a default empty entry structure
export const createDefaultEntry = (dateStr: string): DailyEntry => ({
  id: dateStr,
  date: dateStr,
  commitments: Array(5).fill(null).map((_, i) => ({ id: i + 1, text: '', done: false })),
  reasonNotCompleted: '',
  timeline: generateTimeSlots(),
  metrics: { ...INITIAL_METRICS },
  reflections: { ...INITIAL_REFLECTIONS },
  lastUpdated: Date.now(),
});

export const getEntry = async (userId: string, dateStr: string): Promise<DailyEntry> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'getEntry');
    const localData = localStorage.getItem(`sl_${userId}_entry_${dateStr}`);
    if (localData) {
      return JSON.parse(localData);
    }
    return createDefaultEntry(dateStr);
  }

  try {
    const dbRef = ref(db);
    const snapshot = await get(child(dbRef, `users/${userId}/entries/${dateStr}`));
    
    if (snapshot.exists()) {
      return snapshot.val();
    } else {
      return createDefaultEntry(dateStr);
    }
  } catch (error) {
    console.error("Error getting entry:", error);
    // Fallback to empty if offline/error
    return createDefaultEntry(dateStr);
  }
};

export const saveEntry = async (userId: string, entry: DailyEntry): Promise<void> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'saveEntry');
    localStorage.setItem(`sl_${userId}_entry_${entry.date}`, JSON.stringify(entry));
    return;
  }

  try {
    await set(ref(db, `users/${userId}/entries/${entry.date}`), entry);
  } catch (error) {
    console.error("Error saving entry:", error);
    throw error;
  }
};

export const getAllEntries = async (userId: string): Promise<DailyEntry[]> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'getAllEntries');
    const entries: DailyEntry[] = [];
    const keyPrefix = `sl_${userId}_entry_`;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(keyPrefix)) {
        try {
          const entry = JSON.parse(localStorage.getItem(key) || '{}');
          if (entry.id) entries.push(entry);
        } catch (e) { console.error("Bad local entry", e); }
      }
    }
    return entries.sort((a, b) => b.id.localeCompare(a.id));
  }

  try {
    const dbRef = ref(db);
    const snapshot = await get(child(dbRef, `users/${userId}/entries`));
    
    if (snapshot.exists()) {
      const data = snapshot.val();
      return (Object.values(data) as DailyEntry[]).sort((a, b) => b.id.localeCompare(a.id));
    }
    return [];
  } catch (error) {
    console.error("Error fetching history:", error);
    return [];
  }
};

/* ----------------------------- Weekly sadhana card ----------------------------- */

export const emptyWeeklyNotes = (weekStart: string): WeeklyCardNotes => ({
  weekStart,
  nicePoints: '',
  realizations: '',
  concerns: '',
  updatedAt: 0,
});

export const getWeeklyNotes = async (userId: string, weekStart: string): Promise<WeeklyCardNotes> => {
  if (isGuest(userId)) {
    const raw = localStorage.getItem(`sl_${userId}_week_${weekStart}`);
    return raw ? { ...emptyWeeklyNotes(weekStart), ...JSON.parse(raw) } : emptyWeeklyNotes(weekStart);
  }
  try {
    const snap = await get(ref(db, `users/${userId}/sadhanaCard/weeks/${weekStart}`));
    return snap.exists() ? { ...emptyWeeklyNotes(weekStart), ...snap.val() } : emptyWeeklyNotes(weekStart);
  } catch (error) {
    console.error('Error getting weekly notes:', error);
    return emptyWeeklyNotes(weekStart);
  }
};

export const saveWeeklyNotes = async (userId: string, notes: WeeklyCardNotes): Promise<void> => {
  const data = { ...notes, updatedAt: Date.now() };
  if (isGuest(userId)) {
    localStorage.setItem(`sl_${userId}_week_${notes.weekStart}`, JSON.stringify(data));
    return;
  }
  await set(ref(db, `users/${userId}/sadhanaCard/weeks/${notes.weekStart}`), data);
};

export const getCardProfile = async (userId: string): Promise<SadhanaCardProfile> => {
  const empty = { name: '', mentor: '', phone: '' };
  if (isGuest(userId)) {
    const raw = localStorage.getItem(`sl_${userId}_card_profile`);
    return raw ? { ...empty, ...JSON.parse(raw) } : empty;
  }
  try {
    const snap = await get(ref(db, `users/${userId}/sadhanaCard/profile`));
    return snap.exists() ? { ...empty, ...snap.val() } : empty;
  } catch {
    return empty;
  }
};

export const saveCardProfile = async (userId: string, profile: SadhanaCardProfile): Promise<void> => {
  if (isGuest(userId)) {
    localStorage.setItem(`sl_${userId}_card_profile`, JSON.stringify(profile));
    return;
  }
  await set(ref(db, `users/${userId}/sadhanaCard/profile`), profile);
};

export const getSettings = async (userId: string): Promise<UserSettings> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'getSettings');
    const local = localStorage.getItem(`sl_${userId}_settings`);
    if (local) return { ...DEFAULT_SETTINGS, ...JSON.parse(local) };
    return DEFAULT_SETTINGS;
  }

  try {
    const dbRef = ref(db);
    const snapshot = await get(child(dbRef, `users/${userId}/settings`));
    
    if (snapshot.exists()) {
      const userSettings = snapshot.val();
      // CRITICAL: If user has cleared their data, don't return defaults
      // Only merge defaults if user has actual saved settings
      // A missing gender stays missing (never defaults to male), so the person is asked once
      return { ...DEFAULT_SETTINGS, ...userSettings, gender: userSettings.gender } as UserSettings;
    }
    
    // CRITICAL FIX: Don't auto-create settings, return minimal empty settings
    // This prevents useSyncChatProfile from re-creating deleted data
    console.log('⚠️ No settings found for user, returning empty settings (not defaults)');
    return {
      ...DEFAULT_SETTINGS,
      gender: undefined as unknown as UserSettings['gender'],
      userName: '', // Empty instead of 'Bhakta'
      guruName: '', // Empty instead of default guru
      iskconCenter: '', // Empty instead of default center
    };
  } catch (error) {
    console.error("Error fetching settings:", error);
    return {
      ...DEFAULT_SETTINGS,
      userName: '',
      guruName: '',
      iskconCenter: '',
    };
  }
};

export const saveSettings = async (userId: string, settings: UserSettings): Promise<void> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'saveSettings');
    localStorage.setItem(`sl_${userId}_settings`, JSON.stringify(settings));
    return;
  }

  try {
    // Firebase rejects undefined values (e.g. a gender that was never chosen)
    await set(ref(db, `users/${userId}/settings`), JSON.parse(JSON.stringify(settings)));
  } catch (error) {
    console.error("Error saving settings:", error);
    throw error;
  }
};

// --- Journal Functions ---

export interface JournalEntry {
  id: string;
  date: string;
  timestamp: number;
  title: string;
  content: string;
  mood: 'peaceful' | 'joyful' | 'contemplative' | 'struggling' | 'grateful';
  tags: string[];
}

export const getJournalEntries = async (userId: string): Promise<JournalEntry[]> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'getJournalEntries');
    const entries: JournalEntry[] = [];
    const keyPrefix = `sl_${userId}_journal_`;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(keyPrefix)) {
        try {
          const entry = JSON.parse(localStorage.getItem(key) || '{}');
          if (entry.id) entries.push(entry);
        } catch (e) { console.error("Bad journal entry", e); }
      }
    }
    return entries.sort((a, b) => b.timestamp - a.timestamp);
  }

  try {
    const dbRef = ref(db);
    const snapshot = await get(child(dbRef, `users/${userId}/journal`));
    
    if (snapshot.exists()) {
      const data = snapshot.val();
      return (Object.values(data) as JournalEntry[]).sort((a, b) => b.timestamp - a.timestamp);
    }
    return [];
  } catch (error) {
    console.error("Error fetching journal:", error);
    return [];
  }
};

export const saveJournalEntry = async (userId: string, entry: JournalEntry): Promise<void> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'saveJournalEntry');
    localStorage.setItem(`sl_${userId}_journal_${entry.id}`, JSON.stringify(entry));
    return;
  }

  try {
    await set(ref(db, `users/${userId}/journal/${entry.id}`), entry);
  } catch (error) {
    console.error("Error saving journal entry:", error);
    throw error;
  }
};

export const deleteJournalEntry = async (userId: string, entryId: string): Promise<void> => {
  if (isGuest(userId)) {
    validateGuestOnly(userId, 'deleteJournalEntry');
    localStorage.removeItem(`sl_${userId}_journal_${entryId}`);
    return;
  }

  try {
    await set(ref(db, `users/${userId}/journal/${entryId}`), null);
  } catch (error) {
    console.error("Error deleting journal entry:", error);
    throw error;
  }
};

// --- Usage Tracking ---

export const trackUsage = async (userId: string, userEmail?: string): Promise<void> => {
  if (isGuest(userId)) return;

  try {
    const dbRef = ref(db);
    const userRef = ref(db, `users/${userId}`);
    const usageRef = ref(db, `users/${userId}/usage`);
    
    // Get existing usage data
    const snapshot = await get(child(dbRef, `users/${userId}/usage`));
    
    const usage = snapshot.exists() ? snapshot.val() : {
      loginCount: 0,
      totalDaysActive: 0,
      lastFeedbackPrompt: 0,
      firstLogin: Date.now()
    };

    usage.loginCount += 1;
    usage.lastActive = Date.now();

    // Save usage data
    await set(usageRef, usage);
    
    // Save email at user root level if provided
    if (userEmail) {
      const userSnapshot = await get(userRef);
      const userData = userSnapshot.exists() ? userSnapshot.val() : {};
      
      // Only update email if it's not already set
      if (!userData.email) {
        await set(ref(db, `users/${userId}/email`), userEmail);
      }
    }
  } catch (error) {
    console.error("Error tracking usage:", error);
  }
};


// Removed seedDataIfEmpty - new users should start with empty data, not fake history

// AUTOMATIC CLEANUP: Remove fake seed data that was created before this fix
export const cleanupFakeSeedData = async (userId: string): Promise<number> => {
  if (isGuest(userId)) return 0;
  
  try {
    const entries = await getAllEntries(userId);
    let removedCount = 0;
    
    // Detect fake entries: they have generic "Commitment 1, 2, 3..." text
    const fakeEntries = entries.filter(entry => {
      const hasGenericCommitments = entry.commitments.some(c => 
        c.text.match(/^Commitment \d+$/)
      );
      return hasGenericCommitments;
    });
    
    // Delete all fake entries
    for (const entry of fakeEntries) {
      await set(ref(db, `users/${userId}/entries/${entry.date}`), null);
      removedCount++;
    }
    
    if (removedCount > 0) {
      console.log(`🧹 Auto-cleaned ${removedCount} fake seed entries for user ${userId}`);
    }
    
    return removedCount;
  } catch (error) {
    console.error('Error cleaning fake data:', error);
    return 0;
  }
};