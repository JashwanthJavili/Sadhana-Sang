import React, { useEffect, useMemo, useRef, useState } from 'react';
import EmptyNote from '../components/EmptyNote';
import { ref, get, set, push, remove, update } from 'firebase/database';
import {
  BookHeart, Plus, Heart, MessageCircle, Trash2, Copy, Check, ChevronDown, ChevronUp, ChevronRight, ArrowLeft, Send, Pencil, Wrench, UserRound, Search, X,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../services/firebase';
import { contentPath } from '../services/guest';
import { isAdmin } from '../services/admin';
import SlokaRequestForm from '../components/SlokaRequestForm';
import MantraForm, { MantraFormValues } from '../components/MantraForm';
import MantraTranslateForm from '../components/MantraTranslateForm';
import LangPicker, { LangOption } from '../components/LangPicker';
import LanguageRequestForm from '../components/LanguageRequestForm';
import MantraText from '../components/MantraText';
import { getUserSlokaRequests, SlokaRequest } from '../services/requests';
import { useConfirm } from '../components/ConfirmDialog';
import { useToast } from '../contexts/ToastContext';
import { PageLoader } from '../components/LoadingScreen';
import i18n from '../i18n';
import { knownTranslation } from '../utils/mantraText';

type Lang = string;

/** Each language is written in its own script */
const BUILTIN_LANGS: LangOption[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'te', label: 'తెలుగు' },
];

interface Comment {
  id: string;
  text: string;
  userName: string;
  userId: string;
  timestamp: number;
}

interface Sloka {
  id: string;
  title: string;
  mantra: string;
  meaning?: string;
  /** undefined = Auto, 0 = as typed, n = n lines. Set by an admin. */
  lines?: number;
  /** undefined = fit to screen, n = font size in px. Set by an admin. */
  fontSize?: number;
  addedBy: string;
  addedByName: string;
  timestamp: number;
  likes: number;
  likedBy: string[];
  comments?: Record<string, Comment>;
  order?: number;
  /** Saved Hindi / Telugu versions, written by devotees */
  translations?: Record<string, { mantra?: string; meaning?: string; by?: string }>;
}

const t = i18n.getFixedT('en'); // the page is in English; only the mantras change language

const TILE_TINTS = ['bg-saffron-50 text-saffron-600'];

const fieldCls =
  'block h-11 w-full rounded-xl border border-sandal-300 bg-white px-3.5 text-sm text-maroon-900 placeholder:text-[#7A6A64] focus:border-saffron-500 focus:outline-none focus:ring-1 focus:ring-saffron-500/60';

const act = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold ring-1 transition';
const pill = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold transition';

/* ------------------------------------------------------------------ */

