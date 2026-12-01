import CollapsibleSearch from '../components/CollapsibleSearch';
import SharedAvatar, { guessGender } from '../components/Avatar';
import React, { useEffect, useState } from 'react';
import { PageLoader } from '../components/LoadingScreen';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Question } from '../types/questions';
import { getAllQuestions, upvoteQuestion } from '../services/questions';
import { isAdmin } from '../services/admin';
import { database } from '../services/firebase';
import { ref, update } from 'firebase/database';
import { FORUM_SEED } from '../utils/forumSeed';
import { Plus, ThumbsUp, MessageCircle, HelpCircle } from 'lucide-react';

const timeAgo = (timestamp: number) => {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;
  if (seconds < 604800) {
    const d = Math.floor(seconds / 86400);
    return `${d} ${d === 1 ? 'day' : 'days'} ago`;
  }
  return new Date(timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const Avatar: React.FC<{ name: string; photo?: string; size?: 'xs' | 'sm' | 'md' }> = ({ name, size = 'sm' }) => (
  <SharedAvatar name={name} gender={guessGender(name)} className={size === 'md' ? 'h-10 w-10' : size === 'xs' ? 'h-6 w-6' : 'h-7 w-7'} />
);

type SortKey = 'recent' | 'popular' | 'unanswered';

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: 'recent', label: 'Newest' },
  { value: 'popular', label: 'Popular' },
  { value: 'unanswered', label: 'Not answered' },
];

const QuestionsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [filteredQuestions, setFilteredQuestions] = useState<Question[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [loading, setLoading] = useState(true);
  const [admin, setAdmin] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    isAdmin().then(setAdmin).catch(() => undefined);
  }, []);

  // Admin only: adds the starter questions and answers (skips any already added)
  const importSamples = async () => {
    setImporting(true);
    try {
      const now = Date.now();
      const updates: Record<string, unknown> = {};
      FORUM_SEED.forEach((f, i) => {
        const qid = `seed-${f.slug}`;
        if (questions.some((q) => q.id === qid)) return;
        const t = now - (i + 1) * 3_600_000 * 5;
        updates[`questions/${qid}`] = {
          id: qid,
          userId: `seed-asker-${i}`,
          userName: f.askedBy,
          title: f.title,
          content: '',
          category: f.category,
          tags: f.tags,
          timestamp: t,
          upvotes: [],
          viewCount: 0,
          answerCount: 1,
        };
        const aid = `seed-a-${f.slug}`;
        updates[`answers/${qid}/${aid}`] = {
          id: aid,
          questionId: qid,
          userId: `seed-answerer-${i}`,
          userName: f.answeredBy,
          content: `${f.answer}

Reference: [${f.reference.label}](${f.reference.url})`,
          timestamp: t + 1_800_000,
          upvotes: [],
          isAccepted: false,
          replies: [],
        };
      });
      if (Object.keys(updates).length) await update(ref(database), updates);
    } catch (e) {
      console.error('Could not add sample questions', e);
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => {
    const unsubscribe = getAllQuestions((fetchedQuestions) => {
      setQuestions(fetchedQuestions);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let filtered = [...questions];

    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (q) =>
          q.title.toLowerCase().includes(s) ||
          q.content.toLowerCase().includes(s) ||
          q.userName.toLowerCase().includes(s) ||
          q.tags.some((tag) => tag.toLowerCase().includes(s))
      );
    }

    filtered.sort((a, b) => {
      if (sortBy === 'recent') {
        return b.timestamp - a.timestamp;
      } else if (sortBy === 'popular') {
        return b.upvotes.length + b.viewCount - (a.upvotes.length + a.viewCount);
      } else {
        if (a.answerCount === 0 && b.answerCount > 0) return -1;
        if (a.answerCount > 0 && b.answerCount === 0) return 1;
        return b.timestamp - a.timestamp;
      }
    });

    setFilteredQuestions(filtered);
  }, [questions, searchTerm, sortBy]);

  const handleUpvote = async (questionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    if (user.uid === 'guest') return navigate('/login');
    await upvoteQuestion(questionId, user.uid);
  };

  if (loading) return <PageLoader label="Loading questions…" />;

  const filtering = !!searchTerm;

  return (
    <div className="mx-auto max-w-3xl space-y-4 animate-rise-in sm:space-y-5">
      {/* Ask + search (page title is already in the top bar) */}
      <div className="flex items-center gap-2">
        <button onClick={() => navigate('/questions/ask')} className="btn-primary h-11 flex-1 sm:flex-none">
          <Plus size={16} /> Ask a question
        </button>
        <div className="flex flex-1 justify-end">
          <CollapsibleSearch value={searchTerm} onChange={setSearchTerm} placeholder="Search questions" />
        </div>
      </div>

      {admin && !questions.some((q) => q.id.startsWith('seed-')) && (
        <button onClick={importSamples} disabled={importing} className="btn-secondary btn-sm">
          {importing ? 'Adding…' : 'Add starter questions'}
        </button>
      )}

      {/* Count + sort */}
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs font-medium text-[#6B5D58]">
          {filteredQuestions.length} {filteredQuestions.length === 1 ? 'question' : 'questions'}
        </p>
        <div className="inline-flex shrink-0 rounded-xl bg-sandal-100 p-1 ring-1 ring-sandal-200" role="tablist" aria-label="Sort questions">
          {SORTS.map((s) => (
            <button
              key={s.value}
              role="tab"
              aria-selected={sortBy === s.value}
              onClick={() => setSortBy(s.value)}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                sortBy === s.value ? 'bg-white text-maroon-900 shadow-soft' : 'text-[#6B5D58] hover:text-maroon-900'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {filteredQuestions.length === 0 ? (
        <div className="rounded-3xl bg-white p-8 text-center shadow-soft ring-1 ring-sandal-200 sm:p-10">
          <HelpCircle size={32} className="mx-auto text-maroon-900/25" />
          <p className="mt-3 text-sm font-semibold text-maroon-900">{filtering ? 'No questions found' : 'No questions yet'}</p>
          <p className="mt-1 text-sm text-[#6B5D58]">{filtering ? 'Try a different word or topic.' : 'Be the first to ask something.'}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredQuestions.map((q, i) => {
            const liked = !!user && !!q.upvotes?.includes(user.uid);
            return (
              <li key={q.id} className="animate-rise-in" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <div
                  role="link"
                  tabIndex={0}
                  onClick={() => navigate(`/questions/${q.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') navigate(`/questions/${q.id}`);
                  }}
                  className="cursor-pointer rounded-2xl bg-white p-4 shadow-soft ring-1 ring-sandal-200 transition hover:-translate-y-px hover:shadow-card hover:ring-marigold-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-marigold-400 sm:p-5"
                >
                  <h2 className="break-words text-base font-semibold leading-snug text-maroon-900">{q.title}</h2>
                  {q.content && q.content.trim() !== q.title.trim() && (
                    <p className="mt-1 line-clamp-2 break-words text-sm leading-relaxed text-maroon-900/60">{q.content}</p>
                  )}

                  <div className="mt-3.5 flex items-center gap-3 border-t border-sandal-100 pt-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Avatar name={q.userName} photo={q.userPhoto} />
                      <p className="min-w-0 truncate text-xs text-[#6B5D58]">
                        <span className="font-semibold text-maroon-900/80">{q.userName}</span>
                        <span className="mx-1">·</span>
                        {timeAgo(q.timestamp)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-maroon-900/60" aria-label={`${q.answerCount} answers`}>
                      <MessageCircle size={15} /> {q.answerCount}
                    </span>
                    <button
                      onClick={(e) => handleUpvote(q.id, e)}
                      aria-pressed={liked}
                      aria-label="Helpful"
                      className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition ${
                        liked ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'text-maroon-900/60 ring-1 ring-sandal-200 hover:bg-amber-50'
                      }`}
                    >
                      <ThumbsUp size={14} /> {q.upvotes?.length || 0}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default QuestionsPage;
