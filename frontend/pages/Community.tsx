import React, { useEffect, useState } from 'react';
import EmptyNote from '../components/EmptyNote';
import { PageLoader } from '../components/LoadingScreen';
import { UserProfile, ConnectionStatus } from '../types/chat';
import { getAllUsers, searchUsers, createOrGetChat } from '../services/chat';
import { useAuth } from '../contexts/AuthContext';
import { useUserData } from '../contexts/UserDataContext';
import { Users, Search, MessageCircle, X, UserPlus, UserCheck, UserMinus, Check, MapPin, BookOpen, ChevronRight } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import Avatar from '../components/Avatar';
import { 
  getConnectionStatus, 
  sendConnectionRequest, 
  getUserConnections,
  getPendingRequests,
  removeConnection,
  cancelSentRequestTo,
  listenToUserConnections
} from '../services/connections';
import { useToast } from '../contexts/ToastContext';
import { listenBlocked, canSendRequestTo } from '../services/privacy';

/** Connection status for everyone, fetched in parallel */
const loadAllStatuses = async (uid: string, list: UserProfile[]) => {
  const entries = await Promise.all(
    list.map(async (u) => [u.uid, await getConnectionStatus(uid, u.uid).catch(() => 'none' as ConnectionStatus)] as const)
  );
  return Object.fromEntries(entries) as { [key: string]: ConnectionStatus };
};

/** Remembered between visits so buttons never flash from Connect to Message */
const statusCache: { [uid: string]: ConnectionStatus } = {};

