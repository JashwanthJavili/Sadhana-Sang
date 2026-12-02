
export interface TimelineSlot {
  time: string;
  activity: string;
  focus: number; // 0-100%
}

export interface Commitment {
  id: number;
  text: string;
  done: boolean;
}

export interface DailyMetrics {
  wakeUpTime: string;
  sleepTime: string;
  totalSleep: number;
  emotionalStability: number; // 1-10
  disciplineScore: number; // 1-5
  deepStudyHours: number;
  lightStudyHours: number;
  wastedHours: number;
  phoneUsage: number; // minutes
  chantingRounds: number;
  gitaReading: boolean;
  sadhanaQuality: number; // 1-10
  sevaPerformed: string;
  overallPerformance: number; // 1-10
  waterIntake: number; // Liters
  foodDiscipline: number; // 0-10
  energyLevel: number; // 1-10
  mood: number; // 1-10
  // Weekly sadhana card fields (optional; older entries won't have them)
  chantingTime?: string; // HH:MM when rounds were finished
  exerciseMinutes?: number;
  classAttended?: '' | 'yes' | 'no';
  daySleepMinutes?: number;
  readingMinutes?: number;
}

/** Weekly notes that sit alongside seven daily entries */
export interface WeeklyCardNotes {
  weekStart: string; // Monday, YYYY-MM-DD
  nicePoints: string;
  realizations: string;
  concerns: string;
  updatedAt: number;
}

/** Details printed on the shared sadhana card */
export interface SadhanaCardProfile {
  name?: string;
  mentor: string;
  phone: string;
}

export interface Reflections {
  didWell: string;
  heldBack: string;
  improveTomorrow: string;
  avoidTomorrow: string;
  victory: string;
  lostControl: string;
}

export interface DailyEntry {
  id: string; // YYYY-MM-DD
  date: string;
  commitments: Commitment[];
  reasonNotCompleted: string;
  timeline: TimelineSlot[];
  metrics: DailyMetrics;
  reflections: Reflections;
  lastUpdated: number;
}

export interface Quote {
  id: string;
  text: string;
  source: string;
}

export interface UserSettings {
  userName: string;
  gender: 'male' | 'female';
  guruName: string;
  iskconCenter: string;
  themeColor: 'orange' | 'blue' | 'rose';
  language: 'en' | 'hi' | 'te';
  isFirstTime: boolean;
  tourCompleted?: boolean;
  /** false until the "would you like a guided tour?" question has been answered */
  tourAsked?: boolean;
  // Onboarding extras
  city?: string;
  practiceDuration?: string;
  dailyRoundsGoal?: number | null;
  initiationStatus?: string;
  // Privacy settings
  showGuruName?: boolean;
  showIskconCenter?: boolean;
  showLastSeen?: boolean;
  showEmail?: boolean;
  // Messaging privacy
  messagingPrivacy?: 'everyone' | 'connections-only';
  /** 'same-gender' = only Matajis (for a Mataji) / only Prabhujis (for a Prabhuji) can find the profile */
  profileVisibility?: 'everyone' | 'same-gender';
  requestsFrom?: 'everyone' | 'same-gender' | 'nobody';
  // Journey (from onboarding) — private to the user
  referralSource?: string;
  referredBy?: string;
  seeking?: string[];
  sankalpa?: string;
  // Push notification preferences (default on)
  notifyMessages?: boolean;
  notifyRequests?: boolean;
  notifyFestivals?: boolean;
}

export const INITIAL_METRICS: DailyMetrics = {
  wakeUpTime: '',
  sleepTime: '',
  totalSleep: 0,
  emotionalStability: 5,
  disciplineScore: 3,
  deepStudyHours: 0,
  lightStudyHours: 0,
  wastedHours: 0,
  phoneUsage: 0,
  chantingRounds: 0,
  gitaReading: false,
  sadhanaQuality: 5,
  sevaPerformed: '',
  overallPerformance: 5,
  waterIntake: 0,
  foodDiscipline: 5,
  energyLevel: 5,
  mood: 5,
};

export const INITIAL_REFLECTIONS: Reflections = {
  didWell: '',
  heldBack: '',
  improveTomorrow: '',
  avoidTomorrow: '',
  victory: '',
  lostControl: '',
};

export const DEFAULT_QUOTES: Quote[] = [
  { id: '1', text: 'Therefore, STAND UP, O Arjuna! A command from Krishna Himself — get up, rise, act.', source: 'Gita' },
  { id: '2', text: 'The soul does not act, nor cause action, nor enjoy the results.', source: 'Gita' },
  { id: '3', text: 'Lift yourself by your own mind. Krishna will guide you, but YOU must rise first.', source: 'Gita 6.5' },
];

export const DEFAULT_SETTINGS: UserSettings = {
  userName: 'Devotee',
  gender: 'male',
  guruName: '',
  iskconCenter: '',
  themeColor: 'orange',
  language: 'en',
  isFirstTime: true,
  tourCompleted: false,
  messagingPrivacy: 'everyone',
};
