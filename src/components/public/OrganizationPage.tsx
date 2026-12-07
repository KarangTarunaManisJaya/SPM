import React, { useEffect, useState } from 'react';
import { Mail, User } from 'lucide-react';
import { OrgOfficer } from '../../types/spm';
import { safeImageUrl } from '../../lib/assetUrl';

interface OrganizationPageProps {
  officers: OrgOfficer[];
  activePeriod: string;
}

export const OrganizationPage: React.FC<OrganizationPageProps> = ({ officers, activePeriod }) => {
  const periods = Array.from(new Set(officers.map((o) => o.period)));
  const [selectedPeriod, setSelectedPeriod] = useState<string>(activePeriod || periods[0] || '2024–2027');

  useEffect(() => {
    if (periods.length > 0 && !periods.includes(selectedPeriod)) {
      setSelectedPeriod(periods.includes(activePeriod) ? activePeriod : periods[0]);
    }
  }, [periods, activePeriod, selectedPeriod]);

  const periodOfficers = officers
    .filter((o) => o.period === selectedPeriod)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const ketua = periodOfficers.find((o) => o.position === 'Ketua');
  const wakilKetua = periodOfficers.find((o) => o.position === 'Wakil Ketua');
  const sekretarisGroup = periodOfficers.filter((o) => o.position === 'Sekretaris' || o.position === 'Wakil Sekretaris');
  const bendaharaGroup = periodOfficers.filter((o) => o.position === 'Bendahara' || o.position === 'Wakil Bendahara');
  const bidangGroup = periodOfficers.filter((o) => o.position === 'Kepala Bidang' || o.position === 'Anggota Pengurus');

  return (
    <div className="mx-auto max-w-7xl space-y-14 px-6 py-12">
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-blue-900">Tata Kelola Kepemimpinan</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Struktur Organisasi Pengurus
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Susunan pengurus harian, kepala bidang, dan riwayat masa jabatan kepengurusan Serikat Pekerja Mandiri Farmasi.
          </p>
        </div>

        {/* Riwayat Kepengurusan Switcher */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
          {periods.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setSelectedPeriod(p)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedPeriod === p
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Periode {p}
            </button>
          ))}
        </div>
      </div>

      {/* Bagan Struktur Organisasi Visual */}
      <section className="rounded-xl border border-slate-200 bg-white p-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Bagan Struktur Organisasi</h2>
            <p className="text-xs text-slate-500">Masa Bakti {selectedPeriod}</p>
          </div>
          <span className="text-xs font-medium text-slate-600">
            Musyawarah Anggota (Pemegang Kedaulatan Tertinggi)
          </span>
        </div>

        <div className="flex flex-col items-center space-y-6">
          {/* Top Tier: Ketua & Wakil */}
          <div className="grid w-full max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
            {ketua && (
              <div className="rounded-lg border border-blue-900 bg-blue-900 p-4 text-white">
                <p className="text-xs font-medium text-blue-200">{ketua.position}</p>
                <p className="mt-1 text-base font-bold">{ketua.name}</p>
              </div>
            )}
            {wakilKetua ? (
              <div className="rounded-lg border border-slate-300 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">{wakilKetua.position}</p>
                <p className="mt-1 text-base font-bold text-slate-900">{wakilKetua.name}</p>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-400">
                Arsip Kepengurusan
              </div>
            )}
          </div>

          <div className="h-6 w-px bg-slate-300" />

          {/* Second Tier: Sekretaris & Bendahara */}
          <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-blue-900">Jajaran Kesekretariatan</p>
              <div className="mt-3 space-y-2">
                {sekretarisGroup.map((o) => (
                  <div key={o.id} className="flex items-center justify-between border-b border-slate-200 pb-2 last:border-b-0 last:pb-0">
                    <span className="text-xs text-slate-500">{o.position}</span>
                    <span className="text-sm font-semibold text-slate-900">{o.name}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-blue-900">Jajaran Kebendaharaan</p>
              <div className="mt-3 space-y-2">
                {bendaharaGroup.length > 0 ? (
                  bendaharaGroup.map((o) => (
                    <div key={o.id} className="flex items-center justify-between border-b border-slate-200 pb-2 last:border-b-0 last:pb-0">
                      <span className="text-xs text-slate-500">{o.position}</span>
                      <span className="text-sm font-semibold text-slate-900">{o.name}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">Tercatat pada buku arsip periode {selectedPeriod}.</p>
                )}
              </div>
            </div>
          </div>

          {bidangGroup.length > 0 && (
            <>
              <div className="h-6 w-px bg-slate-300" />
              <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-3">
                {bidangGroup.map((o) => (
                  <div key={o.id} className="rounded-lg border border-slate-200 bg-white p-4">
                    <p className="text-xs font-medium text-blue-900">{o.position}</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">{o.name}</p>
                    {o.division && <p className="mt-0.5 text-xs text-slate-500">{o.division}</p>}
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="h-6 w-px bg-slate-300" />
          <div className="w-full rounded-lg border border-slate-200 bg-slate-900 px-6 py-3.5 text-center text-xs font-medium text-slate-200">
            24 Koordinator & Perwakilan Departemen Perusahaan Farmasi
          </div>
        </div>
      </section>

      {/* Detail Profil & Tanggung Jawab Pengurus */}
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Profil & Deskripsi Tanggung Jawab Pengurus</h2>
          <p className="mt-1 text-sm text-slate-600">
            Setiap pengurus memiliki mandat kerja dan jalur kontak resmi selama masa jabatan {selectedPeriod}.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {periodOfficers.map((officer) => (
            <div key={officer.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
              <div>
                <div className="flex items-start gap-4">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center">
                    {safeImageUrl(officer.photoUrl) ? (
                      <img
                        src={safeImageUrl(officer.photoUrl)}
                        alt={officer.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-[50%_22%]"
                      />
                    ) : (
                      <User className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-blue-900">
                      {officer.position} · {officer.period}
                    </p>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900">{officer.name}</h3>
                    {officer.division && (
                      <p className="mt-0.5 text-xs text-slate-500">{officer.division}</p>
                    )}
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-600">
                  {officer.responsibilities}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                <span>{officer.email}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
