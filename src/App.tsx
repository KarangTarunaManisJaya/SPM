import { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { api, getStoredToken, hasConfiguredApiBase, PublicOverviewResponse, setStoredToken } from './lib/api';
import { resolveBrandLogoUrl } from './lib/brandLogo';
import { subscribeRealtimeUpdates } from './lib/realtime';
import { NewsArticle, PublicUser, UnionEvent } from './types/spm';
import { PublicHeader, PublicPage } from './components/public/PublicHeader';
import { PublicFooter } from './components/public/PublicFooter';
import { HomePage } from './components/public/HomePage';
import { AboutPage } from './components/public/AboutPage';
import { OrganizationPage } from './components/public/OrganizationPage';
import { DepartmentsPage } from './components/public/DepartmentsPage';
import { NewsAndLaborPage } from './components/public/NewsAndLaborPage';
import { EventsPage } from './components/public/EventsPage';
import { ContactPage } from './components/public/ContactPage';
import { AuthModal } from './components/AuthModal';
import { FirstEntryLoginGate } from './components/auth/FirstEntryLoginGate';
import { PortalSidebarApp } from './components/portal/PortalSidebarApp';
import { AdminSidebarApp } from './components/admin/AdminSidebarApp';

const GUEST_SESSION_KEY = 'spm_guest_mode';

const PUBLIC_REALTIME_SCOPES = [
  'settings',
  'officers',
  'departments',
  'news',
  'events',
  'announcements',
  'aspirations',
  'documents',
  'pkbPeriods',
  'complaints',
  'users',
] as const;

type AppArea = 'public' | 'portal' | 'admin';

const PAGE_LABELS: Record<PublicPage, string> = {
  beranda: 'Beranda',
  tentang: 'Tentang SPM',
  struktur: 'Struktur Organisasi',
  departemen: 'Departemen',
  berita: 'Berita dan Informasi',
  agenda: 'Agenda Kegiatan',
  ketenagakerjaan: 'Informasi Ketenagakerjaan',
  kontak: 'Kontak dan Hubungi Kami',
};

const VALID_PUBLIC_PAGES: PublicPage[] = [
  'beranda',
  'tentang',
  'struktur',
  'departemen',
  'berita',
  'agenda',
  'ketenagakerjaan',
  'kontak',
];

function getInitialPageFromUrl(): PublicPage | null {
  try {
    const param = new URLSearchParams(window.location.search).get('page');
    if (param && VALID_PUBLIC_PAGES.includes(param as PublicPage)) {
      return param as PublicPage;
    }
  } catch {
    // ignore URL parsing errors
  }
  return null;
}

export default function App() {
  const initialUrlPage = getInitialPageFromUrl();
  const [area, setArea] = useState<AppArea>('public');
  const [publicPage, setPublicPage] = useState<PublicPage>(initialUrlPage || 'beranda');
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [guestAccepted, setGuestAccepted] = useState<boolean>(() => {
    if (initialUrlPage) return true;
    try {
      return sessionStorage.getItem(GUEST_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [authOpen, setAuthOpen] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    const brandShort = overview?.settings?.shortName?.trim() || 'SPM Farmasi';
    const brandFull = overview?.settings?.organizationName?.trim() || 'Serikat Pekerja Mandiri Farmasi';
    const resolvedTitle =
      area === 'admin'
        ? `Panel Pengurus & Admin — ${brandShort}`
        : area === 'portal'
          ? `Portal Anggota — ${brandShort}`
          : publicPage === 'beranda'
            ? `${brandShort} — ${brandFull}`
            : `${PAGE_LABELS[publicPage]} — ${brandShort}`;

    document.title = resolvedTitle;

    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute('content', canonicalUrl);

    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute('content', resolvedTitle);

    const twTitleEl = document.querySelector('meta[name="twitter:title"]');
    if (twTitleEl) twTitleEl.setAttribute('content', resolvedTitle);
  }, [area, publicPage, overview?.settings?.shortName, overview?.settings?.organizationName]);

  const loadPublicOverview = useCallback(async () => {
    const data = await api.getPublicOverview();
    setOverview(data);
    setLoadError('');
  }, []);

  const initLoad = async () => {
    setLoading(true);
    setLoadError('');
    try {
      if (getStoredToken()) {
        const me = await api.me().catch(() => null);
        if (me) setCurrentUser(me.user);
        else setStoredToken(null);
      }
      await loadPublicOverview();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal terhubung ke server SPM Farmasi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    initLoad();
  }, []);

  const isStaticOverview = Boolean(overview?.staticMode);
  const hasOverview = Boolean(overview);
  const hasApiBase = hasConfiguredApiBase();

  useEffect(() => {
    if (!hasOverview || (isStaticOverview && !hasApiBase)) return;
    return subscribeRealtimeUpdates({
      enabled: true,
      syncOnHello: isStaticOverview,
      scopes: PUBLIC_REALTIME_SCOPES,
      onUpdate: (changedScopes) => {
        loadPublicOverview().catch(() => {});
        if (
          getStoredToken() &&
          (changedScopes.includes('*') || changedScopes.includes('users'))
        ) {
          api
            .me()
            .then((me) => setCurrentUser(me.user))
            .catch(() => {
              setStoredToken(null);
              setCurrentUser(null);
              setArea('public');
            });
        }
      },
    });
  }, [hasApiBase, hasOverview, isStaticOverview, loadPublicOverview]);

  const handleNavigatePublic = (page: PublicPage) => {
    setPublicPage(page);
    setSelectedArticle(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccess = (user: PublicUser) => {
    try {
      sessionStorage.removeItem(GUEST_SESSION_KEY);
    } catch {
      // ignore storage failure
    }
    setGuestAccepted(false);
    setCurrentUser(user);
    setAuthOpen(false);
    loadPublicOverview().catch(() => {});
    if (user.role === 'admin' || user.role === 'pengurus') {
      setArea('admin');
    } else {
      setArea('portal');
    }
  };

  const handleContinueAsGuest = () => {
    try {
      sessionStorage.setItem(GUEST_SESSION_KEY, '1');
    } catch {
      // ignore storage failure
    }
    setGuestAccepted(true);
    setArea('public');
    setPublicPage('beranda');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReturnToLoginGate = () => {
    try {
      sessionStorage.removeItem(GUEST_SESSION_KEY);
    } catch {
      // ignore storage failure
    }
    setGuestAccepted(false);
    setAuthOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    try {
      sessionStorage.removeItem(GUEST_SESSION_KEY);
    } catch {
      // ignore storage failure
    }
    setGuestAccepted(false);
    setCurrentUser(null);
    setArea('public');
    setPublicPage('beranda');
    loadPublicOverview().catch(() => {});
  };

  const handleEventUpdated = (updated: UnionEvent) => {
    if (!overview) return;
    setOverview({
      ...overview,
      events: overview.events.map((e) => (e.id === updated.id ? updated : e)),
    });
  };

  useEffect(() => {
    const resolvedLogo = resolveBrandLogoUrl(overview?.settings?.logoUrl);
    const faviconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (faviconEl) {
      faviconEl.href = resolvedLogo;
    }
  }, [overview?.settings?.logoUrl]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <p className="text-base font-bold text-slate-900">SPM Farmasi</p>
          <p className="mt-1 text-xs text-slate-500">Memuat Sistem Informasi Serikat Pekerja...</p>
        </div>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-xs">
          <p className="text-sm font-semibold text-red-700">
            {loadError || 'Gagal memuat data awal dari server.'}
          </p>
          <button
            type="button"
            onClick={initLoad}
            className="mt-4 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    );
  }

  const guestAllowedPages: PublicPage[] = overview.settings.guestAllowedPages || [
    'beranda',
    'tentang',
    'berita',
    'kontak',
  ];
  const isGuest = !currentUser;
  const isRestrictedForGuest = isGuest && !guestAllowedPages.includes(publicPage);

  if (!currentUser && !guestAccepted) {
    return (
      <FirstEntryLoginGate
        settings={overview.settings}
        departments={overview.departments}
        guestAllowedPages={guestAllowedPages}
        pageLabels={PAGE_LABELS}
        onAuthSuccess={handleAuthSuccess}
        onContinueAsGuest={handleContinueAsGuest}
      />
    );
  }

  if (area === 'portal' && currentUser) {
    return (
      <PortalSidebarApp
        onBackToPublic={() => {
          loadPublicOverview().catch(() => {});
          setArea('public');
        }}
        onOpenAdmin={() => setArea('admin')}
        onLogout={handleLogout}
      />
    );
  }

  if (area === 'admin' && currentUser && (currentUser.role === 'pengurus' || currentUser.role === 'admin')) {
    return (
      <AdminSidebarApp
        currentUser={currentUser}
        onBackToPublic={() => {
          loadPublicOverview().catch(() => {});
          setArea('public');
        }}
        onOpenPortal={() => setArea('portal')}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader
        activePage={publicPage}
        onNavigate={handleNavigatePublic}
        currentUser={currentUser}
        guestAllowedPages={guestAllowedPages}
        settings={overview.settings}
        onOpenAuth={() => setAuthOpen(true)}
        onOpenPortal={() => setArea('portal')}
        onOpenAdmin={() => setArea('admin')}
      />

      {isGuest && (
        <div className="border-b border-slate-200 bg-slate-100/90 px-6 py-2.5 text-xs text-slate-700">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <p className="leading-relaxed">
              <span className="font-semibold text-slate-900">Mode Tamu (Akses Terbatas):</span>{' '}
              Pengunjung tanpa login hanya dapat mengakses halaman ({guestAllowedPages.map((p) => PAGE_LABELS[p]).join(', ')}).
            </p>
            <div className="flex items-center gap-4 whitespace-nowrap shrink-0">
              <button
                type="button"
                onClick={handleReturnToLoginGate}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
              >
                Halaman Login
              </button>
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="font-semibold text-blue-900 hover:underline"
              >
                Login Anggota SPM &rarr;
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {isRestrictedForGuest ? (
          <div className="mx-auto max-w-3xl px-6 py-16">
            <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-900">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="text-xs font-semibold text-blue-900">Akses Khusus Anggota SPM · Mode Tamu</p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    Halaman &ldquo;{PAGE_LABELS[publicPage]}&rdquo; Memerlukan Login Anggota
                  </h1>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    Semua anggota SPM wajib login terlebih dahulu untuk mengakses data organisasi, departemen, agenda, dan informasi ketenagakerjaan internal. Pengunjung yang belum login berstatus <strong>Tamu</strong> dan hanya dapat melihat halaman yang dipilih Administrator.
                  </p>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setAuthOpen(true)}
                      className="rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950"
                    >
                      Login Anggota SPM
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigatePublic('beranda')}
                      className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      Kembali ke Beranda
                    </button>
                  </div>

                  <div className="mt-8 border-t border-slate-200 pt-5">
                    <p className="text-xs font-semibold text-slate-500">Halaman yang terbuka untuk Tamu saat ini:</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {guestAllowedPages.map((allowed) => (
                        <button
                          key={allowed}
                          type="button"
                          onClick={() => handleNavigatePublic(allowed)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-900 hover:text-blue-900"
                        >
                          {PAGE_LABELS[allowed]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {publicPage === 'beranda' && (
              <HomePage
                data={overview}
                currentUser={currentUser}
                onNavigate={handleNavigatePublic}
                onOpenAuth={() => setAuthOpen(true)}
                onOpenPortal={() => setArea(currentUser?.role === 'anggota' ? 'portal' : 'admin')}
                onSelectNews={(article) => {
                  setPublicPage('berita');
                  setSelectedArticle(article);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {publicPage === 'tentang' && (
              <AboutPage settings={overview.settings} publicDocuments={overview.publicDocuments} />
            )}

            {publicPage === 'struktur' && (
              <OrganizationPage
                officers={overview.officers}
                activePeriod={overview.settings.activePeriod}
              />
            )}

            {publicPage === 'departemen' && (
              <DepartmentsPage
                departments={overview.departments}
                publicAspirations={overview.publicAspirations}
                onOpenAuth={() => (currentUser ? setArea('portal') : setAuthOpen(true))}
              />
            )}

            {(publicPage === 'berita' || publicPage === 'ketenagakerjaan') && (
              <NewsAndLaborPage
                mode={publicPage}
                news={overview.news}
                pkbPeriods={overview.pkbPeriods || []}
                currentUser={currentUser}
                selectedArticle={selectedArticle}
                onSelectArticle={setSelectedArticle}
                onSwitchMode={(m) => handleNavigatePublic(m)}
                onOpenAuth={() => setAuthOpen(true)}
                onOpenPortal={() => setArea(currentUser?.role === 'anggota' ? 'portal' : 'admin')}
              />
            )}

            {publicPage === 'agenda' && (
              <EventsPage
                events={overview.events}
                currentUser={currentUser}
                onEventUpdated={handleEventUpdated}
                onOpenAuth={() => setAuthOpen(true)}
              />
            )}

            {publicPage === 'kontak' && (
              <ContactPage settings={overview.settings} departments={overview.departments} />
            )}
          </>
        )}
      </main>

      <PublicFooter
        settings={overview.settings}
        currentUser={currentUser}
        guestAllowedPages={guestAllowedPages}
        onNavigate={handleNavigatePublic}
        onOpenAuth={() => (currentUser ? setArea(currentUser.role === 'anggota' ? 'portal' : 'admin') : setAuthOpen(true))}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        departments={overview.departments}
        registrationOpen={overview.settings.registrationOpen}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
