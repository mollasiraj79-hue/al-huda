import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './lib/api';
import type { PublicSitePayload } from './shared/types';
import { PublicHomeView } from './components/PublicHomeView';
import { ChatGateAndRoom } from './components/ChatGateAndRoom';
import { AdminAuthView } from './components/AdminAuthView';
import { AdminDashboard } from './components/AdminDashboard';

type AppView = 'home' | 'chat' | 'admin';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [site, setSite] = useState<PublicSitePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tokens held strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>('');

  const [chatToken, setChatToken] = useState<string | null>(null);
  const [chatUser, setChatUser] = useState<{
    userId: string;
    sessionId: string;
    displayName: string;
  } | null>(null);

  const fetchSite = useCallback(async () => {
    try {
      const data = await apiRequest<PublicSitePayload>('/api/public/site');
      setSite(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ওয়েবসাইটের তথ্য লোড করতে সমস্যা হয়েছে।'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSite();
  }, [fetchSite]);

  const handleOpenChatGate = () => {
    fetchSite();
    setView('chat');
    window.scrollTo({ top: 0 });
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      await apiRequest('/api/admin/auth/logout', { method: 'POST' }, adminToken).catch(() => {});
    }
    setAdminToken(null);
    setAdminEmail('');
    setView('home');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-latin-display text-3xl font-semibold tracking-wider text-[#0F3D2E]">
            AL-HUDA
          </p>
          <p className="text-sm text-[#5C5850]">লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (loadError || !site) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6">
        <div className="max-w-md bg-white border border-[#E4DED2] rounded-lg p-8 text-center space-y-4">
          <h1 className="font-bn-serif text-xl font-semibold text-[#181816]">
            সংযোগে সমস্যা হয়েছে
          </h1>
          <p className="text-sm text-[#5C5850]">{loadError || 'ডেটা লোড করা যায়নি।'}</p>
          <button
            type="button"
            onClick={fetchSite}
            className="px-5 py-2.5 rounded-md bg-[#0F3D2E] text-white text-sm font-semibold cursor-pointer"
          >
            পুনরায় চেষ্টা করুন
          </button>
        </div>
      </div>
    );
  }

  if (view === 'chat') {
    return (
      <ChatGateAndRoom
        chatStatus={site.chatStatus}
        chatToken={chatToken}
        chatUser={chatUser}
        onAuthenticated={(token, user) => {
          setChatToken(token);
          setChatUser(user);
        }}
        onSessionCleared={() => {
          setChatToken(null);
          setChatUser(null);
          fetchSite();
        }}
        onBackHome={() => {
          fetchSite();
          setView('home');
        }}
      />
    );
  }

  if (view === 'admin') {
    if (!adminToken) {
      return (
        <AdminAuthView
          onAuthenticated={(token, email) => {
            setAdminToken(token);
            setAdminEmail(email);
          }}
          onBackHome={() => {
            fetchSite();
            setView('home');
          }}
        />
      );
    }

    return (
      <AdminDashboard
        adminToken={adminToken}
        adminEmail={adminEmail}
        onSiteUpdated={fetchSite}
        onLogout={handleAdminLogout}
        onBackHome={() => {
          fetchSite();
          setView('home');
        }}
      />
    );
  }

  return (
    <PublicHomeView
      site={site}
      onOpenChatGate={handleOpenChatGate}
      onOpenAdmin={() => {
        setView('admin');
        window.scrollTo({ top: 0 });
      }}
    />
  );
}