const SlokasLibrary: React.FC = () => {
  const { user } = useAuth();
  const { ask, dialog } = useConfirm();
  const { showInfo } = useToast();
  const signedIn = !!user && user.uid !== 'guest';
  const [slokas, setSlokas] = useState<Sloka[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const { slokaId } = useParams<{ slokaId?: string }>();
  const navigate = useNavigate();
  const [commentsOpen, setCommentsOpen] = useState<string | null>(null);
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [langs, setLangs] = useState<Record<string, Lang>>({}); // per mantra, English by default
  const [copied, setCopied] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Sloka | null>(null);
  const [showRequest, setShowRequest] = useState(false);
  const [translateFor, setTranslateFor] = useState<{ sloka: Sloka; lang: string; langName: string } | null>(null);
  const [customLangs, setCustomLangs] = useState<LangOption[]>([]);
  const [requestLang, setRequestLang] = useState(false);
  const langOptions = useMemo(() => [...BUILTIN_LANGS, ...customLangs], [customLangs]);
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  // admin-only switch that reveals edit / reorder / delete
  const [devMode, setDevMode] = useState(() => {
    try { return localStorage.getItem('mantraDev') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('mantraDev', devMode ? '1' : '0'); } catch { /* ignore */ }
  }, [devMode]);
  const [requests, setRequests] = useState<SlokaRequest[]>([]);

  // Languages an admin has approved
  useEffect(() => {
    get(ref(db, contentPath('slokaLanguages')))
      .then((snap) => {
        const out: LangOption[] = [];
        snap.forEach((c) => {
          const name = c.val()?.name;
          if (name && !BUILTIN_LANGS.some((b) => b.code === c.key)) out.push({ code: c.key!, label: String(name) });
        });
        setCustomLangs(out);
      })
      .catch(() => undefined);
  }, []);

  const load = async () => {
    try {
      const snap = await get(ref(db, contentPath('slokas')));
      const list: Sloka[] = [];
      if (snap.exists()) {
        snap.forEach((c) => {
          const v = c.val();
          // older records used different field names
          list.push({
            ...v,
            id: c.key!,
            title: v.title || '',
            mantra: v.mantra ?? v.sanskrit ?? '',
            meaning: v.meaning ?? v.translation ?? '',
            lines: typeof v.lines === 'number' ? v.lines : undefined,
            fontSize: typeof v.fontSize === 'number' ? v.fontSize : undefined,
            timestamp: v.timestamp ?? v.createdAt ?? 0,
            addedByName: v.addedByName ?? v.contributedBy ?? '',
            likes: v.likes || 0,
            likedBy: v.likedBy || [],
          });
        });
      }
      setSlokas(list.sort((a, b) => (a.order !== undefined && b.order !== undefined ? a.order - b.order : b.timestamp - a.timestamp)));
    } catch (e) {
      console.error('Error loading mantras:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    isAdmin().then(setUserIsAdmin);
  }, []);

  // open each mantra at the top of the page
  useEffect(() => {
    window.scrollTo({ top: 0 });
    setCommentsOpen(null);
  }, [slokaId]);

  useEffect(() => {
    if (signedIn) return getUserSlokaRequests(user!.uid, setRequests);
  }, [user, signedIn]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return slokas.filter(
      (s) =>
        (!q || s.title.toLowerCase().includes(q) || s.mantra.toLowerCase().includes(q) || s.meaning?.toLowerCase().includes(q))
    );
  }, [slokas, search]);

  /** Status shown for a request. An approved one only says "Added" while it is still in the library. */
  const requestStatus = (r: SlokaRequest): { label: string; cls: string } => {
    if (r.status === 'pending') return { label: 'Waiting', cls: 'bg-amber-100 text-amber-800' };
    if (r.status === 'rejected') return { label: 'Not added', cls: 'bg-rose-100 text-rose-700' };
    const version = /^translation:([a-z0-9_-]+):(.+)$/.exec(r.reference || '');
    const isLanguage = /^language:/.test(r.reference || '');
    const live = isLanguage
      ? true
      : version
        ? !!slokas.find((x) => x.id === version[2])?.translations?.[version[1]]?.mantra
        : r.publishedId
          ? slokas.some((x) => x.id === r.publishedId)
          : slokas.some((x) => x.title === r.title && x.addedBy === r.requesterId);
    return live ? { label: 'Added', cls: 'bg-saffron-100 text-saffron-800' } : { label: 'Removed', cls: 'bg-stone-100 text-stone-600' };
  };

  const textIn = (s: Sloka, lang: Lang) =>
    s.translations?.[lang]?.mantra?.trim() || (lang === 'hi' || lang === 'te' ? knownTranslation(s.mantra, lang) : null) || '';

  /** What to show for a mantra in the language chosen for it */
  const view = (s: Sloka) => {
    const lang = langs[s.id] || 'en';
    if (lang === 'en') return { lang, mantra: s.mantra, meaning: s.meaning || '', missing: false, by: s.addedByName };
    const saved = s.translations?.[lang];
    const given = textIn(s, lang);
    return { lang, mantra: given, meaning: saved?.meaning?.trim() || s.meaning || '', missing: !given, by: saved?.by || '' };
  };

  /* ----------------------------- actions ----------------------------- */

  const like = async (s: Sloka) => {
    if (!signedIn) return showInfo(t('mantras.signInLike'));
    const liked = s.likedBy?.includes(user!.uid);
    const likedBy = liked ? s.likedBy.filter((id) => id !== user!.uid) : [...(s.likedBy || []), user!.uid];
    setSlokas((list) => list.map((x) => (x.id === s.id ? { ...x, likedBy, likes: likedBy.length } : x)));
    try {
      await update(ref(db), { [`slokas/${s.id}/likedBy`]: likedBy, [`slokas/${s.id}/likes`]: likedBy.length });
    } catch (e) {
      console.error(e);
      load();
    }
  };

  const addComment = async (id: string) => {
    if (!signedIn) return showInfo(t('mantras.signInComment'));
    const text = commentText[id]?.trim();
    if (!text) return;
    const r = push(ref(db, `slokas/${id}/comments`));
    const comment: Comment = { id: r.key!, text, userName: user!.displayName || 'Member', userId: user!.uid, timestamp: Date.now() };
    try {
      await set(r, comment);
      setCommentText((c) => ({ ...c, [id]: '' }));
      setSlokas((list) => list.map((x) => (x.id === id ? { ...x, comments: { ...(x.comments || {}), [comment.id]: comment } } : x)));
    } catch (e) {
      console.error(e);
    }
  };

  const copy = async (s: Sloka) => {
    const v = view(s);
    if (v.missing) return;
    const text = `${s.title}\n\n${v.mantra}${v.meaning ? `\n\n${v.meaning}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(s.id);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  const removeSloka = async (s: Sloka) => {
    if (!(await ask({ title: t('mantras.deleteConfirm', { title: s.title }), confirmLabel: 'Delete', danger: true }))) return;
    await remove(ref(db, `slokas/${s.id}`));
    if (slokaId) navigate('/slokas', { replace: true });
    load();
  };

  const move = async (index: number, dir: -1 | 1) => {
    const list = [...slokas];
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    setSlokas(list);
    const updates: Record<string, number> = {};
    list.forEach((s, i) => (updates[`slokas/${s.id}/order`] = i));
    await update(ref(db), updates).catch(() => load());
  };

  const translationsFrom = (v: MantraFormValues, old?: Sloka) => {
    const me = user!.displayName || 'Admin';
    const one = (lang: 'hi' | 'te', mantra: string, meaning: string) => {
      if (!mantra.trim()) return null;
      const prev = old?.translations?.[lang];
      const by = prev?.mantra?.trim() === mantra.trim() && prev?.by ? prev.by : me;
      return { mantra: mantra.trim(), meaning: meaning.trim(), by };
    };
    return { hi: one('hi', v.hiMantra, v.hiMeaning), te: one('te', v.teMantra, v.teMeaning) };
  };

  /** Admin: publish a mantra straight away */
  const addSloka = async (v: MantraFormValues) => {
    if (!signedIn) throw new Error('not signed in');
    const r = push(ref(db, 'slokas'));
    const tr = translationsFrom(v);
    const translations = Object.fromEntries(Object.entries(tr).filter(([, x]) => x));
    await set(r, {
      id: r.key,
      title: v.title.trim(),
      mantra: v.mantra.trim(),
      meaning: v.meaning.trim(),
      ...(v.lines !== undefined ? { lines: v.lines } : {}),
      ...(v.fontSize !== undefined ? { fontSize: v.fontSize } : {}),
      ...(Object.keys(translations).length ? { translations } : {}),
      addedBy: user!.uid,
      addedByName: user!.displayName || 'Member',
      timestamp: Date.now(),
      likes: 0,
      likedBy: [],
    });
    setShowAdd(false);
    load();
  };

  /** Admin: save changes to an existing mantra */
  const saveEdit = async (v: MantraFormValues) => {
    if (!editing) return;
    const tr = translationsFrom(v, editing);
    await update(ref(db, `slokas/${editing.id}`), {
      title: v.title.trim(),
      mantra: v.mantra.trim(),
      meaning: v.meaning.trim(),
      lines: v.lines ?? null,
      fontSize: v.fontSize ?? null,
      'translations/hi': tr.hi,
      'translations/te': tr.te,
      // old field names, so the record has one source of truth
      sanskrit: null,
      translation: null,
    });
    setEditing(null);
    load();
  };

  if (loading) return <PageLoader label={t('mantras.loading')} />;

  const filtering = !!search;
  const current = slokaId ? slokas.find((x) => x.id === slokaId) : undefined;

  const editSheet = editing && (
    <MantraForm
      mode="edit"
      initial={{
        title: editing.title,
        mantra: editing.mantra,
        meaning: editing.meaning || '',
        lines: editing.lines,
        fontSize: editing.fontSize,
        hiMantra: editing.translations?.hi?.mantra || '',
        hiMeaning: editing.translations?.hi?.meaning || '',
        teMantra: editing.translations?.te?.mantra || '',
        teMeaning: editing.translations?.te?.meaning || '',
      }}
      onClose={() => setEditing(null)}
      onSubmit={saveEdit}
    />
  );

  /* --------------------------- detail page --------------------------- */
  const devToggle = userIsAdmin && (
    <button
      onClick={() => setDevMode((d) => !d)}
      aria-pressed={devMode}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold ring-1 transition ${devMode ? 'bg-sandal-200 text-brand-800 ring-brand-300' : 'bg-white text-[#6B5D58] ring-sandal-200 hover:bg-sandal-100'}`}
      style={{ minHeight: 0 }}
    >
      <Wrench size={13} /> Developer
    </button>
  );

  const renderDetail = (s: Sloka) => {
    const v = view(s);
    const liked = !!user && s.likedBy?.includes(user.uid);
    const comments = Object.values(s.comments || {}).sort((a, b) => a.timestamp - b.timestamp);
    const idx = slokas.findIndex((x) => x.id === s.id);
    const langName = langOptions.find((l) => l.code === v.lang)?.label || v.lang;
    const chip = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ring-1 transition';
    const tool = `${chip} w-9 !px-0 bg-white text-maroon-800/70 ring-sandal-200 hover:bg-sandal-100 disabled:opacity-30`;
    return (
      <article key={s.id} className="space-y-3.5 motion-safe:animate-fadeIn">
        {/* Back, developer switch, language */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => navigate('/slokas')}
            className="inline-flex h-9 items-center gap-1 rounded-xl pr-2 text-sm font-semibold text-maroon-900/70 transition hover:text-maroon-900"
            style={{ minHeight: 0 }}
          >
            <ArrowLeft size={18} /> Back
          </button>
          <div className="flex items-center gap-2">
            {devToggle}
            <LangPicker
              value={v.lang}
              options={langOptions}
              onChange={(l) => setLangs((x) => ({ ...x, [s.id]: l }))}
              onRequest={() => (signedIn ? setRequestLang(true) : showInfo('Please sign in to request a language.'))}
            />
          </div>
        </div>

        {/* Title */}
        <h1 className="break-words px-1 text-center text-lg font-semibold leading-snug text-maroon-900 sm:text-xl">{s.title}</h1>

        {/* The mantra */}
        {v.missing ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center ring-1 ring-sandal-200">
            <p className="break-words text-sm leading-relaxed text-maroon-900/65">
              The {langName} version is not here yet. If you know it, please add it. It will help other people too.
            </p>
            <button
              onClick={() => (signedIn ? setTranslateFor({ sloka: s, lang: v.lang, langName }) : showInfo('Please sign in to add a version.'))}
              className="btn-primary btn-sm"
            >
              <Plus size={15} /> Add {langName}
            </button>
          </div>
        ) : (
          <div key={v.lang} className="font-normal text-maroon-900 motion-safe:animate-fadeIn">
            <MantraText
              text={v.mantra}
              lines={v.lang === 'en' ? s.lines : 0}
              maxSize={30}
              fontSize={s.fontSize}
              boxPad={42}
              boxClassName="rounded-2xl border border-brand-200 bg-white px-5 py-4 shadow-soft"
            />
          </div>
        )}

        {/* Purport */}
        {!v.missing && v.meaning && (
          <section className="px-1 pt-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6B5D58]">Purport</h2>
            <p className="mt-1.5 whitespace-pre-line break-words text-[15px] leading-[1.75] text-maroon-900/80 text-justify hyphens-auto">{v.meaning}</p>
          </section>
        )}

        {/* Developer tools (admins, only when switched on) */}
        {userIsAdmin && devMode && (
          <div className="flex items-center justify-end gap-2 rounded-2xl border border-dashed border-sandal-300 bg-sandal-50/60 p-2 motion-safe:animate-fadeIn">
            <span className="mr-auto pl-2 text-[11px] font-semibold uppercase tracking-wide text-[#6B5D58]">Developer</span>
            <button onClick={() => setEditing(s)} className={tool} aria-label="Edit" title="Edit" style={{ minHeight: 0 }}><Pencil size={15} /></button>
            <button onClick={() => move(idx, -1)} disabled={idx <= 0} className={tool} aria-label="Move up" title="Move up" style={{ minHeight: 0 }}><ChevronUp size={16} /></button>
            <button onClick={() => move(idx, 1)} disabled={idx >= slokas.length - 1} className={tool} aria-label="Move down" title="Move down" style={{ minHeight: 0 }}><ChevronDown size={16} /></button>
            <button onClick={() => removeSloka(s)} className={`${chip} w-9 !px-0 bg-white text-rose-600 ring-rose-200 hover:bg-rose-50`} aria-label="Delete" title="Delete" style={{ minHeight: 0 }}><Trash2 size={15} /></button>
          </div>
        )}

        {/* Footer: added by (left) · like, comments, copy (right) */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-[#6B5D58]">
            {!v.missing && v.by && (
              <>
                <UserRound size={13} className="shrink-0 text-brand-500/70" />
                <span className="min-w-0 truncate">
                  {v.lang === 'en' ? 'Added by' : `${langName} by`} <span className="font-semibold text-maroon-900/65">{v.by}</span>
                </span>
              </>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <button onClick={() => like(s)} className={`${chip} ${liked ? 'bg-rose-50 text-rose-600 ring-rose-200' : 'bg-white text-maroon-800/70 ring-sandal-200 hover:bg-sandal-100'}`} aria-label={liked ? 'Unlike' : 'Like'} style={{ minHeight: 0 }}>
              <Heart size={15} fill={liked ? 'currentColor' : 'none'} /> {s.likes || 0}
            </button>
            <button onClick={() => setCommentsOpen(commentsOpen === s.id ? null : s.id)} className={`${chip} ${commentsOpen === s.id ? 'bg-sandal-100 text-brand-700 ring-brand-200' : 'bg-white text-maroon-800/70 ring-sandal-200 hover:bg-sandal-100'}`} aria-label="Comments" aria-expanded={commentsOpen === s.id} style={{ minHeight: 0 }}>
              <MessageCircle size={15} /> {comments.length}
            </button>
            {!v.missing && (
              <button onClick={() => copy(s)} className={`${chip} w-9 !px-0 bg-white text-maroon-800/70 ring-sandal-200 hover:bg-sandal-100`} aria-label="Copy" title="Copy" style={{ minHeight: 0 }}>
                {copied === s.id ? <Check size={15} className="text-saffron-700" /> : <Copy size={15} />}
              </button>
            )}
          </div>
        </div>

        {/* Comments */}
        {commentsOpen === s.id && (
          <div className="space-y-2.5 rounded-2xl bg-white p-3 ring-1 ring-sandal-200/80 motion-safe:animate-fadeIn">
            {comments.length === 0 && <p className="py-1 text-center text-sm text-[#6B5D58]">No comments yet.</p>}
            {comments.map((c) => (
              <div key={c.id} className="flex items-start gap-2.5 rounded-xl bg-sandal-50/70 px-3 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sandal-200 text-xs font-bold uppercase text-brand-700" aria-hidden="true">
                  {(c.userName || 'D').trim().charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold text-maroon-900">{c.userName}</span>
                    <span className="shrink-0 text-[11px] text-[#6B5D58]">{new Date(c.timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed text-maroon-900/75">{c.text}</p>
                </div>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <input
                value={commentText[s.id] || ''}
                onChange={(e) => setCommentText((c) => ({ ...c, [s.id]: e.target.value }))}
                onKeyDown={(e) => e.key === 'Enter' && addComment(s.id)}
                placeholder="Write a comment"
                aria-label="Write a comment"
                className={`${fieldCls} h-11 min-w-0 flex-1`}
              />
              <button onClick={() => addComment(s.id)} className="btn h-11 shrink-0 px-3.5 bg-gold-400 text-maroon-900 shadow-sm hover:bg-gold-500" aria-label="Post comment">
                <Send size={16} />
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  if (slokaId) {
    return (
      <div className="mx-auto max-w-2xl pb-6">
        {current ? (
          renderDetail(current)
        ) : (
          <div className="rounded-3xl bg-white px-6 py-12 text-center shadow-soft ring-1 ring-sandal-200">
            <BookHeart size={30} className="mx-auto text-saffron-300" />
            <p className="mt-3 text-sm font-medium text-maroon-900">This mantra is no longer here</p>
            <button onClick={() => navigate('/slokas', { replace: true })} className="btn-secondary btn-sm mt-4">
              <ArrowLeft size={15} /> All mantras
            </button>
          </div>
        )}
        {editSheet}
        {requestLang && <LanguageRequestForm existing={langOptions.map((l) => l.label)} onClose={() => setRequestLang(false)} />}
        {translateFor && <MantraTranslateForm sloka={translateFor.sloka} lang={translateFor.lang} langName={translateFor.langName} onClose={() => setTranslateFor(null)} />}
        {dialog}
      </div>
    );
  }

  /* ----------------------------- list page ----------------------------- */
  return (
    <div className="mx-auto max-w-3xl animate-rise-in space-y-4 pb-4">
      {/* Search and actions share one row (the page title is already in the top bar) */}
      <div className="flex items-center gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-4 shadow-soft ring-1 ring-sandal-200 transition focus-within:ring-1 focus-within:ring-saffron-500">
          <Search size={16} className="shrink-0 text-[#6B5D58]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search mantras"
            aria-label="Search mantras"
            className="h-full w-full min-w-0 bg-transparent text-[15px] text-maroon-900 outline-none placeholder:text-[#7A6A64]"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className="-mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6B5D58] hover:bg-sandal-100" style={{ minHeight: 0 }}>
              <X size={15} />
            </button>
          )}
        </label>
        {signedIn && !userIsAdmin && (
          <button onClick={() => setShowRequest(true)} aria-label="Add a mantra" className="btn-secondary h-11 shrink-0 rounded-full px-3.5" style={{ minHeight: 0 }}>
            <Plus size={16} /> <span className="hidden sm:inline">Add a mantra</span>
          </button>
        )}
        {devToggle}
        {userIsAdmin && (
          <button onClick={() => setShowAdd(true)} aria-label="Add" className="btn h-11 shrink-0 rounded-full px-4 bg-gold-400 text-maroon-900 shadow-sm hover:bg-gold-500" style={{ minHeight: 0 }}>
            <Plus size={16} /> Add
          </button>
        )}
      </div>

      {/* List */}
      {shown.length === 0 ? (
        <EmptyNote
          icon={BookHeart}
          title={filtering ? 'No matching mantras' : 'No mantras yet'}
          hint={filtering ? 'Try a different word.' : 'Mantras will appear here once they are added.'}
        />
      ) : (
        <ul className="space-y-2.5">
          {shown.map((s, i) => (
            <li key={s.id} className="motion-safe:animate-fadeIn" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
              <button
                onClick={() => navigate(`/slokas/${s.id}`)}
                className="group flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3.5 text-left shadow-soft ring-1 ring-sandal-200 transition-all duration-200 hover:-translate-y-px hover:shadow-card hover:ring-saffron-200 active:scale-[0.99] active:bg-saffron-50"
                style={{ minHeight: 0 }}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TILE_TINTS[i % TILE_TINTS.length]}`} aria-hidden="true">
                  <BookHeart size={18} />
                </span>
                <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug text-maroon-900 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">{s.title}</span>
                <ChevronRight size={18} className="shrink-0 text-maroon-900/30 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-saffron-600" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* My suggestions */}
      {requests.length > 0 && (
        <section className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-sandal-200 sm:p-5">
          <h3 className="text-sm font-semibold text-maroon-900">Your requests</h3>
          <p className="mb-3 text-xs text-[#6B5D58]">Mantras and versions you sent for review.</p>
          <ul className="divide-y divide-sandal-200/70">
            {requests.map((r) => (
              <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words text-sm font-medium text-maroon-900">{r.title}</span>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${requestStatus(r).cls}`}>{requestStatus(r).label}</span>
                </div>
                {r.adminComment && <p className="mt-1 break-words text-xs text-maroon-900/65">Note: {r.adminComment}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showAdd && <MantraForm mode="admin" onClose={() => setShowAdd(false)} onSubmit={addSloka} />}
      {editSheet}
      {showRequest && <SlokaRequestForm onClose={() => setShowRequest(false)} />}
      {requestLang && <LanguageRequestForm existing={langOptions.map((l) => l.label)} onClose={() => setRequestLang(false)} />}
      {translateFor && <MantraTranslateForm sloka={translateFor.sloka} lang={translateFor.lang} langName={translateFor.langName} onClose={() => setTranslateFor(null)} />}
      {dialog}
    </div>
  );
};

export default SlokasLibrary;
