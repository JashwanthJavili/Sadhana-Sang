import SharedAvatar, { guessGender } from '../components/Avatar';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PageLoader } from '../components/LoadingScreen';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Question, Answer } from '../types/questions';
import {
  getQuestionById,
  getAnswersForQuestion,
  upvoteQuestion,
  upvoteAnswer,
  createAnswer,
  acceptAnswer,
  addReply,
  incrementViewCount,
} from '../services/questions';
import { ArrowLeft, ThumbsUp, MessageCircle, Eye, Send, CheckCircle2, Reply, Flag, X, Loader2, HelpCircle } from 'lucide-react';

const CATEGORY_LABELS: Record<Question['category'], string> = {
  spiritual: 'Spiritual guidance',
  sadhana: 'Daily practice',
  scripture: 'Scriptures',
  lifestyle: 'Devotional life',
  general: 'General',
};

const FLAG_REASONS = [
  'Spam or promotional content',
  'Offensive or inappropriate language',
  'Misinformation or incorrect facts',
  'Off-topic or not relevant',
  'Other',
];

/** Turns [label](url) and plain links in an answer into tappable blue links */
const LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+)/g;
const linkify = (text: string): React.ReactNode[] => {
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  LINK_RE.lastIndex = 0;
  while ((m = LINK_RE.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const url = m[2] || m[3];
    out.push(
      <a key={m.index} href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-800">
        {m[1] || url}
      </a>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
};

const formatTimeAgo = (timestamp: number) => {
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
  <SharedAvatar name={name} gender={guessGender(name)} className={size === 'md' ? 'h-10 w-10' : size === 'xs' ? 'h-6 w-6' : 'h-8 w-8'} />
);

const fieldCls =
  'block w-full rounded-xl border border-sandal-300 bg-white px-3.5 py-3 text-base text-maroon-900 placeholder:text-[#7A6A64] focus:border-marigold-400 focus:outline-none focus:ring-4 focus:ring-marigold-400/20 sm:text-sm';

type FlagTarget = { contentType: 'question' | 'answer'; contentId: string; content: any };

const QuestionDetailPage: React.FC = () => {
  const { questionId } = useParams<{ questionId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showError, showSuccess, showWarning } = useToast();
  const [question, setQuestion] = useState<Question | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [newAnswer, setNewAnswer] = useState('');
  const [composing, setComposing] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [flagTarget, setFlagTarget] = useState<FlagTarget | null>(null);
  const [flagging, setFlagging] = useState(false);

  useEffect(() => {
    if (!questionId) return;

    const loadQuestion = async () => {
      const q = await getQuestionById(questionId);
      setQuestion(q);
      setLoading(false);

      if (q) {
        await incrementViewCount(questionId);
      }
    };

    const unsubscribe = getAnswersForQuestion(questionId, setAnswers);

    loadQuestion();

    return () => unsubscribe();
  }, [questionId]);

  const handleUpvoteQuestion = async () => {
    if (!user || !questionId) return;
    await upvoteQuestion(questionId, user.uid);
    const updated = await getQuestionById(questionId);
    setQuestion(updated);
  };

  const handleUpvoteAnswer = async (answerId: string) => {
    if (!user || !questionId) return;
    await upvoteAnswer(questionId, answerId, user.uid);
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !questionId || !newAnswer.trim()) return;

    setSubmitting(true);
    try {
      await createAnswer(questionId, user.uid, user.displayName || 'Anonymous', newAnswer.trim(), user.photoURL || undefined);
      setNewAnswer('');
      setComposing(false);
    } catch (error) {
      console.error('Error submitting answer:', error);
      showError('Could not post your answer', 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptAnswer = async (answerId: string) => {
    if (!user || !questionId || !question) return;
    try {
      await acceptAnswer(questionId, answerId, question.userId, user.uid);
    } catch (error: any) {
      showError(error.message || 'Could not mark the answer');
    }
  };

  const handleSubmitReply = async (answerId: string) => {
    if (!user || !questionId || !replyText.trim()) return;

    try {
      await addReply(questionId, answerId, user.uid, user.displayName || 'Anonymous', replyText.trim(), user.photoURL || undefined);
      setReplyText('');
      setReplyTo(null);
    } catch (error) {
      console.error('Error submitting reply:', error);
      showError('Could not send your reply', 'Please try again.');
    }
  };

  const handleFlagContent = (contentType: 'question' | 'answer', contentId: string, content: any) => {
    if (!user) {
      showWarning('Please sign in to report content');
      return;
    }
    setFlagTarget({ contentType, contentId, content });
  };

  const submitFlag = async (reason: string) => {
    if (!user || !flagTarget) return;
    setFlagging(true);
    try {
      const { ref, push, set } = await import('firebase/database');
      const { db } = await import('../services/firebase');

      const flagRef = push(ref(db, 'flaggedContent'));
      await set(flagRef, {
        contentId: flagTarget.contentId,
        contentType: flagTarget.contentType,
        content: flagTarget.content,
        flaggedBy: user.uid,
        flaggedAt: Date.now(),
        reason,
        status: 'pending',
      });

      setFlagTarget(null);
      showSuccess('Thank you for reporting', 'Our team will review this shortly.');
    } catch (error) {
      console.error('Error flagging content:', error);
      showError('Could not send your report', 'Please try again.');
    } finally {
      setFlagging(false);
    }
  };

  if (loading) return <PageLoader label="Loading question…" />;

  if (!question) {
    return (
      <div className="mx-auto max-w-md rounded-3xl bg-white p-8 text-center shadow-soft ring-1 ring-sandal-200 animate-rise-in">
        <HelpCircle size={36} className="mx-auto text-maroon-900/25" />
        <p className="mt-3 text-sm font-semibold text-maroon-900">This question could not be found</p>
        <p className="mt-1 text-sm text-[#6B5D58]">It may have been removed.</p>
        <button onClick={() => navigate('/questions')} className="btn-primary mt-5 h-11">
          <ArrowLeft size={16} /> Back to questions
        </button>
      </div>
    );
  }

  const questionLiked = !!user && !!question.upvotes?.includes(user.uid);
  const isOwner = !!user && question.userId === user.uid;

  return (
    <div className="mx-auto max-w-3xl space-y-4 animate-rise-in sm:space-y-5">
      <button
        onClick={() => navigate('/questions')}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-maroon-900/60 transition hover:bg-amber-50 hover:text-maroon-900"
      >
        <ArrowLeft size={17} /> All questions
      </button>

      {/* Question */}
      <article className="overflow-hidden rounded-3xl bg-white p-5 shadow-soft ring-1 ring-sandal-200 sm:p-7">
        <h1 className="break-words text-xl font-semibold leading-snug text-maroon-900 sm:text-2xl">{question.title}</h1>

        {question.content && question.content.trim() !== question.title.trim() && (
          <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-maroon-900/80">{question.content}</p>
        )}

        <div className="mt-4 flex items-center gap-2.5">
          <Avatar name={question.userName} photo={question.userPhoto} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-maroon-900/85">{question.userName}</p>
            <p className="text-xs text-[#6B5D58]">
              Asked {formatTimeAgo(question.timestamp)} · {question.viewCount} {question.viewCount === 1 ? 'view' : 'views'}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-sandal-100 pt-4">
          <button
            onClick={handleUpvoteQuestion}
            aria-pressed={questionLiked}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition ${
              questionLiked ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'text-maroon-900/65 ring-1 ring-sandal-200 hover:bg-amber-50'
            }`}
          >
            <ThumbsUp size={16} /> Helpful · {question.upvotes?.length || 0}
          </button>
          {user && !isOwner && (
            <button
              onClick={() => handleFlagContent('question', question.id, question)}
              className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#6B5D58] transition hover:bg-rose-50 hover:text-rose-600"
            >
              <Flag size={14} /> Report
            </button>
          )}
        </div>
      </article>

      {/* Answers */}
      <section>
        <h2 className="mb-3 px-1 text-base font-semibold text-maroon-900">
          {answers.length} {answers.length === 1 ? 'answer' : 'answers'}
        </h2>

        {answers.length === 0 ? (
          <div className="rounded-3xl bg-white p-8 text-center shadow-soft ring-1 ring-sandal-200">
            <MessageCircle size={30} className="mx-auto text-maroon-900/25" />
            <p className="mt-3 text-sm font-semibold text-maroon-900">No answers yet</p>
            <p className="mt-1 text-sm text-[#6B5D58]">If you know something that may help, share it below.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {answers.map((answer) => {
              const liked = !!user && !!answer.upvotes?.includes(user.uid);
              return (
                <li
                  key={answer.id}
                  className={`rounded-2xl bg-white p-4 shadow-soft transition sm:p-5 ${answer.isAccepted ? 'bg-brand-50/40 ring-2 ring-brand-300' : 'ring-1 ring-sandal-200'}`}
                >
                  {answer.isAccepted && (
                    <span className="mb-3 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                      <CheckCircle2 size={14} /> Chosen as best answer
                    </span>
                  )}

                  <div className="flex items-center gap-2.5">
                    <Avatar name={answer.userName} photo={answer.userPhoto} />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-sm font-semibold text-maroon-900/85">{answer.userName}</p>
                      <p className="text-xs text-[#6B5D58]">{formatTimeAgo(answer.timestamp)}</p>
                    </div>
                  </div>

                  <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-maroon-900/80">{linkify(answer.content)}</p>

                  {/* Actions */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleUpvoteAnswer(answer.id)}
                      aria-pressed={liked}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                        liked ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'text-maroon-900/65 ring-1 ring-sandal-200 hover:bg-amber-50'
                      }`}
                    >
                      <ThumbsUp size={14} /> {answer.upvotes?.length || 0}
                    </button>
                    <button
                      onClick={() => setReplyTo(replyTo === answer.id ? null : answer.id)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                        replyTo === answer.id ? 'bg-amber-50 text-maroon-900' : 'text-maroon-900/65 hover:bg-amber-50'
                      }`}
                    >
                      <Reply size={14} /> Reply
                    </button>
                    {isOwner && !answer.isAccepted && (
                      <button
                        onClick={() => handleAcceptAnswer(answer.id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-50"
                      >
                        <CheckCircle2 size={14} /> Mark as best
                      </button>
                    )}
                    {user && user.uid !== answer.userId && (
                      <button
                        onClick={() => handleFlagContent('answer', answer.id, { ...answer, questionId })}
                        className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#6B5D58] transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Report this answer"
                        title="Report this answer"
                      >
                        <Flag size={14} />
                      </button>
                    )}
                  </div>

                  {/* Replies */}
                  {answer.replies && answer.replies.length > 0 && (
                    <ul className="mt-4 space-y-2 border-l-2 border-amber-200 pl-3 sm:ml-4 sm:pl-4">
                      {answer.replies.map((reply) => (
                        <li key={reply.id} className="min-w-0 rounded-xl bg-sandal-50 p-3 ring-1 ring-sandal-100">
                          <div className="flex items-center gap-2">
                            <Avatar name={reply.userName} photo={reply.userPhoto} size="xs" />
                            <span className="min-w-0 truncate text-xs font-semibold text-maroon-900/80">{reply.userName}</span>
                            <span className="shrink-0 text-[11px] text-[#6B5D58]">{formatTimeAgo(reply.timestamp)}</span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-maroon-900/75">{reply.content}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Reply input */}
                  {replyTo === answer.id && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSubmitReply(answer.id);
                      }}
                      className="mt-3 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a reply"
                        autoFocus
                        className={`${fieldCls} h-11 min-w-0 flex-1 py-0`}
                      />
                      <button type="submit" disabled={!replyText.trim()} className="btn-primary h-11 shrink-0 px-3.5" aria-label="Send reply">
                        <Send size={16} />
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Composer */}
      <section className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-sandal-200 sm:p-5">
        {!composing ? (
          <button
            type="button"
            onClick={() => setComposing(true)}
            className="flex w-full items-center gap-3 rounded-2xl bg-sandal-50 px-4 py-3 text-left ring-1 ring-sandal-200 transition hover:bg-amber-50 hover:ring-marigold-400/60"
            style={{ minHeight: 0 }}
          >
            <Avatar name={user?.displayName || 'You'} photo={user?.photoURL || undefined} />
            <span className="text-[15px] text-maroon-900/55">Would you like to answer? Share your view…</span>
          </button>
        ) : (
          <form onSubmit={handleSubmitAnswer}>
            <div className="mb-3 flex items-center gap-2.5">
              <Avatar name={user?.displayName || 'You'} photo={user?.photoURL || undefined} />
              <p className="text-sm font-semibold text-maroon-900/85">{user?.displayName || 'Your answer'}</p>
            </div>
            <textarea
              value={newAnswer}
              onChange={(e) => setNewAnswer(e.target.value)}
              placeholder="Share your view, kindly and simply"
              rows={5}
              autoFocus
              className={`${fieldCls} resize-none leading-relaxed`}
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setComposing(false);
                  setNewAnswer('');
                }}
                className="btn-secondary h-11"
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting || !newAnswer.trim()} className="btn-primary h-11">
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                {submitting ? 'Posting…' : 'Post answer'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Report sheet */}
      {flagTarget &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Report">
            <div className="absolute inset-0 animate-fadeIn bg-maroon-900/40 backdrop-blur-[2px]" onClick={flagging ? undefined : () => setFlagTarget(null)} />
            <div
              style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
              className="relative max-h-[90dvh] w-full animate-rise-in overflow-y-auto rounded-t-[28px] bg-white px-5 pt-5 shadow-lift sm:max-w-md sm:rounded-[28px] sm:px-6"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-sandal-300 sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-maroon-900">Report this {flagTarget.contentType}</h3>
                  <p className="mt-0.5 text-sm text-[#6B5D58]">What is wrong with it?</p>
                </div>
                <button onClick={() => setFlagTarget(null)} disabled={flagging} className="icon-btn -mr-2 shrink-0" aria-label="Close">
                  <X size={18} />
                </button>
              </div>
              <div className="mt-4 space-y-2">
                {FLAG_REASONS.map((r) => (
                  <button
                    key={r}
                    onClick={() => submitFlag(r)}
                    disabled={flagging}
                    className="flex w-full items-center rounded-xl bg-white px-4 py-3 text-left text-sm font-medium text-maroon-900/80 ring-1 ring-sandal-200 transition hover:bg-amber-50 hover:ring-marigold-400/60 disabled:opacity-50"
                  >
                    {r}
                  </button>
                ))}
              </div>
              {flagging && (
                <p className="mt-3 flex items-center justify-center gap-2 text-sm text-[#6B5D58]">
                  <Loader2 size={15} className="animate-spin" /> Sending…
                </p>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default QuestionDetailPage;
