import { GoogleGenAI } from '@google/genai';
import { SpmDatabase, UserAccount } from '../src/types/spm.js';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

let cachedAi: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

function buildSpmKnowledgeContext(db: SpmDatabase, user: UserAccount): {
  contextText: string;
  matchedSources: string[];
} {
  const userDept = db.departments.find((d) => d.id === user.departmentId);
  const myDues = db.dues.filter((d) => d.userId === user.id);
  const solidarityEntries = db.financeEntries.filter(
    (f) =>
      f.category.toLowerCase().includes('solidaritas') ||
      f.category.toLowerCase().includes('iuran') ||
      f.description.toLowerCase().includes('santunan')
  );

  const docsSummary = db.documents
    .map(
      (doc) =>
        `- [${doc.category} | ${doc.version} | Diperbarui ${doc.updatedAt}] ${doc.title}\n  Ringkasan: ${doc.summary}\n  Kutipan: ${doc.contentPreview}`
    )
    .join('\n');

  const laborNews = db.news
    .slice(0, 12)
    .map(
      (n) =>
        `- [${n.category} | ${n.publishedAt}] ${n.title}\n  Ringkasan: ${n.summary}\n  Isi Pokok: ${n.content}`
    )
    .join('\n');

  const activeAnnouncements = db.announcements
    .filter((a) => a.active)
    .map((a) => `- [${a.priority.toUpperCase()} | ${a.publishedAt}] ${a.title}: ${a.content}`)
    .join('\n');

  const upcomingEvents = db.events
    .slice(0, 6)
    .map((e) => `- ${e.title} (${e.category}) — ${e.date} ${e.time} di ${e.location}`)
    .join('\n');

  const myDuesText =
    myDues.length > 0
      ? myDues
          .slice(0, 6)
          .map((d) => `  • ${d.period}: Rp ${d.amount.toLocaleString('id-ID')} (${d.method}) — Status: ${d.status}`)
          .join('\n')
      : '  • Belum ada catatan iuran terindividualisasi pada akun ini (potongan payroll mengikuti status keanggotaan aktif).';

  const solidarityText =
    solidarityEntries.length > 0
      ? solidarityEntries
          .map((f) => `  • [${f.date}] ${f.category}: ${f.description} (Rp ${f.amount.toLocaleString('id-ID')})`)
          .join('\n')
      : '';

  const contextText = `
=== IDENTITAS & PENGATURAN ORGANISASI ===
Nama Organisasi: ${db.settings.organizationName} (${db.settings.shortName})
Sektor: ${db.settings.companySector}
Periode Kepengurusan Aktif: ${db.settings.activePeriod}
Ketua Umum: ${db.settings.chairmanName}
Sekretariat: ${db.settings.secretariatAddress}
Email Resmi: ${db.settings.officialEmail} | Telepon/WA Resmi: ${db.settings.officialPhone}
Besaran Iuran Wajib Bulanan: Rp ${db.settings.monthlyDuesAmount.toLocaleString('id-ID')} per bulan (melalui Potong Gaji / Payroll atau Transfer Rekening Resmi SPM)

=== PROFIL ANGGOTA YANG BERTANYA ===
Nama: ${user.name} (${user.memberId})
Peran: ${user.role}
Departemen: ${userDept?.name || 'Umum'} (Koordinator: ${userDept?.coordinatorName || '-'}, Kontak: ${userDept?.coordinatorPhone || '-'}, Perwakilan: ${userDept?.representativeName || '-'})
Jabatan & Shift: ${user.positionTitle} · ${user.shift}
Catatan Iuran Anggota Ini:
${myDuesText}

=== PROSEDUR KLAIM IURAN, VERIFIKASI & DANA SOLIDARITAS ===
1. Pemotongan & Verifikasi Iuran: Iuran wajib anggota sebesar Rp ${db.settings.monthlyDuesAmount.toLocaleString('id-ID')}/bulan dipotong otomatis melalui payroll perusahaan atau transfer ke rekening resmi Bendahara SPM. Riwayat terverifikasi tampil di menu "Informasi Iuran" pada Portal Anggota. Jika terdapat selisih potong gaji atau keterlambatan pembaruan status, anggota dapat melampirkan slip gaji melalui menu "Aspirasi dan Pengaduan" (kategori Lainnya/Upah) atau "Konsultasi dan Bantuan" ke Bendahara.
2. Klaim Santunan Dana Solidaritas Sosial (Rawat Inap, Duka, Musibah):
   - Berlaku bagi anggota berstatus aktif dengan iuran berjalan lancar.
   - Langkah pengajuan: (a) Siapkan KTA Digital (tersedia di menu "Kartu Anggota Digital"), surat keterangan rawat inap/dokumen pendukung resmi, serta informasi rekening; (b) Sampaikan pengajuan melalui Koordinator Departemen (${userDept?.coordinatorName || 'Koordinator Departemen'}) atau langsung buka tiket di menu "Konsultasi dan Bantuan" dengan topik "Klaim Santunan Solidaritas"; (c) Pengurus Bidang Kesejahteraan & Bendahara memverifikasi kelengkapan berkas dan mencairkan santunan sesuai ketentuan AD/ART.
3. Referensi Realisasi Kas & Santunan Terbaru:
${solidarityText}

=== DOKUMEN RESMI (AD/ART, PKB, FORMULIR ADVOKASI, NOTULEN) ===
${docsSummary}

=== INFORMASI KETENAGAKERJAAN, BERITA & REGULASI ===
${laborNews}

=== PENGUMUMAN AKTIF ===
${activeAnnouncements || '- Tidak ada pengumuman khusus.'}

=== AGENDA KEGIATAN TERDEKAT ===
${upcomingEvents}
`.trim();

  const matchedSources = ['Basis Data Pengetahuan SPM', 'AD/ART & PKB', 'Data Iuran & Keanggotaan'];
  return { contextText, matchedSources };
}