const Community: React.FC = () => {
  const { user } = useAuth();
  const { userSettings } = useUserData();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const [view, setView] = useState<'connected' | 'explore'>(
    (location.state as { view?: 'connected' | 'explore' } | null)?.view === 'explore' ? 'explore' : 'connected'
  );
  const [connectionStatuses, setConnectionStatuses] = useState<{ [key: string]: ConnectionStatus }>({ ...statusCache });
  const [connectedUserIds, setConnectedUserIds] = useState<string[]>([]);
  // the page waits for these so buttons never flip from "Connect" to "Message"
  const [connectionsReady, setConnectionsReady] = useState(false);
  const [statusesReady, setStatusesReady] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [removingConnection, setRemovingConnection] = useState<string | null>(null);

  // People I have blocked are hidden from me
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const blockedRef = React.useRef<string[]>([]);
  blockedRef.current = blockedIds;
  useEffect(() => {
    if (!user || user.uid === 'guest') return;
    return listenBlocked(user.uid, setBlockedIds);
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = getAllUsers((fetchedUsers) => {
      // Exclude current user (getAllUsers already filters for valid profiles)
      const validUsers = fetchedUsers.filter(u => u.uid !== user.uid && !blockedRef.current.includes(u.uid));
      
      setUsers(validUsers);
      setFilteredUsers(validUsers);
      setLoading(false);
    }, userSettings?.gender);

    // Set a timeout to stop loading even if data doesn't arrive
    const timeout = setTimeout(() => {
      setLoading(false);
    }, 5000);

    return () => {
      unsubscribe();
      clearTimeout(timeout);
    };
  }, [user, userSettings?.gender]);

  useEffect(() => {
    const applyFilters = () => {
      // ACID COMPLIANCE: Split users into Connected and Explore FIRST
      // This ensures every user appears in exactly ONE tab (Atomicity + Consistency)
      const connected = users.filter(u => connectedUserIds.includes(u.uid));
      const explore = users.filter(u => !connectedUserIds.includes(u.uid));
      
      // Start with ALL users in the current view
      let filtered = (view === 'connected' ? connected : explore).filter(u => !blockedIds.includes(u.uid));

      const q = searchTerm.trim().toLowerCase();
      if (q) {
        filtered = filtered.filter(u =>
          u.userName?.toLowerCase().includes(q) ||
          (u.showGuruName !== false && u.guruName?.toLowerCase().includes(q)) ||
          (u.showIskconCenter !== false && u.iskconCenter?.toLowerCase().includes(q))
        );
      }

      // Explore lists people alphabetically
      if (view === 'explore') {
        filtered = [...filtered].sort((a, b) => (a.userName || '').localeCompare(b.userName || '', undefined, { sensitivity: 'base' }));
      }

      setFilteredUsers(filtered);
    };

    applyFilters();
  }, [searchTerm, users, connectedUserIds, view, blockedIds]);

  // `users` is re-created on every presence update; only a change in WHO is listed should refetch statuses
  const usersRef = React.useRef<UserProfile[]>(users);
  usersRef.current = users;
  const userIdsKey = users.map((u) => u.uid).sort().join(',');

  // Load connections and statuses
  useEffect(() => {
    if (!user?.uid) return;

    // Listen to connections in real-time
    const unsubscribeConnections = listenToUserConnections(user.uid, (connectionIds) => {
      setConnectedUserIds(connectionIds);
      setConnectionsReady(true);

      // Also refresh connection statuses when connections change
      if (usersRef.current.length > 0) loadAllStatuses(user.uid, usersRef.current).then((s) => setConnectionStatuses((prev) => ({ ...prev, ...s })));
    });

    // never leave the page stuck on the loader if the listener can't answer
    const readyTimeout = setTimeout(() => {
      setConnectionsReady(true);
      setStatusesReady(true);
    }, 6000);

    // Get pending requests count
    const unsubscribePending = getPendingRequests(user.uid, (requests) => {
      setPendingRequestCount(requests.length);
    });

    return () => {
      clearTimeout(readyTimeout);
      unsubscribeConnections();
      unsubscribePending();
    };
  }, [user?.uid]);

  // Load connection status for each user
  useEffect(() => {
    if (!user?.uid || loading) return;
    if (users.length === 0) {
      setStatusesReady(true);
      return;
    }
    let cancelled = false;
    loadAllStatuses(user.uid, users)
      .then((s) => {
        if (cancelled) return;
        Object.assign(statusCache, s);
        setConnectionStatuses((prev) => ({ ...prev, ...s }));
      })
      .finally(() => !cancelled && setStatusesReady(true));
    return () => {
      cancelled = true;
    };
  }, [user?.uid, users, loading]);

  const handleStartChat = async (otherUserId: string) => {
    if (!user) return;

    try {
      const chatId = await createOrGetChat(user.uid, otherUserId);
      navigate(`/chat/${chatId}`);
    } catch (error) {
      console.error('Error creating chat:', error);
      showToast({ type: 'error', title: 'Unable to start chat. Please make sure you are connected with this member.' });
    }
  };

  const handleConnect = async (otherUserId: string, otherUserName: string, otherUserPhoto?: string) => {
    if (!user?.uid || !userSettings?.userName) return;

    try {
      await sendConnectionRequest(
        user.uid,
        userSettings.userName,
        user.photoURL || undefined,
        otherUserId,
        otherUserName,
        undefined // optional message
      );
      showToast({ type: 'success', title: 'Connection request sent!' });
      
      // Update status locally for immediate UI feedback
      setConnectionStatuses(prev => ({
        ...prev,
        [otherUserId]: 'pending'
      }));
    } catch (error) {
      console.error('Error sending connection request:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to send connection request';
      showToast({ type: 'error', title: errorMessage });
    }
  };

  const handleCancelRequest = async (otherUserId: string) => {
    if (!user?.uid) return;
    try {
      await cancelSentRequestTo(user.uid, otherUserId);
      const next = await getConnectionStatus(user.uid, otherUserId);
      setConnectionStatuses((prev) => ({ ...prev, [otherUserId]: next }));
      if (next === 'none') showToast({ type: 'info', title: 'Request withdrawn.' });
    } catch (error) {
      console.error('Error withdrawing request:', error);
      showToast({ type: 'error', title: 'Could not withdraw the request. Please try again.' });
    }
  };

  const handleRemoveConnection = async (otherUserId: string, otherUserName: string) => {
    if (!user?.uid) return;

    const confirmed = confirm(`Are you sure you want to remove ${otherUserName} from your connections?`);
    if (!confirmed) return;

    setRemovingConnection(otherUserId);

    try {
      await removeConnection(user.uid, otherUserId);
      showToast({ type: 'info', title: 'Connection removed.' });
      
      // Update local state
      setConnectedUserIds(prev => prev.filter(id => id !== otherUserId));
      setConnectionStatuses(prev => ({
        ...prev,
        [otherUserId]: 'none'
      }));
    } catch (error) {
      console.error('Error removing connection:', error);
      showToast({ type: 'error', title: 'Failed to remove connection. Please try again.' });
    } finally {
      setRemovingConnection(null);
    }
  };


  // General wording only: no exact minutes, hours or days
  const activeLabel = (timestamp?: number) => {
    if (!timestamp) return 'Connected';
    const hours = (Date.now() - timestamp) / 3600000;
    if (hours < 24) return 'Active today';
    if (hours < 24 * 7) return 'Active this week';
    return 'Active recently';
  };

  // live connection list wins; otherwise the last known status; null while still unknown
  const statusOf = (uid: string): ConnectionStatus | null => (connectedUserIds.includes(uid) ? 'connected' : connectionStatuses[uid] ?? null);

  const renderConnectionButton = (profile: UserProfile) => {
    const status = statusOf(profile.uid);
    const canMessageDirectly = profile.messagingPrivacy === 'everyone';
    const sideMessageBtn = canMessageDirectly ? (
      <button
        onClick={() => handleStartChat(profile.uid)}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sandal-100 text-brand-700 ring-1 ring-sandal-200 transition hover:bg-sandal-200 active:scale-95 motion-reduce:transform-none"
        title="Send a message"
        aria-label="Send a message"
        style={{ minHeight: 0 }}
      >
        <MessageCircle size={17} />
      </button>
    ) : null;

    if (status === null) return <div className="h-10 animate-pulse rounded-full bg-sandal-100" aria-hidden />;

    if (status === 'connected') {
      return (
        <div className="flex gap-2">
          <button onClick={() => handleStartChat(profile.uid)} className="btn-primary h-10 flex-1 rounded-full text-sm" style={{ minHeight: 0 }}>
            <MessageCircle size={16} /> Message
          </button>
          <button
            onClick={() => handleRemoveConnection(profile.uid, profile.userName)}
            disabled={removingConnection === profile.uid}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6B5D58] ring-1 ring-sandal-200 transition hover:bg-sandal-100 hover:text-maroon-700 disabled:opacity-40"
            title="Remove connection"
            aria-label="Remove connection"
            style={{ minHeight: 0 }}
          >
            <UserMinus size={16} />
          </button>
        </div>
      );
    }

    if (status === 'pending') {
      return (
        <div className="flex gap-2">
          <span className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-brand-50 text-xs font-semibold text-brand-700 ring-1 ring-brand-300">
            <Check size={13} /> Request sent
          </span>
          <button
            type="button"
            onClick={() => handleCancelRequest(profile.uid)}
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-100"
            style={{ minHeight: 0 }}
          >
            Remove
          </button>
          {sideMessageBtn}
        </div>
      );
    }

    if (!canSendRequestTo(profile, userSettings?.gender)) {
      return (
        <div className="flex gap-2">
          <span className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-sandal-50 px-3 text-center text-xs font-semibold text-[#6B5D58] ring-1 ring-sandal-200">
            Not accepting requests
          </span>
          {sideMessageBtn}
        </div>
      );
    }

    return (
      <div className="flex gap-2">
        <button onClick={() => handleConnect(profile.uid, profile.userName, profile.photoURL)} className="btn-primary h-10 flex-1 rounded-full text-sm" style={{ minHeight: 0 }}>
          <UserPlus size={16} /> Connect
        </button>
        {sideMessageBtn}
      </div>
    );
  };

  const connectedUsers = users.filter((u) => connectedUserIds.includes(u.uid));
  const exploreUsers = users.filter((u) => !connectedUserIds.includes(u.uid));
  const displayUsers = filteredUsers; // already filtered for the current tab
  const known = (v?: string) => (v && v.toLowerCase() !== 'n/a' && v !== 'Not Specified' ? v : '');
  const canSeeStatus = (u: UserProfile) => statusOf(u.uid) === 'connected' && u.showLastSeen !== false;

  if (loading || !connectionsReady || !statusesReady) return <PageLoader label="Finding people…" />;

  return (
    <div className="mx-auto w-full max-w-5xl animate-rise-in motion-reduce:animate-none">
      {/* Connections · Explore · Search */}
      <div className="flex items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-2xl bg-sandal-200/60 p-1 sm:max-w-md" role="tablist" aria-label="People">
          {(
            [
              { id: 'connected', label: 'Connections', count: connectedUsers.length },
              { id: 'explore', label: 'Explore', count: 0 },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={view === t.id}
              onClick={() => setView(t.id)}
              className={`flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl px-1.5 text-[13.5px] font-semibold transition-colors duration-200 motion-reduce:transition-none sm:px-4 sm:text-sm ${
                view === t.id ? 'bg-white text-maroon-900 shadow-soft' : 'text-[#6B5D58] hover:text-maroon-900'
              }`}
              style={{ minHeight: 0 }}
            >
              <span className="truncate">{t.label}</span>
              {t.count > 0 && (
                <span className={`flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none tabular-nums transition-colors ${view === t.id ? 'bg-brand-600 text-white' : 'bg-sandal-300/70 text-maroon-800'}`}>
                  {t.count > 99 ? '99+' : t.count}
                </span>
              )}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            if (searchOpen) setSearchTerm('');
            setSearchOpen(!searchOpen);
          }}
          aria-label={searchOpen ? 'Close search' : 'Search people'}
          aria-pressed={searchOpen}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-soft ring-1 transition active:scale-95 ${searchOpen ? 'bg-brand-50 text-brand-800 ring-brand-300' : 'bg-white text-maroon-800 ring-sandal-200 hover:bg-sandal-50'}`}
          style={{ minHeight: 0 }}
        >
          {searchOpen ? <X size={18} /> : <Search size={18} />}
        </button>
      </div>

      {searchOpen && (
        <label className="mt-3 flex h-11 animate-fadeIn items-center gap-2.5 rounded-full bg-white px-4 shadow-soft ring-1 ring-sandal-200 focus-within:ring-2 focus-within:ring-marigold-400">
          <Search size={16} className="shrink-0 text-[#6B5D58]" />
          <input
            autoFocus
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, teacher or temple"
            aria-label="Search people"
            className="h-full w-full min-w-0 bg-transparent text-[15px] text-maroon-900 outline-none placeholder:text-[#7A6A64]"
          />
        </label>
      )}

      {/* Requests: always visible, highlights when someone is waiting */}
      {!searchOpen && view === 'connected' && (
        <button
          onClick={() => navigate('/connection-requests')}
          className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-soft ring-1 ring-sandal-200 transition hover:bg-sandal-50 active:scale-[0.99]"
          style={{ minHeight: 0 }}
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
            <UserCheck size={18} />
            {pendingRequestCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white">{pendingRequestCount}</span>}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-tight text-maroon-900">Connection requests</span>
            <span className="block truncate text-xs text-[#6B5D58]">
              {pendingRequestCount === 0 ? 'No requests yet. New connections await!' : `${pendingRequestCount === 1 ? '1 person wants' : `${pendingRequestCount} people want`} to connect with you`}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-[#6B5D58]" />
        </button>
      )}

      {/* People */}
      {displayUsers.length === 0 ? (
        view === 'connected' && !searchTerm ? (
          <EmptyNote
            icon={Users}
            title="Your sangha starts here"
            hint="Chanting is sweeter in good company. Find people from your temple or nearby and connect."
            action={
              <button onClick={() => setView('explore')} className="btn-primary h-11 rounded-full px-6" style={{ minHeight: 0 }}>
                <UserPlus size={17} /> Find people
              </button>
            }
          />
        ) : (
          <EmptyNote
            icon={Search}
            title="No people found"
            hint="Try a different search."
          />
        )
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {displayUsers.map((profile) => {
            const temple = profile.showIskconCenter === false ? '' : known(profile.iskconCenter);
            const teacher = profile.showGuruName === false ? '' : known(profile.guruName);
            const seen = canSeeStatus(profile);
            return (
              <article key={profile.uid} className="flex flex-col rounded-3xl bg-white p-4 shadow-soft ring-1 ring-sandal-200 transition-shadow duration-200 hover:shadow-card">
                <div className="flex items-center gap-3.5">
                  <div className="relative shrink-0 rounded-full bg-gradient-to-br from-brand-200 to-marigold-300 p-[2.5px]">
                    <Avatar gender={profile.gender} name={profile.userName} className="h-[52px] w-[52px] ring-2 ring-white" textClassName="text-base" />
                    {seen && profile.isOnline && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-brand-500 ring-2 ring-white" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[16px] font-semibold leading-tight text-maroon-900">{profile.userName || 'Member'}</h3>
                    {seen && (
                      <p className={`mt-0.5 truncate text-xs ${profile.isOnline ? 'font-semibold text-brand-700' : 'text-[#6B5D58]'}`}>
                        {profile.isOnline ? 'Online now' : activeLabel(profile.lastSeen)}
                      </p>
                    )}
                    {temple && (
                      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-maroon-900/75">
                        <MapPin size={13} className="shrink-0 text-brand-600/80" />
                        <span className="truncate">{temple}</span>
                      </p>
                    )}
                    {teacher && (
                      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-maroon-900/75">
                        <BookOpen size={13} className="shrink-0 text-brand-600/80" />
                        <span className="truncate">{teacher}</span>
                      </p>
                    )}
                    {!seen && !temple && !teacher && <p className="mt-0.5 text-xs text-[#6B5D58]">Member of the community</p>}
                  </div>
                </div>
                {profile.bio && <p className="mt-3 line-clamp-2 text-[13px] italic leading-relaxed text-maroon-900/65">“{profile.bio}”</p>}
                <div className="mt-auto pt-3.5">{renderConnectionButton(profile)}</div>
              </article>
            );
          })}
        </div>
      )}

    </div>
  );
};

export default Community;
