import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Send, Check, ChevronDown, Wand2 } from 'lucide-react';
import { LINE_CHOICES, FONT_SIZE_CHOICES } from '../utils/mantraText';
import { transliterate } from '../utils/transliterate';
import { useKeyboardSafe } from './useKeyboardSafe';

export interface MantraFormValues {
  title: string;
  mantra: string;
  meaning: string;
  /** undefined = Auto, 0 = as typed, n = n lines (admins only) */
  lines?: number;
  /** undefined = Auto (fit screen), n = font size in px (admins only) */
  fontSize?: number;
  hiMantra: string;
  hiMeaning: string;
  teMantra: string;
  teMeaning: string;
}

const EMPTY: MantraFormValues = { title: '', mantra: '', meaning: '', lines: undefined, fontSize: undefined, hiMantra: '', hiMeaning: '', teMantra: '', teMeaning: '' };

const field =
  'block w-full rounded-xl border border-sandal-300 bg-white px-3.5 py-2.5 text-[15px] text-maroon-900 placeholder:text-maroon-900/30 transition focus:border-marigold-400 focus:outline-none focus:ring-4 focus:ring-marigold-400/20';

const Block: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-[13px] font-semibold text-maroon-900/70">{label}</span>
    {children}
  </label>
);

/** Dropdown that opens a tidy grid of choices right below it. */
const Select: React.FC<{ label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }> = ({ label, value, onChange, options }) => {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) || options[0];
  return (
    <div>
      <span className="mb-1.5 block text-[13px] font-semibold text-maroon-900/70">{label}</span>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={`flex h-11 w-full items-center justify-between rounded-xl border bg-white px-3.5 text-sm font-medium text-maroon-900 transition ${open ? 'border-marigold-400 ring-4 ring-marigold-400/20' : 'border-sandal-300 hover:border-sandal-300/80'}`}
        style={{ minHeight: 0 }}
      >
        {current.label}
        <ChevronDown size={16} className={`text-maroon-900/40 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-2xl bg-sandal-50 p-2 ring-1 ring-sandal-200/80">
            {options.map((o) => {
              const on = o.value === value;
              return (
                <button
                  key={o.value || 'auto'}
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={`flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[13px] font-semibold transition ${on ? 'bg-white text-brand-700 shadow-soft ring-1 ring-brand-200' : 'text-maroon-800/70 hover:bg-white/70'}`}
                  style={{ minHeight: 0 }}
                  aria-pressed={on}
                >
                  {on && <Check size={13} />}
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface Props {
  /** suggest = devotee sends for review · admin = add now · edit = admin changes an existing one */
  mode: 'suggest' | 'admin' | 'edit';
  initial?: Partial<MantraFormValues>;
  onClose: () => void;
  onSubmit: (values: MantraFormValues) => Promise<void>;
}

const TEXT = {
  suggest: { title: 'Add a mantra', sub: '', button: 'Send for review', icon: Send },
  admin: { title: 'Add a mantra', sub: '', button: 'Add mantra', icon: Check },
  edit: { title: 'Edit mantra', sub: '', button: 'Save changes', icon: Check },
};

/** One sheet for "Suggest a mantra" (devotees) and "Add / Edit a mantra" (admins). */
const MantraForm: React.FC<Props> = ({ mode, initial, onClose, onSubmit }) => {
  const admin = mode !== 'suggest';
  const copy = TEXT[mode];
  const [v, setV] = useState<MantraFormValues>({ ...EMPTY, ...initial });
  const [more, setMore] = useState(!!(initial?.hiMantra || initial?.teMantra));
  const [tab, setTab] = useState<'hi' | 'te'>('hi');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const kb = useKeyboardSafe();

  const set = (patch: Partial<MantraFormValues>) => setV((x) => ({ ...x, ...patch }));
  const ready = v.title.trim() && v.mantra.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return setError('Please add a name and the mantra.');
    setBusy(true);
    setError('');
    try {
      await onSubmit(v);
    } catch (err) {
      console.error(err);
      setError('Could not save. Please check your internet and try again.');
      setBusy(false);
    }
  };

  const autoFill = () => {
    try {
      const draft = transliterate(v.mantra, tab);
      set(tab === 'hi' ? { hiMantra: draft } : { teMantra: draft });
    } catch {
      /* ignore */
    }
  };

  const Icon = copy.icon;
  const transKey = tab === 'hi' ? 'hiMantra' : 'teMantra';
  const meanKey = tab === 'hi' ? 'hiMeaning' : 'teMeaning';

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-6" style={kb} role="dialog" aria-modal="true" aria-label={copy.title}>
      <div className="absolute inset-0 animate-fadeIn bg-maroon-900/25 backdrop-blur-[2px]" onClick={busy ? undefined : onClose} />

      <form
        onSubmit={submit}
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        className="relative flex max-h-[94%] w-full animate-rise-in flex-col overflow-hidden rounded-t-[28px] bg-white shadow-lift sm:max-w-xl sm:rounded-[28px]"
      >
        {/* Header */}
        <header className="border-b border-sandal-200/80 px-5 pb-4 pt-3 sm:px-6 sm:pt-5">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-sandal-300 sm:hidden" />
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-semibold text-maroon-900">{copy.title}</h3>
              {copy.sub && <p className="mt-0.5 text-sm text-maroon-900/55">{copy.sub}</p>}
            </div>
            <button type="button" onClick={onClose} className="icon-btn -mr-1" aria-label="Close" disabled={busy}>
              <X size={19} />
            </button>
          </div>
        </header>

        {/* Fields */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain scroll-smooth px-5 py-5 sm:px-6">
          <Block label="Name">
            <input value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="Hare Krishna Maha-mantra" className={field} autoFocus={mode !== 'edit'} />
          </Block>

          <Block label="Mantra">
            <textarea
              rows={4}
              value={v.mantra}
              onChange={(e) => set({ mantra: e.target.value })}
              placeholder={'Hare Krishna Hare Krishna Krishna Krishna Hare Hare\nHare Rama Hare Rama Rama Rama Hare Hare'}
              className={`${field} resize-none leading-relaxed`}
            />
          </Block>

          {admin && (
            <div className="space-y-4">
              <Select
                label="Lines"
                value={v.lines === undefined ? '' : String(v.lines)}
                onChange={(x) => set({ lines: x === '' ? undefined : Number(x) })}
                options={LINE_CHOICES.map((c) => ({ value: c.value === undefined ? '' : String(c.value), label: c.label }))}
              />
              <Select
                label="Font size"
                value={v.fontSize === undefined ? '' : String(v.fontSize)}
                onChange={(x) => set({ fontSize: x === '' ? undefined : Number(x) })}
                options={FONT_SIZE_CHOICES.map((c) => ({ value: c.value === undefined ? '' : String(c.value), label: c.label }))}
              />
            </div>
          )}

          <Block label="Purport">
            <textarea rows={3} value={v.meaning} onChange={(e) => set({ meaning: e.target.value })} placeholder="Optional" className={`${field} resize-none leading-relaxed`} />
          </Block>

          {admin && (
            <div className="rounded-2xl bg-sandal-50/70 ring-1 ring-sandal-200/80">
              <button type="button" onClick={() => setMore(!more)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-maroon-900/80" aria-expanded={more} style={{ minHeight: 0 }}>
                Hindi and Telugu
                <ChevronDown size={17} className={`text-maroon-900/40 transition-transform duration-300 ${more ? 'rotate-180' : ''}`} />
              </button>
              <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${more ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="min-h-0 overflow-hidden">
                  <div className="space-y-3 px-4 pb-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-sandal-200">
                        {(['hi', 'te'] as const).map((l) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() => setTab(l)}
                            className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${tab === l ? 'bg-sandal-100 text-brand-700' : 'text-maroon-800/60'}`}
                            style={{ minHeight: 0 }}
                          >
                            {l === 'hi' ? 'हिन्दी' : 'తెలుగు'}
                          </button>
                        ))}
                      </div>
                      {v.mantra.trim() && (
                        <button type="button" onClick={autoFill} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-600 hover:underline" style={{ minHeight: 0 }}>
                          <Wand2 size={14} /> Auto-fill
                        </button>
                      )}
                    </div>
                    <textarea rows={3} value={v[transKey]} onChange={(e) => set({ [transKey]: e.target.value } as Partial<MantraFormValues>)} placeholder="Mantra" className={`${field} resize-none leading-relaxed`} />
                    <textarea rows={2} value={v[meanKey]} onChange={(e) => set({ [meanKey]: e.target.value } as Partial<MantraFormValues>)} placeholder="Purport" className={`${field} resize-none`} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{error}</p>}
        </div>

        {/* Actions */}
        <div className="flex gap-2 border-t border-sandal-200 bg-white px-5 pt-3 sm:px-6">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={busy || !ready} className="btn-primary flex-[1.6] disabled:opacity-50">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
            {busy ? 'Saving…' : copy.button}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};

export default MantraForm;