export async function askSpmAssistant(
  db: SpmDatabase,
  user: UserAccount,
  message: string,
  history: ChatTurn[]
): Promise<{ reply: string; sources: string[] }> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'Kunci API Gemini belum dikonfigurasi pada server. Periksa panel Settings > Secrets untuk mengaktifkan GEMINI_API_KEY.'
    );
  }

  const { contextText, matchedSources } = buildSpmKnowledgeContext(db, user);

  const systemInstruction = `Anda adalah Asisten Pengetahuan Resmi ${db.settings.organizationName} (SPM Farmasi) di dalam Portal Anggota.
Tugas utama Anda adalah menjawab pertanyaan anggota secara akurat, ramah, tegas, dan terstruktur mengenai:
1. Anggaran Dasar dan Anggaran Rumah Tangga (AD/ART) SPM Farmasi.
2. Prosedur iuran wajib bulanan, verifikasi payroll, serta klaim santunan dana solidaritas sosial (rawat inap, duka, advokasi).
3. Informasi ketenagakerjaan, isi Perjanjian Kerja Bersama (PKB), aturan waktu kerja/shift dan lembur (PP No. 35 Tahun 2021 / UU Ketenagakerjaan), serta K3 industri farmasi.
4. Layanan Portal Anggota (Kartu Anggota Digital, Aspirasi & Pengaduan, Konsultasi & Bantuan, Voting, Kegiatan).

Aturan Jawaban:
- Gunakan Bahasa Indonesia yang formal, jelas, hangat, dan mudah dipahami pekerja pabrik maupun kantor.
- Berikan jawaban ringkas namun lengkap (maksimal sekitar 3–5 paragraf pendek atau poin bernomor yang mudah dipindai).
- Selalu prioritaskan fakta dari BASIS DATA PENGETAHUAN SPM di bawah ini. Jika ada detail pasal spesifik yang tidak tercantum di ringkasan basis data, sampaikan secara jujur bagian mana yang tercatat dan arahkan anggota untuk membaca naskah lengkap di menu "Dokumen Anggota" atau berkonsultasi ke Pengurus melalui menu "Konsultasi dan Bantuan".
- Sebutkan nama/departemen anggota secara natural bila relevan (misalnya saat merujuk koordinator departemen atau status iuran).

BASIS DATA PENGETAHUAN SPM:
${contextText}`;

  const safeHistory = (history || [])
    .slice(-10)
    .filter((h) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim().length > 0)
    .map((h) => ({
      role: h.role,
      parts: [{ text: h.text.trim() }],
    }));

  const contents = [
    ...safeHistory,
    {
      role: 'user' as const,
      parts: [{ text: message.trim() }],
    },
  ];

  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await getAiClient().models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        throw new Error('Asisten AI tidak mengembalikan teks jawaban.');
      }

      return { reply, sources: matchedSources };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts && (msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE'))) {
        await new Promise((r) => setTimeout(r, attempt * 800));
        continue;
      }
      break;
    }
  }

  const errMsg = lastError instanceof Error ? lastError.message : 'Gagal menghubungi layanan AI Gemini.';
  if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
    throw new Error('Kunci API Gemini tidak valid atau belum memiliki izin. Periksa pengaturan di panel Settings > Secrets.');
  }
  if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
    throw new Error('Batas kuota permintaan AI sementara tercapai. Silakan coba beberapa saat lagi atau periksa kuota kunci API di Settings > Secrets.');
  }
  if (errMsg.includes('503') || errMsg.includes('UNAVAILABLE')) {
    throw new Error('Layanan AI sedang mengalami kepadatan permintaan sementara (503). Silakan kirim ulang pertanyaan Anda beberapa saat lagi.');
  }
  throw new Error(`Asisten AI sedang mengalami kendala: ${errMsg}`);
}
