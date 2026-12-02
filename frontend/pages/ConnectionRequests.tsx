import { getUserProfile } from '../services/chat';
import React, { useEffect, useState } from 'react';
import EmptyNote from '../components/EmptyNote';
import { PageLoader } from '../components/LoadingScreen';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { 
  getPendingRequests, 
  getSentRequests, 
  acceptConnectionRequest, 
  rejectConnectionRequest,
  cancelConnectionRequest 
} from '../services/connections';
import { ConnectionRequest } from '../types/chat';
import { database } from '../services/firebase';
import { ref, get } from 'firebase/database';
import { Check, X, Clock, ArrowLeft, Loader, MapPin, Inbox, Send } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import Avatar from '../components/Avatar';

const ConnectionRequests: React.FC = () => {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [pendingRequests, setPendingRequests] = useState<ConnectionRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<ConnectionRequest[]>([]);
  const [userDetails, setUserDetails] = useState<{ [key: string]: any }>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [pendingLoaded, setPendingLoaded] = useState(false);
  const [tab, setTab] = useState<'received' | 'sent'>('received');
  const [resolvedIds, setResolvedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!currentUser?.uid) return;

    setLoading(true);

    // Listen to pending requests (incoming)
    const unsubscribePending = getPendingRequests(currentUser.uid, (requests) => {
      // Remove duplicates based on request ID
      const uniqueRequests = requests.filter((request, index, self) =>
        index === self.findIndex(r => r.id === request.id)
      );
      setPendingRequests(uniqueRequests);
      // Load user details for each request
      uniqueRequests.forEach(request => {
        loadUserDetails(request.fromUserId);
      });
      setPendingLoaded(true);
    });

    // Listen to sent requests (outgoing)
    const unsubscribeSent = getSentRequests(currentUser.uid, (requests) => {
      // Remove duplicates based on request ID
      const uniqueRequests = requests.filter((request, index, self) =>
        index === self.findIndex(r => r.id === request.id)
      );
      setSentRequests(uniqueRequests);
      // Load user details for each request
      uniqueRequests.forEach(request => {
        loadUserDetails(request.toUserId);
      });
      setLoading(false);
    });

    return () => {
      unsubscribePending();
      unsubscribeSent();
    };
  }, [currentUser?.uid]);

  const loadUserDetails = async (userId: string) => {
    if (userDetails[userId]) return;

    try {
      const profile = await getUserProfile(userId);
      if (profile) setUserDetails((prev) => ({ ...prev, [userId]: profile }));
    } catch (error) {
      console.error('Error loading user details:', error);
    } finally {
      setResolvedIds((prev) => (prev[userId] ? prev : { ...prev, [userId]: true }));
    }
  };

  // Show the page only once both lists and every devotee's name have arrived
  const namesReady = [...pendingRequests.map((r) => r.fromUserId), ...sentRequests.map((r) => r.toUserId)].every(
    (id) => resolvedIds[id] || userDetails[id]
  );

  const handleAccept = async (requestId: string) => {
    if (!currentUser?.uid) return;
    setProcessingId(requestId);

    try {
      await acceptConnectionRequest(requestId);
      showToast({ type: 'success', title: 'You are now connected. Say Hare Krishna!' });
      
      // Requests will auto-update via the real-time listener
      // The accepted request will be filtered out automatically
    } catch (error) {
      console.error('Error accepting request:', error);
      showToast({ type: 'error', title: 'Failed to accept connection request. Please try again.' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (requestId: string) => {
    if (!currentUser?.uid) return;
    setProcessingId(requestId);

    try {
      await rejectConnectionRequest(requestId);
      showToast({ type: 'info', title: 'Request declined.' });
    } catch (error) {
      console.error('Error rejecting request:', error);
      showToast({ type: 'error', title: 'Failed to decline connection request. Please try again.' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancel = async (requestId: string) => {
    setProcessingId(requestId);

    try {
      await cancelConnectionRequest(requestId);
      showToast({ type: 'info', title: 'Request withdrawn.' });
    } catch (error) {
      console.error('Error cancelling request:', error);
      showToast({ type: 'error', title: 'Failed to cancel connection request. Please try again.' });
    } finally {
      setProcessingId(null);
    }
  };

  if (loading || !pendingLoaded || !namesReady) return <PageLoader label="Loading requests…" />;

  const ago = (ts: number) => {
    const days = (Date.now() - ts) / 86400000;
    return days < 1 ? 'Today' : days < 7 ? 'This week' : 'A while ago';
  };
  const known = (v?: string) => (v && v.toLowerCase() !== 'n/a' && v !== 'Not Specified' ? v : '');
  const place = (u: any) => (u && u.showIskconCenter !== false ? known(u.iskconCenter) : '');

  const tabs = [
    { id: 'received', label: 'Received', count: pendingRequests.length },
    { id: 'sent', label: 'Sent', count: sentRequests.length },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-2xl animate-rise-in motion-reduce:animate-none">
      <div className="sticky top-0 z-20 border-b border-sandal-200/70 bg-sandal-50/90 backdrop-blur-xl" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex h-14 items-center gap-1 px-2">
          <button onClick={() => navigate('/community')} aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full text-maroon-900/80 transition hover:bg-sandal-200/70 active:scale-95" style={{ minHeight: 0 }}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[17px] font-semibold text-maroon-900">Connection requests</h1>
        </div>
      </div>

      <div className="px-4 pb-10 pt-4 sm:px-6">
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-sandal-200/60 p-1 sm:max-w-xs" role="tablist" aria-label="Requests">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors ${tab === t.id ? 'bg-white text-maroon-900 shadow-soft' : 'text-[#6B5D58] hover:text-maroon-900'}`}
            style={{ minHeight: 0 }}
          >
            {t.label}
            {t.count > 0 && (
              <span className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none tabular-nums transition-colors ${tab === t.id ? 'bg-brand-600 text-white' : 'bg-sandal-300/70 text-maroon-800'}`}>{t.count > 99 ? '99+' : t.count}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'received' ? (
        pendingRequests.length === 0 ? (
          <EmptyNote
            icon={Inbox}
            title="No requests right now"
            hint="When someone wants to connect, you will see them here. Meet more people to grow your circle."
            action={<button onClick={() => navigate('/community', { state: { view: 'explore' } })} className="btn-primary h-11 rounded-full px-6">Find people</button>}
          />
        ) : (
          <ul className="mt-4 space-y-3">
            {pendingRequests.map((request) => {
              const u = userDetails[request.fromUserId];
              const name = u?.userName || u?.displayName || 'Member';
              const temple = place(u);
              const busy = processingId === request.id;
              return (
                <li key={request.id} className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-sandal-200">
                  <div className="flex items-center gap-3">
                    <Avatar gender={u?.gender} name={name} className="h-12 w-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15.5px] font-semibold leading-tight text-maroon-900">{name}</p>
                      <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-[#6B5D58]">
                        {temple && <MapPin size={11} className="shrink-0" />}
                        <span className="truncate">{temple ? `${temple} · ` : ''}{ago(request.timestamp)}</span>
                      </p>
                    </div>
                  </div>
                  {request.message && <p className="mt-3 rounded-xl bg-sandal-50 px-3 py-2 text-sm italic leading-relaxed text-maroon-900/70 ring-1 ring-sandal-200/60">“{request.message}”</p>}
                  <div className="mt-3.5 flex gap-2">
                    <button onClick={() => handleAccept(request.id)} disabled={busy} className="btn-primary h-11 flex-1 rounded-full disabled:opacity-50" style={{ minHeight: 0 }}>
                      {busy ? <Loader size={16} className="animate-spin" /> : <Check size={16} />} Accept
                    </button>
                    <button onClick={() => handleReject(request.id)} disabled={busy} className="btn-secondary h-11 flex-1 rounded-full disabled:opacity-50" style={{ minHeight: 0 }}>
                      <X size={16} /> Decline
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : sentRequests.length === 0 ? (
        <EmptyNote
          icon={Send}
          title="Nothing sent yet"
          hint="Reach out to someone from your temple or nearby. A friendly hello goes a long way."
          action={<button onClick={() => navigate('/community', { state: { view: 'explore' } })} className="btn-primary h-11 rounded-full px-6">Find people</button>}
        />
      ) : (
        <ul className="mt-4 space-y-2.5">
          {sentRequests.map((request) => {
            const u = userDetails[request.toUserId];
            const name = u?.userName || u?.displayName || 'Member';
            const busy = processingId === request.id;
            return (
              <li key={request.id} className="flex items-center gap-3 rounded-3xl bg-white p-3.5 shadow-soft ring-1 ring-sandal-200">
                <Avatar gender={u?.gender} name={name} className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15.5px] font-semibold leading-tight text-maroon-900">{name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6B5D58]">
                    <Clock size={12} className="shrink-0" /> Awaiting reply · {ago(request.timestamp)}
                  </p>
                </div>
                <button onClick={() => handleCancel(request.id)} disabled={busy} className="btn-secondary btn-sm shrink-0 disabled:opacity-50">
                  {busy ? <Loader size={14} className="animate-spin" /> : 'Withdraw'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </div>
  );
};

export default ConnectionRequests;
