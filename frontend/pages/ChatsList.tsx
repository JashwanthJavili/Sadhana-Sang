import React, { useEffect, useMemo, useState } from 'react';
import InviteBanner from '../components/InviteBanner';
import EmptyNote from '../components/EmptyNote';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Chat } from '../types/chat';
import { getUserChats, getLastMessagePreview } from '../services/chat';
import { Search, UserPlus, Lock, X, Users, MessageCircle, CheckCheck } from 'lucide-react';
import Avatar from '../components/Avatar';
import { PageLoader } from '../components/LoadingScreen';
import { isChatCiphertext } from '../services/chatText';
import { getUserConnections } from '../services/connections';

const isBlank = (v?: string) => !v || v.toLowerCase() === 'n/a' || v === 'Not Specified';

const timeLabel = (ts: number) => {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const days = Math.floor((now.getTime() - ts) / 86_400_000);
  if (days < 7) return days <= 1 ? 'Yesterday' : d.toLocaleDateString('en-IN', { weekday: 'short' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const seg = (active: boolean) =>
  `relative inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-4 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none sm:flex-none ${
    active ? 'bg-white text-maroon-900 shadow-soft' : 'text-[#6B5D58] hover:text-maroon-900'
  }`;

const previewCache = new Map<string, string>();

const ChatsList: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [allChats, setAllChats] = useState<Chat[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [unreadOnly, setUnreadOnly] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = getUserChats(user.uid, (fetched) => {
      setAllChats(fetched);
      setLoading(false);
    });
    const timeout = setTimeout(() => setLoading(false), 5000);
    return () => {
      unsubscribe();
      clearTimeout(timeout);
    };
  }, [user]);

  // readable last-message text — cached per chat + timestamp so revisits show it instantly
  const [, bump] = useState(0);
  const [giveUp, setGiveUp] = useState(false);
  const fetched = React.useRef<Set<string>>(new Set());
  const needsPreview = (c: Chat) => !!c.lastMessage && (c.lastMessage.text === '[Encrypted Message]' || isChatCiphertext(c.lastMessage.text || ''));
  const cached = (c: Chat) => previewCache.get(c.id + ':' + c.lastMessage?.timestamp);
  useEffect(() => {
    allChats.forEach((c) => {
      if (!c.lastMessage || !needsPreview(c)) return;
      const key = c.id + ':' + c.lastMessage.timestamp;
      if (previewCache.has(key) || fetched.current.has(key)) return;
      fetched.current.add(key);
      getLastMessagePreview(c.id, user!.uid)
        .then((t) => {
          if (t) {
            previewCache.set(key, t);
            bump((n) => n + 1);
          }
        })
        .catch(() => fetched.current.delete(key));
    });
  }, [allChats]);
  // never hold the list back for long if a preview cannot be read
  useEffect(() => {
    const t = setTimeout(() => setGiveUp(true), 3000);
    return () => clearTimeout(t);
  }, []);

  // Explore → Connections when the user has any, otherwise straight to Explore
  const goToCommunity = async () => {
    let view: 'connected' | 'explore' = 'explore';
    if (user) {
      try {
        view = (await getUserConnections(user.uid)).length > 0 ? 'connected' : 'explore';
      } catch {
        /* fall back to explore */
      }
    }
    navigate('/community', { state: { view } });
  };

  // a chat with no message yet is not a conversation — leave it out
  const chats = useMemo(() => allChats.filter((c) => !!c.lastMessage), [allChats]);

  const other = (chat: Chat) => {
    const id = chat.participants.find((p) => p !== user?.uid);
    return id ? chat.participantDetails[id] : null;
  };

  const unreadOf = (chat: Chat) => (user ? chat.unreadCount?.[user.uid] || 0 : 0);

  // derived from the live list — no polling
  const unreadChats = chats.filter((c) => unreadOf(c) > 0).length;

  // the filter only exists while something is unread — fall back to everything once it is all read
  useEffect(() => {
    if (unreadOnly && unreadChats === 0) setUnreadOnly(false);
  }, [unreadOnly, unreadChats]);

  const shown = chats.filter((chat) => {
    const o = other(chat);
    if (!o) return false;
    if (unreadOnly && unreadOf(chat) === 0) return false;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch = !q || o.userName.toLowerCase().includes(q) || (o.guruName || '').toLowerCase().includes(q) || (o.iskconCenter || '').toLowerCase().includes(q);
    return matchesSearch;
  });

  if (loading || (!giveUp && allChats.some((c) => needsPreview(c) && !cached(c)))) return <PageLoader label="Opening your messages…" />;

  return (
    <div className="mx-auto w-full max-w-3xl animate-rise-in motion-reduce:animate-none">
      {/* Toolbar + search stay pinned under the app header while the list scrolls (none when there is nothing to search) */}
      {chats.length > 0 && (
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 -mx-4 bg-stone-50/90 px-4 pb-3 pt-1 backdrop-blur-md sm:top-[calc(72px+env(safe-area-inset-top))] sm:-mx-6 sm:px-6">
        {unreadChats > 0 && (
          <div className="flex gap-1 rounded-xl bg-sandal-200/60 p-1 sm:max-w-[16rem]" role="tablist" aria-label="Filter conversations">
            <button role="tab" aria-selected={!unreadOnly} onClick={() => setUnreadOnly(false)} className={seg(!unreadOnly)} style={{ minHeight: 0 }}>
              All
            </button>
            <button role="tab" aria-selected={unreadOnly} onClick={() => setUnreadOnly(true)} className={seg(unreadOnly)} style={{ minHeight: 0 }}>
              Unread
              {unreadChats > 0 && (
                <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-500 px-1.5 text-[10.5px] font-bold leading-none text-white">
                  {unreadChats}
                </span>
              )}
            </button>
          </div>
        )}

        {chats.length > 0 && (
        <div className={`flex items-center gap-2 ${unreadChats > 0 ? 'mt-2.5' : ''}`}>
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-4 shadow-soft ring-1 ring-sandal-200 transition focus-within:ring-2 focus-within:ring-marigold-400">
              <Search size={17} className="shrink-0 text-[#6B5D58]" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search chats"
                aria-label="Search chats"
                className="h-full w-full min-w-0 bg-transparent text-[15px] text-maroon-900 outline-none placeholder:text-[#7A6A64]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="-mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6B5D58] transition hover:bg-sandal-100 hover:text-maroon-900"
                  aria-label="Clear search"
                  style={{ minHeight: 0 }}
                >
                  <X size={16} />
                </button>
              )}
            </label>
          <button
            onClick={goToCommunity}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 text-sm font-semibold text-brand-700 shadow-soft ring-1 ring-sandal-200 transition hover:bg-sandal-50 active:scale-95 motion-reduce:transform-none"
            style={{ minHeight: 0 }}
          >
            <Users size={17} /> Explore
          </button>
        </div>
        )}
      </div>
      )}

      {chats.length === 0 ? (
        <div className="flex min-h-[calc(100dvh-15rem)] items-center justify-center">
        <EmptyNote
          icon={MessageCircle}
          title="No conversations yet"
          hint="Connect with someone to start chatting."
          action={
            <button onClick={goToCommunity} className="btn-primary h-11 px-6">
              <UserPlus size={17} /> Find people
            </button>
          }
          className="py-6"
        />
        </div>
      ) : shown.length === 0 ? (
        <EmptyNote
          icon={unreadOnly ? CheckCheck : Search}
          title={unreadOnly ? 'You are all caught up' : 'No matching conversations'}
          hint={unreadOnly ? 'There are no unread messages.' : 'Try a different search.'}
          className="py-12"
        />
      ) : (
        <ul className="mt-1 overflow-hidden rounded-3xl bg-white py-1 shadow-soft ring-1 ring-sandal-200">
          {shown.map((chat) => {
            const o = other(chat);
            if (!o) return null;
            const unread = unreadOf(chat);
            const last = chat.lastMessage;
            const text = cached(chat);
            const locked = !!last && !text && (last.text === '[Encrypted Message]' || isChatCiphertext(last.text || ''));
            const temple = !isBlank(o.iskconCenter) ? o.iskconCenter : '';
            return (
              <li key={chat.id} className="group">
                <button
                  onClick={() => navigate(`/chat/${chat.id}`)}
                  className="flex w-full items-center gap-3 pl-4 text-left transition-colors hover:bg-sandal-50 active:bg-sandal-100"
                  style={{ minHeight: 0 }}
                >
                  <Avatar gender={o.gender} name={o.userName} className="h-[52px] w-[52px] shrink-0" textClassName="text-base" />
                  {/* divider is inset: it lives under the text, not under the avatar */}
                  <span className="flex min-h-[76px] min-w-0 flex-1 flex-col justify-center gap-1 border-b border-sandal-200/70 py-3 pr-4 group-last:border-transparent">
                    <span className="flex items-baseline gap-2">
                      <span className={`min-w-0 flex-1 truncate text-[15.5px] leading-tight text-maroon-900 ${unread ? 'font-bold' : 'font-semibold'}`}>
                        {o.userName}
                      </span>
                      {last && (
                        <span className={`shrink-0 text-[11.5px] tabular-nums ${unread ? 'font-semibold text-brand-600' : 'text-[#6B5D58]'}`}>
                          {timeLabel(last.timestamp)}
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`flex min-w-0 flex-1 items-center gap-1 text-[13.5px] leading-snug ${unread ? 'font-medium text-maroon-900/80' : 'text-[#6B5D58]'}`}>
                        {last ? (
                          <>
                            {last.senderId === user?.uid && <span className="shrink-0 text-[#6B5D58]">You:</span>}
                            {locked ? (
                              <>
                                <Lock size={12} className="shrink-0 opacity-70" />
                                <span className="truncate">Message</span>
                              </>
                            ) : (
                              <span className="truncate">{text || last.text}</span>
                            )}
                          </>
                        ) : (
                          <span className="truncate italic">{temple || 'Say Hare Krishna'}</span>
                        )}
                      </span>
                      {unread > 0 && (
                        <span className="flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full bg-brand-500 px-1.5 text-[11px] font-bold leading-none text-white">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {chats.length > 0 && <InviteBanner variant="inline" className="mt-8" />}
    </div>
  );
};

export default ChatsList;
