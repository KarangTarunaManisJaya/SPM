import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {createSeedDatabase} from './server/seedData.ts';
import type {PublicPageKey} from './src/types/spm.ts';

function resolveViteBase(): string {
  const raw = (process.env.VITE_BASE_PATH || '/').trim();
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

export default defineConfig(() => {
  return {
    base: resolveViteBase(),
    build: {
      chunkSizeWarningLimit: 1200,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/jspdf') || id.includes('node_modules/html2canvas')) {
              return 'vendor-pdf';
            }
            if (id.includes('node_modules/recharts')) {
              return 'vendor-charts';
            }
            if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion')) {
              return 'vendor-motion';
            }
            return undefined;
          },
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/, generates GitHub Pages SPA fallback (404.html, .nojekyll),
      // and writes public-only static-overview.json for static hosting fallbacks.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          if (fs.existsSync(distDir)) {
            const indexHtml = path.join(distDir, 'index.html');
            const notFoundHtml = path.join(distDir, '404.html');
            if (fs.existsSync(indexHtml)) {
              fs.copyFileSync(indexHtml, notFoundHtml);
            }
            fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf-8');

            const seed = createSeedDatabase();
            const allowed = new Set<PublicPageKey>(
              seed.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak'],
            );
            const totalMembers = seed.departments.reduce(
              (acc, d) => acc + (d.active ? d.baseMemberCount : 0),
              0,
            );
            const activeDeptCount = seed.departments.filter((d) => d.active).length;

            const staticOverview = {
              isAuthenticated: false,
              staticMode: true,
              settings: seed.settings,
              stats: {
                totalMembers,
                activeDepartments: activeDeptCount,
                totalDepartments: seed.departments.length,
                activeOfficers: seed.officers.filter((o) => o.isCurrent).length,
                resolvedCases: seed.complaints.filter((c) => c.status === 'Selesai').length,
                bipartitYear: seed.settings.bipartitActiveYear || new Date().getFullYear(),
                bipartitTotalCases: seed.complaints.length,
                bipartitYearlyHistory: [],
              },
              officers: allowed.has('struktur') ? seed.officers : [],
              departments: allowed.has('departemen')
                ? seed.departments
                : seed.departments.map((d) => ({
                    id: d.id,
                    code: d.code,
                    name: d.name,
                    active: d.active,
                    category: d.category,
                    coordinatorName: '',
                    coordinatorPhone: '',
                    representativeName: '',
                    baseMemberCount: 0,
                    description: '',
                    workPrograms: [],
                    laborIssuesSummary: '',
                  })),
              news: allowed.has('berita') ? seed.news.filter((n) => n.status !== 'draft') : [],
              events: allowed.has('agenda') ? seed.events : [],
              announcements: seed.announcements.filter((a) => a.active),
              publicAspirations: allowed.has('departemen')
                ? seed.aspirations.map((a) => ({
                    id: a.id,
                    departmentId: a.departmentId,
                    departmentName: a.departmentName,
                    title: a.title,
                    content: a.content,
                    createdAt: a.createdAt,
                    status: a.status,
                    officialResponse: a.officialResponse,
                    authorName: a.isAnonymous ? 'Anggota (Anonim)' : a.authorName,
                  }))
                : [],
              publicDocuments: allowed.has('tentang')
                ? seed.documents.filter((d) => !d.memberOnly)
                : [],
              pkbPeriods: allowed.has('ketenagakerjaan')
                ? (seed.pkbPeriods || []).map((period) => {
                    const sortedPages = Array.isArray(period.pages)
                      ? [...period.pages].sort((a, b) => a.pageNumber - b.pageNumber)
                      : [];
                    const guestPages = sortedPages
                      .filter((pg, idx) => (pg.pageNumber ?? idx + 1) <= 4)
                      .slice(0, 4);
                    return {
                      ...period,
                      pages: guestPages,
                      totalPages: sortedPages.length,
                      guestPreviewOnly: sortedPages.length > guestPages.length,
                      memberOnlyDocument: true,
                      attachmentUrl: undefined,
                      attachmentName: undefined,
                    };
                  })
                : [],
            };

            fs.writeFileSync(
              path.join(distDir, 'static-overview.json'),
              JSON.stringify(staticOverview),
              'utf-8',
            );
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
