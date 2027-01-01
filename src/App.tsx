import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './lib/api';
import type { PublicSitePayload, SectionKey } from './shared/types';
import { PublicHomeView } from './components/PublicHomeView';
import { ChatGateAndRoom } from './components/ChatGateAndRoom';
import { AdminAuthView } from './components/AdminAuthView';
import { AdminDashboard } from './components/AdminDashboard';

type AppView = 'home' | 'chat' | 'admin';

interface AppRoute {
  view: AppView;
  selectedSection: SectionKey | null;
}

const VALID_KEYS = new Set<SectionKey>([
  'niyat',
  'rakat',
  'surah',
  'meaning',
  'dua',
  'rules',
  'wudu',
  'contact',
]);

function parseRouteFromHash(hash: string): AppRoute {
  const clean = hash.replace(/^#/, '');
  if (clean === '/chat') return { view: 'chat', selectedSection: null };
  if (clean === '/admin') return { view: 'admin', selectedSection: null };
  if (clean.startsWith('/topic/')) {
    const raw = clean.slice('/topic/'.length);
    try {
      const key = decodeURIComponent(raw) as SectionKey;
      if (VALID_KEYS.has(key)) return { view: 'home', selectedSection: key };
    } catch {
      // fall through to home
    }
  }
  return { view: 'home', selectedSection: null };
}

function instantScrollTop(): void {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? parseRouteFromHash(window.location.hash)
      : { view: 'home', selectedSection: null }
  );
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

  useEffect(() => {

    const onChatExit = () => {

      const nextRoute = parseRouteFromHash(window.location.hash);

      if (route.view === "chat" && nextRoute.view !== "chat" && chatToken) {

        apiRequest("/api/chat/logout", { method: "POST" }, chatToken).catch(() => {});

        setChatToken(null);

        setChatUser(null);

      }

    };

    window.addEventListener("popstate", onChatExit);

    return () => window.removeEventListener("popstate", onChatExit);

  }, [route.view, chatToken]);


  // Browser / Android hardware Back & Forward support between Home, Detail, Chat and Admin
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromHash(window.location.hash));
      instantScrollTop();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const cleanHomeUrl = () => `${window.location.pathname}${window.location.search}`;

  const goHome = useCallback(() => {
    try {
      window.history.replaceState(null, '', cleanHomeUrl());
    } catch {
      // Fallback if replaceState is unavailable in a restricted context
    }
    setRoute({ view: 'home', selectedSection: null });
    instantScrollTop();
  }, []);

  const openSection = useCallback(
    (key: SectionKey) => {
      const nextHash = `#/topic/${key}`;
      const nextUrl = `${cleanHomeUrl()}${nextHash}`;
      try {
        if (route.view === 'home' && route.selectedSection === null) {
          window.history.pushState(null, '', nextUrl);
        } else {
          window.history.replaceState(null, '', nextUrl);
        }
      } catch {
        window.location.hash = nextHash;
      }
      setRoute({ view: 'home', selectedSection: key });
      instantScrollTop();
    },
    [route]
  );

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

  const exitChatToHome = useCallback(async () => {

    if (chatToken) {

      await apiRequest("/api/chat/logout", { method: "POST" }, chatToken).catch(() => {});

    }

    setChatToken(null);

    setChatUser(null);

    fetchSite();

    goHome();

  }, [chatToken, fetchSite, goHome]);


  const openChatView = useCallback(() => {
    fetchSite();
    try {
      window.history.pushState(null, '', `${cleanHomeUrl()}#/chat`);
    } catch {
      // ignore
    }
    setRoute({ view: 'chat', selectedSection: null });
    instantScrollTop();
  }, [fetchSite]);

  const openAdminView = useCallback(() => {
    fetchSite();
    try {
      window.history.pushState(null, '', `${cleanHomeUrl()}#/admin`);
    } catch {
      // ignore
    }
    setRoute({ view: 'admin', selectedSection: null });
    instantScrollTop();
  }, [fetchSite]);

  useEffect(() => {
    fetchSite();
  }, [fetchSite]);

  const handleAdminLogout = async () => {
    if (adminToken) {
      await apiRequest('/api/admin/auth/logout', { method: 'POST' }, adminToken).catch(() => {});
    }
    setAdminToken(null);
    setAdminEmail('');
    goHome();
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

  if (route.view === 'chat') {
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
          goHome();
        }}
      />
    );
  }

  if (route.view === 'admin') {
    if (!adminToken) {
      return (
        <AdminAuthView
          onAuthenticated={(token, email) => {
            setAdminToken(token);
            setAdminEmail(email);
          }}
          onBackHome={() => {
            fetchSite();
            goHome();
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
          goHome();
        }}
      />
    );
  }

  return (
    <PublicHomeView
      site={site}
      selectedSection={route.selectedSection}
      onSelectSection={openSection}
      onBackHome={exitChatToHome}
      onOpenChatGate={openChatView}
      onChatAuthenticated={(token, user) => {
        setChatToken(token);
        setChatUser(user);
        openChatView();
      }}
      onOpenAdmin={openAdminView}
    />
  );
}
