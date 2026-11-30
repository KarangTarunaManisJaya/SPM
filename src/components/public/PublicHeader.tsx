import React, { useState } from 'react';
import { ChevronDown, Lock, Menu, X } from 'lucide-react';
import { PublicUser, SystemSettings } from '../../types/spm';
import { resolveBrandLogoUrl } from '../../lib/brandLogo';

export type PublicPage =
  | 'beranda'
  | 'tentang'
  | 'struktur'
  | 'departemen'
  | 'berita'
  | 'agenda'
  | 'ketenagakerjaan'
  | 'kontak';

interface PublicHeaderProps {
  activePage: PublicPage;
  onNavigate: (page: PublicPage) => void;
  currentUser: PublicUser | null;
  guestAllowedPages: PublicPage[];
  settings?: Pick<SystemSettings, 'shortName' | 'organizationName' | 'logoUrl'>;
  onOpenAuth: () => void;
  onOpenPortal: () => void;
  onOpenAdmin: () => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  activePage,
  onNavigate,
  currentUser,
  guestAllowedPages,
  settings,
  onOpenAuth,
  onOpenPortal,
  onOpenAdmin,
}) => {
  const [openDropdown, setOpenDropdown] = useState<'org' | 'info' | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isLocked = (page: PublicPage) => !currentUser && !guestAllowedPages.includes(page);

  const handleNav = (page: PublicPage) => {
    onNavigate(page);
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6">
        {/* Zone 1: Logo & Single-line Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('beranda')}
          className="flex items-center gap-2.5 text-left text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-blue-900 transition-colors"
        >
          <img
            src={resolveBrandLogoUrl(settings?.logoUrl)}
            alt={`Logo ${settings?.shortName || 'SPM Farmasi'}`}
            referrerPolicy="no-referrer"
            className="h-9 w-9 shrink-0 rounded-md object-contain"
          />
          <span>{settings?.shortName || 'SPM Farmasi'}</span>
        </button>

        {/* Zone 2: Clean single-line nav links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => handleNav('beranda')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              activePage === 'beranda'
                ? 'text-blue-900 underline underline-offset-8 decoration-2'
                : 'hover:text-slate-900'
            }`}
          >
            Beranda
          </button>

          <div
            className="relative"
            onMouseEnter={() => setOpenDropdown('org')}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              onClick={() => setOpenDropdown(openDropdown === 'org' ? null : 'org')}
              className={`flex items-center gap-1 whitespace-nowrap shrink-0 py-1 transition-colors ${
                activePage === 'tentang' || activePage === 'struktur'
                  ? 'text-blue-900 underline underline-offset-8 decoration-2'
                  : 'hover:text-slate-900'
              }`}
            >
              Organisasi
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {openDropdown === 'org' && (
              <div className="absolute left-0 top-full pt-2 w-60">
                <div className="rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => handleNav('tentang')}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                      activePage === 'tentang' ? 'bg-slate-100 font-semibold text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Tentang SPM</span>
                    {isLocked('tentang') && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('struktur')}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                      activePage === 'struktur' ? 'bg-slate-100 font-semibold text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Struktur Organisasi</span>
                    {isLocked('struktur') && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleNav('departemen')}
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 transition-colors ${
              activePage === 'departemen'
                ? 'text-blue-900 underline underline-offset-8 decoration-2'
                : 'hover:text-slate-900'
            }`}
          >
            <span>Departemen</span>
            {isLocked('departemen') && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
          </button>

          <div
            className="relative"
            onMouseEnter={() => setOpenDropdown('info')}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              onClick={() => setOpenDropdown(openDropdown === 'info' ? null : 'info')}
              className={`flex items-center gap-1 whitespace-nowrap shrink-0 py-1 transition-colors ${
                activePage === 'berita' || activePage === 'agenda' || activePage === 'ketenagakerjaan'
                  ? 'text-blue-900 underline underline-offset-8 decoration-2'
                  : 'hover:text-slate-900'
              }`}
            >
              Informasi & Agenda
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {openDropdown === 'info' && (
              <div className="absolute left-0 top-full pt-2 w-64">
                <div className="rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => handleNav('berita')}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                      activePage === 'berita' ? 'bg-slate-100 font-semibold text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Berita dan Informasi</span>
                    {isLocked('berita') && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('agenda')}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                      activePage === 'agenda' ? 'bg-slate-100 font-semibold text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Agenda Kegiatan</span>
                    {isLocked('agenda') && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('ketenagakerjaan')}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                      activePage === 'ketenagakerjaan' ? 'bg-slate-100 font-semibold text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Informasi Ketenagakerjaan</span>
                    {isLocked('ketenagakerjaan') && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleNav('kontak')}
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 transition-colors ${
              activePage === 'kontak'
                ? 'text-blue-900 underline underline-offset-8 decoration-2'
                : 'hover:text-slate-900'
            }`}
          >
            <span>Kontak</span>
            {isLocked('kontak') && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
          </button>
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <button
              type="button"
              onClick={() => {
                if (currentUser.role === 'admin' || currentUser.role === 'pengurus') {
                  onOpenAdmin();
                } else {
                  onOpenPortal();
                }
              }}
              className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap shrink-0"
            >
              {currentUser.role === 'anggota' ? 'Portal Anggota' : 'Buka Panel Kerja'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap shrink-0"
            >
              Login Anggota
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Menu Navigasi"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-6 py-4 lg:hidden">
          <div className="grid grid-cols-2 gap-2 text-sm font-medium text-slate-700">
            {(
              [
                ['beranda', 'Beranda'],
                ['tentang', 'Tentang SPM'],
                ['struktur', 'Struktur Organisasi'],
                ['departemen', 'Departemen'],
                ['berita', 'Berita & Informasi'],
                ['agenda', 'Agenda Kegiatan'],
                ['ketenagakerjaan', 'Info Ketenagakerjaan'],
                ['kontak', 'Kontak & Hubungi'],
              ] as [PublicPage, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleNav(key)}
                className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left ${
                  activePage === key ? 'bg-blue-50 font-semibold text-blue-900' : 'hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{label}</span>
                {isLocked(key) && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
              </button>
            ))}
          </div>
          {currentUser && (
            <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); onOpenPortal(); }}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800"
              >
                Portal Anggota
              </button>
              {(currentUser.role === 'pengurus' || currentUser.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => { setMobileMenuOpen(false); onOpenAdmin(); }}
                  className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                >
                  Panel Pengurus
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </header>
  );
};
