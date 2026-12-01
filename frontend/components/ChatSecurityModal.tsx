import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, X, ShieldCheck, AlertTriangle, Download, Upload } from 'lucide-react';
import { acceptPeerKeys, exportKeyBackup, getSafetyCode, importKeyBackup, keysArePersistent } from '../services/e2ee';

interface Props {
  myUid: string;
  peerUid: string;
  peerName: string;
  onClose: () => void;
}

const field =
  'block w-full rounded-xl border border-sandal-300 bg-white px-3.5 py-2.5 text-sm text-maroon-900 placeholder:text-[#7A6A64] focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-300/30';

const ChatSecurityModal: React.FC<Props> = ({ myUid, peerUid, peerName, onClose }) => {
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const [changed, setChanged] = useState(false);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const persistent = keysArePersistent();

  const load = () =>
    getSafetyCode(myUid, peerUid)
      .then((r) => {
        setCode(r ? r.code : null);
        setChanged(!!r?.keyChanged);
      })
      .catch(() => setCode(null));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myUid, peerUid]);

  const accept = async () => {
    setBusy(true);
    try {
      await acceptPeerKeys(myUid, peerUid);
      await load();
      setMsg({ ok: true, text: 'Accepted. You can send messages again.' });
    } catch {
      setMsg({ ok: false, text: 'Could not update. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const backup = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const text = await exportKeyBackup(myUid, pass);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sadhana-chat-key.txt';
      a.click();
      URL.revokeObjectURL(url);
      setMsg({ ok: true, text: 'Saved. Keep the file and passphrase safe. Anyone with both can read your chats.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not create the backup.' });
    } finally {
      setBusy(false);
    }
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const ok = await importKeyBackup(myUid, await file.text(), pass);
      setMsg(ok ? { ok: true, text: 'Restored. Messages from that device can now be read here.' } : { ok: false, text: 'Wrong passphrase or not a valid backup file.' });
    } catch {
      setMsg({ ok: false, text: 'Could not restore the backup.' });
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-maroon-900/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-lift sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Chat security"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-maroon-900">
            <Lock size={18} className="text-brand-600" /> Chat security
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-[#6B5D58] hover:bg-sandal-100" style={{ minHeight: 0 }}>
            <X size={18} />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-[#6B5D58]">
          Messages are locked on your device and can only be opened by you and {peerName}. Not even the app’s servers can read them.
        </p>

        {changed && (
          <div className="mt-4 flex gap-2 rounded-2xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">{peerName}’s security key changed</p>
              <p className="mt-0.5 text-xs leading-relaxed">
                This happens if they reset their browser or app. Ask them to read out their safety code and compare it below. If it matches, accept.
              </p>
              <button onClick={accept} disabled={busy} className="btn-primary btn-sm mt-2">
                Codes match, accept
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200">
          <p className="eyebrow mb-1.5 flex items-center gap-1.5">
            <ShieldCheck size={13} /> Safety code
          </p>
          {code === undefined ? (
            <div className="skeleton h-6 w-48 rounded" />
          ) : code ? (
            <p className="font-mono text-base font-semibold tracking-wide text-maroon-900">{code}</p>
          ) : (
            <p className="text-sm text-[#6B5D58]">{peerName} has not turned on secure messaging yet.</p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-[#6B5D58]">
            Compare this with {peerName}’s screen, in person or on a call. If both match, nobody is listening in. The code changes when either of you adds a new device.
          </p>
        </div>

        {!persistent && (
          <p className="mt-4 rounded-2xl bg-brand-50 p-3 text-xs leading-relaxed text-[#6B5D58] ring-1 ring-brand-200">
            This browser is not saving your chat key (private mode?). You can chat now, but messages will be unreadable after you close it. Use a normal window to keep them.
          </p>
        )}

        <div className="mt-5">
          <h3 className="text-sm font-semibold text-maroon-900">Back up or restore your chat key</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#6B5D58]">
            A new phone or cleared browser can’t read older messages. Save a protected backup now, and restore it there with the same passphrase.
          </p>
          <input
            type="password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            placeholder="Passphrase (8 or more characters)"
            autoComplete="new-password"
            className={`${field} mt-3`}
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={backup} disabled={busy || pass.length < 8} className="btn-soft btn-sm disabled:opacity-50">
              <Download size={15} /> Save backup
            </button>
            <label className={`btn-soft btn-sm cursor-pointer ${busy || pass.length < 8 ? 'pointer-events-none opacity-50' : ''}`}>
              <Upload size={15} /> Restore
              <input type="file" accept=".txt,text/plain" className="hidden" onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
        </div>

        {msg && (
          <p role="status" className={`mt-3 text-sm ${msg.ok ? 'text-[#2F6B4F]' : 'text-red-700'}`}>
            {msg.text}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ChatSecurityModal;
