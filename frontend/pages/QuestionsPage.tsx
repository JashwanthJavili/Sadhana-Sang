import React, { useEffect, useState } from 'react';
import EmptyNote from '../components/EmptyNote';
import { PageLoader } from '../components/LoadingScreen';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Question } from '../types/questions';
import { getAllQuestions, upvoteQuestion } from '../services/questions';
import { isAdmin } from '../services/admin';
import { database } from '../services/firebase';
import { ref, update } from 'firebase/database';
import { FORUM_SEED } from '../utils/forumSeed';
import { Plus, ThumbsUp, MessageCircle, HelpCircle, Search, ChevronDown, Check } from 'lucide-react';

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


type SortKey = 'recent' | 'popular' | 'unanswered';

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: 'recent', label: 'Newest' },
  { value: 'popular', label: 'Popular' },
  { value: 'unanswered', label: 'Unanswered' },
];

const QuestionsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [filteredQuestions, setFilteredQuestions] = useState<Question[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sortOpen) return;
    const close = (e: MouseEvent | TouchEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) return e.key === 'Escape' ? setSortOpen(false) : undefined;
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) setSortOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', close);
    };
  }, [sortOpen]);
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
      {admin && !questions.some((q) => q.id.startsWith('seed-')) && (
        <button onClick={importSamples} disabled={importing} className="btn-secondary btn-sm">
          {importing ? 'Adding…' : 'Add starter questions'}
        </button>
      )}

      {/* One compact row: ask, sort, search (the page title is already in the top bar) */}
      {searchOpen ? (
        <div className="flex items-center gap-2">
          <label className="flex h-11 min-w-0 flex-1 animate-fadeIn items-center gap-2.5 rounded-full bg-white px-4 shadow-soft ring-1 ring-sandal-200 focus-within:ring-2 focus-within:ring-marigold-400">
            <Search size={16} className="shrink-0 text-[#6B5D58]" />
            <input
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search questions"
              aria-label="Search questions"
              className="h-full w-full min-w-0 bg-transparent text-[15px] text-maroon-900 outline-none placeholder:text-[#7A6A64]"
            />
          </label>
          <button
            onClick={() => {
              setSearchTerm('');
              setSearchOpen(false);
            }}
            className="h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-brand-700 hover:bg-sandal-100"
            style={{ minHeight: 0 }}
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button onClick={() => navigate('/questions/ask')} className="btn-primary h-11 shrink-0 rounded-full px-4" style={{ minHeight: 0 }}>
            <Plus size={16} /> Ask
          </button>
          <div ref={sortRef} className="relative ml-auto shrink-0">
            <button
              onClick={() => setSortOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              className="flex h-11 items-center gap-1.5 rounded-full bg-white pl-4 pr-3 text-sm font-semibold text-maroon-900 shadow-soft ring-1 ring-sandal-200 transition hover:bg-sandal-50 focus-visible:ring-2 focus-visible:ring-marigold-400"
              style={{ minHeight: 0 }}
            >
              <span className="min-w-0 truncate">
                {SORTS.find((o) => o.value === sortBy)?.label}
              </span>
              <ChevronDown size={17} className={`shrink-0 text-[#6B5D58] transition-transform duration-200 ${sortOpen ? 'rotate-180' : ''}`} />
            </button>
            {sortOpen && (
              <ul role="listbox" aria-label="Sort questions" className="absolute right-0 top-[calc(100%+6px)] z-30 w-48 animate-fadeIn overflow-hidden rounded-2xl bg-white p-1.5 shadow-card ring-1 ring-sandal-200">
                {SORTS.map((o) => (
                  <li key={o.value} role="option" aria-selected={sortBy === o.value}>
                    <button
                      onClick={() => {
                        setSortBy(o.value);
                        setSortOpen(false);
                      }}
                      className={`flex h-11 w-full items-center justify-between rounded-xl px-3 text-sm transition ${sortBy === o.value ? 'bg-brand-50 font-semibold text-brand-800' : 'font-medium text-maroon-900 hover:bg-sandal-50'}`}
                      style={{ minHeight: 0 }}
                    >
                      {o.label}
                      {sortBy === o.value && <Check size={16} className="text-brand-600" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            onClick={() => setSearchOpen(true)}
            aria-label="Search questions"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-maroon-800 shadow-soft ring-1 ring-sandal-200 transition hover:bg-sandal-50 active:scale-95"
            style={{ minHeight: 0 }}
          >
            <Search size={18} />
          </button>
        </div>
      )}

      {/* List */}
      {filteredQuestions.length === 0 ? (
        <EmptyNote
          icon={HelpCircle}
          title={filtering ? 'No matching questions' : 'No questions yet'}
          hint={filtering ? 'Try a different word or topic.' : 'Be the first to ask the community something.'}
        />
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
