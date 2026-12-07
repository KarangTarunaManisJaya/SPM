import React from 'react';
import { Lock } from 'lucide-react';
import { PublicUser, SystemSettings } from '../../types/spm';
import { PublicPage } from './PublicHeader';
import { currentJakartaYear } from '../../lib/jakartaTime';

interface PublicFooterProps {
  settings: SystemSettings;
  currentUser: PublicUser | null;
  guestAllowedPages: PublicPage[];
  onNavigate: (page: PublicPage) => void;
  onOpenAuth: () => void;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({
  settings,
  currentUser,
  guestAllowedPages,
  onNavigate,
  onOpenAuth,
}) => {
  const isLocked = (page: PublicPage) => !currentUser && !guestAllowedPages.includes(page);

  const renderLink = (page: PublicPage, label: string) => (
    <li key={page}>
      <button
        type="button"
        onClick={() => onNavigate(page)}
        className="inline-flex items-center gap-1.5 hover:text-blue-900"
      >
        <span>{label}</span>
        {isLocked(page) && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
      </button>
    </li>
  );

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <h3 className="text-base font-bold text-slate-900">{settings.organizationName}</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
              Wadah resmi perjuangan kesejahteraan, perlindungan hukum ketenagakerjaan, serta kemitraan hubungan industrial yang konstruktif di sektor {settings.companySector}.
            </p>
            <div className="mt-4 space-y-1 text-xs text-slate-500">
              <p>{settings.secretariatAddress}</p>
              <p>
                Email: {settings.officialEmail} · Telepon: {settings.officialPhone}
              </p>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold tracking-wide text-slate-900">Navigasi Website</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {renderLink('beranda', 'Beranda')}
              {renderLink('tentang', 'Tentang SPM')}
              {renderLink('struktur', 'Struktur Organisasi')}
              {renderLink('departemen', '24 Departemen')}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold tracking-wide text-slate-900">Layanan & Informasi</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {renderLink('berita', 'Berita & Informasi')}
              {renderLink('agenda', 'Agenda Kegiatan')}
              {renderLink('ketenagakerjaan', 'Info Ketenagakerjaan')}
              {renderLink('kontak', 'Kontak Sekretariat')}
              <li>
                <button type="button" onClick={onOpenAuth} className="font-medium text-blue-900 hover:underline">
                  {currentUser ? 'Buka Portal Anggota' : 'Portal Login Anggota'}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {currentJakartaYear()} {settings.organizationName} · Periode Kepengurusan {settings.activePeriod}</p>
          <p>Terdaftar resmi berdasarkan UU No. 21 Tahun 2000 tentang Serikat Pekerja/Serikat Buruh</p>
        </div>
      </div>
    </footer>
  );
};
