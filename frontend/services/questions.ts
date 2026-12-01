import { ref, push, set, get, onValue, off, update, query, orderByChild, limitToLast } from 'firebase/database';
import { database } from './firebase';
import { isGuestMode } from './guest';
import { Question, Answer, Reply } from '../types/questions';

// ============= QUESTIONS =============

const GUEST_NAME_KEY = 'ss_guest_name';
const PUSH_SERVER = ((import.meta.env.VITE_PUSH_SERVER_URL as string | undefined) || 'https://sadhana-sang.onrender.com').replace(/\/$/, '');

/** A random, stable name for this device, e.g. "Guest-4821" */
export const getGuestName = (): string => {
  try {
    const saved = localStorage.getItem(GUEST_NAME_KEY);
    if (saved && /^Guest-\d{4}$/.test(saved)) return saved;
    const name = `Guest-${Math.floor(1000 + Math.random() * 9000)}`;
    localStorage.setItem(GUEST_NAME_KEY, name);
    return name;
  } catch {
    return `Guest-${Math.floor(1000 + Math.random() * 9000)}`;
  }
};

/** Guests are not signed in, so their question is posted through the server. */
export const createGuestQuestion = async (title: string, content: string, tags: string[]): Promise<string> => {
  const res = await fetch(`${PUSH_SERVER}/guest-question`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content, tags, guestName: getGuestName() }),
  });
  if (!res.ok) throw new Error(res.status === 429 ? 'rate-limited' : 'failed');
  return (await res.json()).id as string;
};

export const createQuestion = async (
  userId: string,
  userName: string,
  title: string,
  content: string,
  category: Question['category'],
  tags: string[],
  userPhoto?: string
): Promise<string> => {
  const questionsRef = ref(database, 'questions');
  const newQuestionRef = push(questionsRef);
  
  const question: Question = {
    id: newQuestionRef.key!,
    userId,
    userName,
    userPhoto,
    title,
    content,
    category,
    tags,
    timestamp: Date.now(),
    upvotes: [],
    viewCount: 0,
    answerCount: 0,
  };
  
  await set(newQuestionRef, question);
  return newQuestionRef.key!;
};

/** Guests read the public copy of the forum: no names, no ids — shown as "A devotee" */
const fromPublic = (id: string, q: any): Question => ({
  id,
  userId: '',
  userName: q.guestName || 'A devotee',
  title: q.title || '',
  content: q.content || '',
  category: q.category || 'general',
  tags: q.tags || [],
  timestamp: q.timestamp || 0,
  upvotes: Array.from({ length: q.upvoteCount || 0 }, () => ''),
  viewCount: q.viewCount || 0,
  answerCount: q.answerCount || 0,
});

export const getAllQuestions = (callback: (questions: Question[]) => void, limit?: number) => {
  if (isGuestMode()) {
    const publicRef = ref(database, 'publicContent/questions');
    onValue(
      publicRef,
      (snapshot) => {
        const list: Question[] = [];
        snapshot.forEach((c) => void list.push(fromPublic(c.key!, c.val())));
        callback(list.sort((a, b) => b.timestamp - a.timestamp));
      },
      () => callback([])
    );
    return () => off(publicRef);
  }
  const questionsRef = limit 
    ? query(ref(database, 'questions'), orderByChild('timestamp'), limitToLast(limit))
    : ref(database, 'questions');
  
  onValue(questionsRef, (snapshot) => {
    const questions: Question[] = [];
    snapshot.forEach((childSnapshot) => {
      const q = childSnapshot.val() as Question;
      if (!q.hidden) questions.push(q); // hidden by an admin
    });
    // Sort by timestamp descending (newest first)
    questions.sort((a, b) => b.timestamp - a.timestamp);
    callback(questions);
  }, (error) => {
    console.error('Could not read questions:', error);
    callback([]);
  });

  return () => off(questionsRef);
};

export const getQuestionById = async (questionId: string): Promise<Question | null> => {
  if (isGuestMode()) {
    const snap = await get(ref(database, `publicContent/questions/${questionId}`));
    return snap.exists() ? fromPublic(questionId, snap.val()) : null;
  }
  const snapshot = await get(ref(database, `questions/${questionId}`));
  if (!snapshot.exists()) return null;
  const q = snapshot.val() as Question;
  return q.hidden ? null : q;
};

export const searchQuestions = async (searchTerm: string, category?: Question['category']): Promise<Question[]> => {
  const snapshot = await get(ref(database, 'questions'));
  
  if (!snapshot.exists()) return [];
  
  const questions: Question[] = [];
  snapshot.forEach((childSnapshot) => {
    const q = childSnapshot.val() as Question;
    if (!q.hidden) questions.push(q);
  });
  
  return questions.filter((q) => {
    const matchesSearch = !searchTerm || 
      q.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.tags.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase())) ||
      q.userName.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesCategory = !category || q.category === category;
    
    return matchesSearch && matchesCategory;
  }).sort((a, b) => b.timestamp - a.timestamp);
};

export const upvoteQuestion = async (questionId: string, userId: string) => {
  const questionRef = ref(database, `questions/${questionId}`);
  const snapshot = await get(questionRef);
  
  if (snapshot.exists()) {
    const question = snapshot.val() as Question;
    const upvotes = question.upvotes || [];
    
    if (upvotes.includes(userId)) {
      // Remove upvote
      await update(questionRef, {
        upvotes: upvotes.filter(id => id !== userId),
      });
    } else {
      // Add upvote
      await update(questionRef, {
        upvotes: [...upvotes, userId],
      });
    }
  }
};

