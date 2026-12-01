import React, { useState, useEffect } from 'react';
import { PageLoader } from '../components/LoadingScreen';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../services/firebase';
import { contentPath } from '../services/guest';
import { ref, get } from 'firebase/database';
import { ArrowLeft, CalendarHeart, Languages, Check, Sparkles } from 'lucide-react';
import { translateText, SUPPORTED_LANGUAGES } from '../services/translator';
import SelectField from '../components/SelectField';
import { parseDateKey, daysUntil } from '../utils/date';
import { useToast } from '../contexts/ToastContext';

interface Festival {
  id: string;
  name: string;
  date: string;
  shortDescription: string;
  fullDescription?: string;
  significance?: string;
  offerings?: string[];
  observances?: string[];
  addedBy: string;
  addedByName: string;
  timestamp: number;
}

type Translated = { name?: string; shortDescription?: string; fullDescription?: string; significance?: string };

const whenText = (date: string) => {
  const d = daysUntil(date);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d > 1 && d < 31) return `In ${d} days`;
  return '';
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-3xl bg-white p-5 shadow-soft ring-1 ring-sandal-200 sm:p-7">
    <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-brand-700">{title}</h2>
    {children}
  </section>
);

const FestivalDetailPage: React.FC = () => {
  const { festivalId } = useParams<{ festivalId: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const [festival, setFestival] = useState<Festival | null>(null);
  const [loading, setLoading] = useState(true);
  const [translating, setTranslating] = useState(false);
  const [selectedLang, setSelectedLang] = useState('');
  const [showTranslate, setShowTranslate] = useState(false);
  const [translated, setTranslated] = useState<Translated>({});
  const isTranslated = Object.keys(translated).length > 0;

  useEffect(() => {
    const load = async () => {
      if (!festivalId) return;
      try {
        const snapshot = await get(ref(db, contentPath(`festivals/${festivalId}`)));
        if (snapshot.exists()) setFestival({ id: snapshot.key!, ...snapshot.val() });
      } catch (error) {
        console.error('Error loading festival:', error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [festivalId]);

  const handleTranslate = async () => {
    if (!selectedLang || !festival) return;
    setTranslating(true);
    try {
      const keys: (keyof Translated)[] = ['name', 'shortDescription', 'fullDescription', 'significance'];
      const out: Translated = {};
      await Promise.all(
        keys.map(async (k) => {
          const text = festival[k];
          if (text) out[k] = await translateText(text, selectedLang);
        })
      );
      setTranslated(out);
      setShowTranslate(false);
    } catch (error) {
      console.error('Translation error:', error);
      toast.showError('Could not translate', 'Please try again.');
    } finally {
      setTranslating(false);
    }
  };

  const back = () => navigate('/festivals?tab=festivals');

  if (loading) return <PageLoader label="Loading festival…" />;

  if (!festival) {
    return (
      <div className="mx-auto max-w-md rounded-3xl bg-white px-6 py-12 text-center shadow-soft ring-1 ring-sandal-200">
        <CalendarHeart size={34} className="mx-auto text-maroon-900/25" />
        <p className="mt-3 text-base font-semibold text-maroon-900">Festival not found</p>
        <button onClick={back} className="btn-primary btn-sm mt-5">
          Back to festivals
        </button>
      </div>
    );
  }

  const when = whenText(festival.date);
  const date = parseDateKey(festival.date);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <button onClick={back} className="inline-flex items-center gap-1.5 text-sm font-semibold text-maroon-900/60 transition hover:text-maroon-900" style={{ minHeight: 0 }}>
        <ArrowLeft size={16} /> Festivals
      </button>

      {/* Header */}
      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-amber-50 via-white to-orange-50 p-6 shadow-card ring-1 ring-amber-200/70 sm:p-9">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-amber-200">
            <CalendarHeart size={13} />
            {date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          {when && <span className="rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white">{when}</span>}
        </div>
        <h1 className="mt-4 text-3xl font-semibold leading-tight text-maroon-900 sm:text-4xl">{translated.name || festival.name}</h1>
        <p className="mt-3 text-base leading-relaxed text-maroon-900/70 text-justify hyphens-auto">{translated.shortDescription || festival.shortDescription}</p>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button onClick={() => setShowTranslate((s) => !s)} className="btn-secondary btn-sm">
            <Languages size={15} /> {isTranslated ? 'Change language' : 'Translate'}
          </button>
          {isTranslated && (
            <button
              onClick={() => {
                setTranslated({});
                setSelectedLang('');
              }}
              className="text-sm font-semibold text-brand-700 hover:underline"
              style={{ minHeight: 0 }}
            >
              Show original
            </button>
          )}
        </div>

        {showTranslate && (
          <div className="mt-4 flex flex-wrap items-end gap-2 rounded-2xl bg-white/80 p-3 ring-1 ring-sandal-200 animate-fadeIn">
            <SelectField label="Language" value={selectedLang} onChange={(e) => setSelectedLang(e.target.value)} wrapperClassName="min-w-[180px] flex-1">
              <option value="">Choose a language…</option>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </SelectField>
            <button onClick={handleTranslate} disabled={!selectedLang || translating} className="btn-primary h-10 shrink-0 disabled:opacity-40">
              {translating ? 'Translating…' : 'Translate'}
            </button>
          </div>
        )}
      </header>

      {festival.fullDescription && (
        <Section title="About">
          <p className="whitespace-pre-line text-[15px] leading-7 text-maroon-900/80 text-justify hyphens-auto">{translated.fullDescription || festival.fullDescription}</p>
        </Section>
      )}

      {festival.significance && (
        <Section title="Why we celebrate">
          <p className="whitespace-pre-line text-[15px] leading-7 text-maroon-900/80 text-justify hyphens-auto">{translated.significance || festival.significance}</p>
        </Section>
      )}

      {festival.offerings && festival.offerings.length > 0 && (
        <Section title="What to offer">
          <div className="flex flex-wrap gap-2">
            {festival.offerings.map((o, i) => (
              <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-sm font-medium text-maroon-900 ring-1 ring-amber-200/80">
                <Sparkles size={13} className="text-brand-500" /> {o}
              </span>
            ))}
          </div>
        </Section>
      )}

      {festival.observances && festival.observances.length > 0 && (
        <Section title="How to observe">
          <ul className="space-y-3">
            {festival.observances.map((o, i) => (
              <li key={i} className="flex items-start gap-3 text-[15px] leading-relaxed text-maroon-900/80">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                  <Check size={12} strokeWidth={3} />
                </span>
                {o}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
};

export default FestivalDetailPage;