export const incrementViewCount = async (questionId: string) => {
  const questionRef = ref(database, `questions/${questionId}`);
  const snapshot = await get(questionRef);
  
  if (snapshot.exists()) {
    const question = snapshot.val() as Question;
    await update(questionRef, {
      viewCount: (question.viewCount || 0) + 1,
    });
  }
};

// ============= ANSWERS =============

export const createAnswer = async (
  questionId: string,
  userId: string,
  userName: string,
  content: string,
  userPhoto?: string
): Promise<string> => {
  const answersRef = ref(database, `answers/${questionId}`);
  const newAnswerRef = push(answersRef);
  
  const answer: Answer = {
    id: newAnswerRef.key!,
    questionId,
    userId,
    userName,
    userPhoto,
    content,
    timestamp: Date.now(),
    upvotes: [],
    isAccepted: false,
    replies: [],
  };
  
  await set(newAnswerRef, answer);
  
  // Update question's answer count
  const questionRef = ref(database, `questions/${questionId}`);
  const snapshot = await get(questionRef);
  if (snapshot.exists()) {
    const question = snapshot.val() as Question;
    await update(questionRef, {
      answerCount: (question.answerCount || 0) + 1,
    });
  }
  
  return newAnswerRef.key!;
};

export const getAnswersForQuestion = (questionId: string, callback: (answers: Answer[]) => void) => {
  const answersRef = ref(database, `answers/${questionId}`);
  
  onValue(answersRef, (snapshot) => {
    const answers: Answer[] = [];
    snapshot.forEach((childSnapshot) => {
      const a = childSnapshot.val() as Answer;
      if (!a.hidden) answers.push(a); // hidden by an admin
    });
    // Sort by accepted first, then by upvotes, then by timestamp
    answers.sort((a, b) => {
      if (a.isAccepted && !b.isAccepted) return -1;
      if (!a.isAccepted && b.isAccepted) return 1;
      const aUpvotes = a.upvotes?.length || 0;
      const bUpvotes = b.upvotes?.length || 0;
      if (aUpvotes !== bUpvotes) {
        return bUpvotes - aUpvotes;
      }
      return a.timestamp - b.timestamp;
    });
    callback(answers);
  });
  
  return () => off(answersRef);
};

export const upvoteAnswer = async (questionId: string, answerId: string, userId: string) => {
  const answerRef = ref(database, `answers/${questionId}/${answerId}`);
  const snapshot = await get(answerRef);
  
  if (snapshot.exists()) {
    const answer = snapshot.val() as Answer;
    const upvotes = answer.upvotes || [];
    
    if (upvotes.includes(userId)) {
      // Remove upvote
      await update(answerRef, {
        upvotes: upvotes.filter(id => id !== userId),
      });
    } else {
      // Add upvote
      await update(answerRef, {
        upvotes: [...upvotes, userId],
      });
    }
  }
};

export const acceptAnswer = async (questionId: string, answerId: string, questionOwnerId: string, currentUserId: string) => {
  // Only question owner can accept answers
  if (questionOwnerId !== currentUserId) {
    throw new Error('Only question owner can accept answers');
  }
  
  // First, unaccept all other answers
  const answersRef = ref(database, `answers/${questionId}`);
  const snapshot = await get(answersRef);
  
  if (snapshot.exists()) {
    const updates: any = {};
    snapshot.forEach((childSnapshot) => {
      if (childSnapshot.key !== answerId) {
        updates[`${childSnapshot.key}/isAccepted`] = false;
      }
    });
    
    if (Object.keys(updates).length > 0) {
      await update(answersRef, updates);
    }
  }
  
  // Accept the selected answer
  await update(ref(database, `answers/${questionId}/${answerId}`), {
    isAccepted: true,
  });
};

// ============= REPLIES =============

export const addReply = async (
  questionId: string,
  answerId: string,
  userId: string,
  userName: string,
  content: string,
  userPhoto?: string
): Promise<string> => {
  const answerRef = ref(database, `answers/${questionId}/${answerId}`);
  const snapshot = await get(answerRef);
  
  if (!snapshot.exists()) {
    throw new Error('Answer not found');
  }
  
  const answer = snapshot.val() as Answer;
  const replies = answer.replies || [];
  
  const newReply: Reply = {
    id: Date.now().toString(),
    answerId,
    userId,
    userName,
    userPhoto,
    content,
    timestamp: Date.now(),
  };
  
  await update(answerRef, {
    replies: [...replies, newReply],
  });
  
  return newReply.id;
};

// ============= USER QUESTIONS =============

export const getUserQuestions = async (userId: string): Promise<Question[]> => {
  const snapshot = await get(ref(database, 'questions'));
  
  if (!snapshot.exists()) return [];
  
  const questions: Question[] = [];
  snapshot.forEach((childSnapshot) => {
    const question = childSnapshot.val() as Question;
    if (question.userId === userId && !question.hidden) {
      questions.push(question);
    }
  });
  
  return questions.sort((a, b) => b.timestamp - a.timestamp);
};

export const getUserAnswers = async (userId: string): Promise<Answer[]> => {
  const snapshot = await get(ref(database, 'answers'));
  
  if (!snapshot.exists()) return [];
  
  const answers: Answer[] = [];
  snapshot.forEach((questionSnapshot) => {
    questionSnapshot.forEach((answerSnapshot) => {
      const answer = answerSnapshot.val() as Answer;
      if (answer.userId === userId && !answer.hidden) {
        answers.push(answer);
      }
    });
  });
  
  return answers.sort((a, b) => b.timestamp - a.timestamp);
};
