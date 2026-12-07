import {
  Content,
  FunctionDeclaration,
  GoogleGenAI,
  Part,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { SpmDatabase, UserAccount } from '../src/types/spm.js';
import { todayJakartaIso } from './bipartitHistory.js';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export type PortalShortcutTab =
  | 'dashboard'
  | 'profil'
  | 'kta'
  | 'keanggotaan'
  | 'aspirasi'
  | 'konsultasi'
  | 'voting'
  | 'forum'
  | 'kegiatan'
  | 'dokumen'
  | 'iuran'
  | 'notifikasi';

export interface SuggestedPortalAction {
  label: string;
  tab: PortalShortcutTab;
}

export interface AssistantProgressEvent {
  type: 'status';
  step: string;
}

export interface AssistantReplyPayload {
  reply: string;
  sources: string[];
  suggestedActions: SuggestedPortalAction[];
  followUpSuggestions: string[];
  checkedSteps: string[];
}

const VALID_PORTAL_TABS: PortalShortcutTab[] = [
  'dashboard',
  'profil',
  'kta',
  'keanggotaan',
  'aspirasi',
  'konsultasi',
  'voting',
  'forum',
  'kegiatan',
  'dokumen',
  'iuran',
  'notifikasi',
];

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

const getMemberLiveStatusDecl: FunctionDeclaration = {
  name: 'get_member_live_status',
  description:
    'Mengambil data langsung milik anggota yang sedang login: profil keanggotaan, koordinator departemen, riwayat iuran bulanan, status pengaduan advokasi, aspirasi, sesi konsultasi aktif, dan daftar e-voting yang belum diikuti.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      focus: {
        type: Type.STRING,
        description:
          'Opsional fokus pemeriksaan, mis. "semua", "iuran", "pengaduan", "aspirasi", "konsultasi", atau "voting".',
      },
    },
  },
};

const searchUnionKnowledgeDecl: FunctionDeclaration = {
  name: 'search_union_knowledge',
  description:
    'Mencari dan membaca isi dokumen resmi serikat (AD/ART, PKB, Peraturan Perusahaan, Notulen Rapat, Formulir Advokasi), berita/edukasi ketenagakerjaan, pengumuman/surat edaran aktif, serta referensi realisasi kas solidaritas sosial.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          'Kata kunci pencarian dalam Bahasa Indonesia (mis. "lembur", "santunan", "shift", "PKB", "AD/ART", "cuti", "SP", "iuran").',
      },
    },
    required: ['query'],
  },
};

const listEventsAndPollsDecl: FunctionDeclaration = {
  name: 'list_events_and_polls',
  description:
    'Melihat daftar agenda kegiatan organisasi (jadwal, format Tatap Muka/Online/Hybrid, kuota, narasumber, susunan acara, status pendaftaran anggota) serta daftar e-voting aktif beserta tenggat waktunya.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      topic: {
        type: Type.STRING,
        description: 'Opsional kata kunci saringan agenda atau voting.',
      },
    },
  },
};

const getOrganizationContactsDecl: FunctionDeclaration = {
  name: 'get_organization_contacts_and_depts',
  description:
    'Mengambil kontak sekretariat SPM, jajaran pengurus aktif (Ketua, Sekretaris, Bendahara, Kepala Bidang), serta daftar departemen beserta nama & nomor kontak koordinator departemen.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      departmentQuery: {
        type: Type.STRING,
        description: 'Opsional nama atau kode departemen yang ingin dicari.',
      },
    },
  },
};

const attachSolutionHelpersDecl: FunctionDeclaration = {
  name: 'attach_solution_helpers',
  description:
    'Menyematkan tombol navigasi cepat ke menu Portal Anggota yang paling relevan dan 2–3 ide pertanyaan lanjutan natural agar anggota mudah menindaklanjuti solusi.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      actions: {
        type: Type.ARRAY,
        description: 'Maksimal 2 tombol aksi menu portal yang paling membantu pengguna saat ini.',
        items: {
          type: Type.OBJECT,
          properties: {
            label: {
              type: Type.STRING,
              description: 'Label singkat tombol (maks. 4 kata), mis. "Cek Riwayat Iuran" atau "Ajukan Pengaduan".',
            },
            tab: {
              type: Type.STRING,
              description:
                'Salah satu tab portal: dashboard, profil, kta, keanggotaan, aspirasi, konsultasi, voting, forum, kegiatan, dokumen, iuran, notifikasi.',
            },
          },
          required: ['label', 'tab'],
        },
      },
      followUps: {
        type: Type.ARRAY,
        description: '2–3 pertanyaan lanjutan singkat yang mungkin ingin ditanyakan anggota berikutnya.',
        items: { type: Type.STRING },
      },
    },
  },
};

function tokenizeQuery(q: string): string[] {
  return q
    .toLowerCase()
    .split(/[^a-z0-9\u00c0-\u024f]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function scoreTextMatch(haystack: string, tokens: string[]): number {
  if (tokens.length === 0) return 1;
  const lower = haystack.toLowerCase();
  let score = 0;
  for (const t of tokens) {
    if (lower.includes(t)) score += 1;
  }
  return score;
}

function executeMemberLiveStatus(db: SpmDatabase, user: UserAccount, focus = 'semua') {
  const userDept = db.departments.find((d) => d.id === user.departmentId);
  const myDues = db.dues.filter((d) => d.userId === user.id);
  const myComplaints = db.complaints.filter((c) => c.userId === user.id);
  const myAspirations = db.aspirations.filter((a) => a.userId === user.id);
  const myConsultations = db.consultations.filter((c) => c.userId === user.id);
  const todayIso = todayJakartaIso();
  const unvotedActivePolls = db.polls
    .filter(
      (p) =>
        p.active &&
        (!p.deadline || p.deadline >= todayIso) &&
        (!p.targetDepartmentId ||
          p.targetDepartmentId === 'all' ||
          p.targetDepartmentId === user.departmentId) &&
        !p.votedUserIds.includes(user.id)
    )
    .map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category || 'Umum',
      deadline: p.deadline,
    }));

  const normalizedFocus = focus.toLowerCase();

  return {
    profil: {
      nama: user.name,
      nomorKta: user.memberId,
      peran: user.role,
      statusKeanggotaan: user.status,
      tanggalBergabung: user.joinDate,
      jabatan: user.positionTitle,
      shift: user.shift,
      departemen: userDept
        ? {
            nama: userDept.name,
            kode: userDept.code,
            koordinator: userDept.coordinatorName,
            kontakKoordinator: userDept.coordinatorPhone,
            perwakilan: userDept.representativeName,
          }
        : { nama: 'Umum' },
    },
    ...(normalizedFocus === 'semua' || normalizedFocus.includes('iuran')
      ? {
          iuranWajibBulanan: db.settings.monthlyDuesAmount,
          catatanIuran:
            myDues.length > 0
              ? myDues.slice(0, 8).map((d) => ({
                  periode: d.period,
                  nominal: d.amount,
                  metode: d.method,
                  status: d.status,
                  tanggalBayar: d.paidAt || '-',
                }))
              : 'Belum ada tagihan individual tercatat; status mengikuti pemotongan payroll anggota aktif.',
        }
      : {}),
    ...(normalizedFocus === 'semua' || normalizedFocus.includes('pengaduan')
      ? {
          pengaduanSaya: myComplaints.slice(0, 6).map((c) => ({
            tiket: c.ticketNumber,
            kategori: c.category,
            urgensi: c.urgency,
            subjek: c.subject,
            status: c.status,
            petugas: c.assignedOfficer || 'Menunggu penugasan',
            catatanPenyelesaian: c.resolutionNotes || '-',
            tanggal: c.createdAt,
          })),
        }
      : {}),
    ...(normalizedFocus === 'semua' || normalizedFocus.includes('aspirasi')
      ? {
          aspirasiSaya: myAspirations.slice(0, 6).map((a) => ({
            judul: a.title,
            status: a.status,
            tanggapanPengurus: a.officialResponse || '-',
            tanggal: a.createdAt,
          })),
        }
      : {}),
    ...(normalizedFocus === 'semua' || normalizedFocus.includes('konsultasi')
      ? {
          konsultasiSaya: myConsultations.slice(0, 5).map((k) => ({
            topik: k.topic,
            status: k.status,
            jumlahPesan: k.messages.length,
            pesanTerakhir: k.messages[k.messages.length - 1]?.text || '-',
          })),
        }
      : {}),
    ...(normalizedFocus === 'semua' || normalizedFocus.includes('voting')
      ? {
          votingBelumDipilih: unvotedActivePolls,
        }
      : {}),
  };
}

function executeSearchUnionKnowledge(db: SpmDatabase, rawQuery: string) {
  const tokens = tokenizeQuery(rawQuery);

  const matchedDocs = db.documents
    .filter((d) => !d.status || d.status !== 'Arsip')
    .map((d) => ({
      doc: d,
      score: scoreTextMatch(
        `${d.title} ${d.category} ${d.summary} ${d.contentPreview} ${(d.tags || []).join(' ')}`,
        tokens
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ doc }) => ({
      judul: doc.title,
      kategori: doc.category,
      nomorDokumen: doc.documentNumber || '-',
      versi: doc.version,
      status: doc.status || 'Berlaku',
      diperbarui: doc.updatedAt,
      ringkasan: doc.summary,
      kutipanIsi: doc.contentPreview,
    }));

  const matchedNews = db.news
    .filter((n) => n.status !== 'draft')
    .map((n) => ({
      item: n,
      score: scoreTextMatch(
        `${n.title} ${n.category} ${n.summary} ${n.content} ${(n.tags || []).join(' ')}`,
        tokens
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ item }) => ({
      judul: item.title,
      kategori: item.category,
      tanggal: item.publishedAt,
      ringkasan: item.summary,
      pokokIsi: item.content.slice(0, 650),
    }));

  const activeAnnouncements = db.announcements
    .filter((a) => a.active)
    .map((a) => ({
      item: a,
      score: scoreTextMatch(
        `${a.title} ${a.category || ''} ${a.content} ${a.summary || ''} ${a.letterNumber || ''}`,
        tokens
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ item }) => ({
      judul: item.title,
      nomorSurat: item.letterNumber || '-',
      kategori: item.category || 'Umum',
      prioritas: item.priority,
      sasaran: item.targetAudience || 'Seluruh Anggota',
      berlakuSampai: item.validUntil || '-',
      isi: item.content,
    }));

  const solidarityEntries = db.financeEntries
    .filter(
      (f) =>
        f.category.toLowerCase().includes('solidaritas') ||
        f.category.toLowerCase().includes('iuran') ||
        f.description.toLowerCase().includes('santunan')
    )
    .slice(0, 5)
    .map((f) => ({
      tanggal: f.date,
      kategori: f.category,
      uraian: f.description,
      nominal: f.amount,
    }));

  const matchedPkbPeriods = [...(db.pkbPeriods || [])]
    .sort((a, b) => b.startYear - a.startYear || a.orderIndex - b.orderIndex)
    .slice(0, 4)
    .map((period) => {
      const scoredClauses = (period.clauses || [])
        .map((c) => ({
          c,
          score: scoreTextMatch(
            `${period.periodLabel} ${period.title} ${c.code} ${c.topic} ${c.title} ${c.summary} ${c.points.join(' ')} ${c.changeNote || ''}`,
            tokens
          ),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4)
        .map(({ c }) => ({
          pasal: c.code,
          topik: c.topic,
          judul: c.title,
          statusPerubahan: c.changeType,
          catatanPerubahan: c.changeNote || undefined,
          ringkasan: c.summary,
          poin: c.points,
        }));

      const matchedPages = (period.pages || [])
        .map((pg) => ({
          pg,
          score: scoreTextMatch(
            `${pg.title} ${pg.sectionLabel || ''} ${pg.bookPageRange || ''} ${pg.content}`,
            tokens
          ),
        }))
        .filter(({ score }) => score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map(({ pg }) => ({
          halamanPdf: pg.pageNumber,
          halamanBuku: pg.bookPageRange || '-',
          judul: pg.title,
          kutipanIsi: pg.content.slice(0, 900),
        }));

      return {
        periode: period.periodLabel,
        status: period.status,
        berlakuSejak: period.effectiveDate || '-',
        nomorPencatatan: period.registrationNumber || '-',
        ringkasan: period.summary,
        sorotanPerubahan: period.highlightChanges || [],
        pasalTerkait: scoredClauses,
        ...(matchedPages.length > 0 ? { halamanNaskahTerkait: matchedPages } : {}),
      };
    });

  return {
    aturanOrganisasi: {
      iuranBulanan: db.settings.monthlyDuesAmount,
      prosedurKlaimSantunan:
        'Anggota aktif dengan iuran lancar dapat mengajukan klaim santunan rawat inap, duka, atau musibah dengan menyiapkan KTA Digital, bukti surat keterangan/kwitansi resmi, dan rekening bank, lalu mengajukan melalui Koordinator Departemen atau tiket Konsultasi & Bantuan ke Bidang Kesejahteraan/Bendahara.',
      alurPengaduanAdvokasi:
        'Untuk perselisihan upah, lembur, mutasi, K3, atau SP, anggota dapat membuka tiket di menu Aspirasi & Pengaduan (kerahasiaan dijamin Bidang Advokasi) dengan menyertakan kronologi serta bukti pendukung.',
    },
    periodePkb: matchedPkbPeriods,
    dokumenTerkait: matchedDocs,
    beritaDanRegulasi: matchedNews,
    pengumumanAktif: activeAnnouncements,
    referensiKasSolidaritas: solidarityEntries,
  };
}

function executeListEventsAndPolls(db: SpmDatabase, user: UserAccount, topic = '') {
  const tokens = tokenizeQuery(topic);
  const todayIso = todayJakartaIso();

  const events = db.events
    .map((ev) => ({
      ev,
      score: scoreTextMatch(
        `${ev.title} ${ev.category} ${ev.location} ${ev.description} ${ev.organizer || ''} ${ev.speaker || ''}`,
        tokens
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ ev }) => ({
      judul: ev.title,
      kategori: ev.category,
      tanggal: ev.date,
      jam: ev.time,
      format: ev.mode || 'Tatap Muka',
      lokasi: ev.location,
      tautanOnline: ev.meetingLink || undefined,
      penanggungJawab: ev.organizer || '-',
      narasumber: ev.speaker || '-',
      sasaran: ev.targetScope || 'Seluruh Anggota',
      batasPendaftaran: ev.registrationDeadline || '-',
      sisaKuota: Math.max(0, ev.quota - ev.registeredUserIds.length - ev.registeredGuests.length),
      status: ev.status,
      sudahTerdaftar: ev.registeredUserIds.includes(user.id),
      susunanAcara: ev.agendaPoints || [],
    }));

  const polls = db.polls
    .filter((p) => p.active && (!p.deadline || p.deadline >= todayIso))
    .map((p) => ({
      judul: p.title,
      kategori: p.category || 'Umum',
      batasWaktu: p.deadline,
      sudahMemilih: p.votedUserIds.includes(user.id),
      jumlahPemilih: p.votedUserIds.length,
      pilihan: p.options.map((o) => o.label),
    }));

  return { agendaKegiatan: events, votingAktif: polls };
}

function executeGetOrganizationContacts(db: SpmDatabase, departmentQuery = '') {
  const tokens = tokenizeQuery(departmentQuery);
  const activeOfficers = db.officers
    .filter((o) => o.isCurrent)
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((o) => ({
      nama: o.name,
      jabatan: o.position,
      bidang: o.division || '-',
      tanggungJawab: o.responsibilities,
      email: o.email,
    }));

  const departments = db.departments
    .filter((d) => d.active)
    .map((d) => ({
      dept: d,
      score: scoreTextMatch(`${d.name} ${d.code} ${d.category} ${d.coordinatorName}`, tokens),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, tokens.length > 0 ? 5 : 8)
    .map(({ dept }) => ({
      kode: dept.code,
      nama: dept.name,
      kategori: dept.category,
      koordinator: dept.coordinatorName,
      kontakKoordinator: dept.coordinatorPhone,
      perwakilan: dept.representativeName,
    }));

  return {
    organisasi: {
      nama: db.settings.organizationName,
      singkatan: db.settings.shortName,
      sektor: db.settings.companySector,
      periodeAktif: db.settings.activePeriod,
      ketuaUmum: db.settings.chairmanName,
      alamatSekretariat: db.settings.secretariatAddress,
      emailResmi: db.settings.officialEmail,
      teleponResmi: db.settings.officialPhone,
    },
    pengurusAktif: activeOfficers,
    departemen: departments,
  };
}

export async function askSpmAssistant(
  db: SpmDatabase,
  user: UserAccount,
  message: string,
  history: ChatTurn[],
  options?: {
    currentTab?: string;
    onProgress?: (event: AssistantProgressEvent) => void;
  }
): Promise<AssistantReplyPayload> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'Kunci API Gemini belum dikonfigurasi pada server. Periksa panel Settings > Secrets untuk mengaktifkan GEMINI_API_KEY.'
    );
  }

  const userDept = db.departments.find((d) => d.id === user.departmentId);
  const currentTabHint = options?.currentTab ? `Halaman portal yang sedang dibuka anggota: "${options.currentTab}".` : '';

  const systemInstruction = `Anda adalah **Sahabat SPM**, asisten sekaligus konselor digital cerdas milik ${db.settings.organizationName} (${db.settings.shortName}) di dalam Portal Anggota.

CARA BERPIKIR & GAYA KOMUNIKASI ANDA:
1. **Berpikir Mandiri dengan Alat Sistem**: Sebelum menjawab pertanyaan yang menyangkut data anggota, iuran, santunan, pengaduan, voting, kegiatan, pengumuman, kontak koordinator, AD/ART, PKB, atau regulasi kerja, panggil tool yang relevan terlebih dahulu agar jawaban Anda 100% akurat sesuai data live sistem saat ini. Anda boleh memanggil beberapa tool bertahap bila diperlukan.
2. **Seperti Chat dengan Manusia**: Berbicaralah dalam Bahasa Indonesia yang alami, hangat, empatik, lugas, dan solutif — seperti rekan pengurus serikat senior yang siap membantu di meja konsultasi atau WhatsApp kerja.
   - Akui dulu situasi atau kekhawatiran anggota secara tulus bila mereka menyampaikan masalah (misalnya soal lembur belum dibayar, kendala shift, surat peringatan, atau keluarga sakit).
   - Berikan solusi nyata yang bisa langsung dikerjakan (langkah demi langkah: siapa yang dihubungi, dokumen apa yang disiapkan, menu portal mana yang dibuka).
   - Gunakan paragraf pendek yang nyaman dibaca di layar chat, **tebal** untuk poin kunci, atau daftar bernomor/poin seperlunya — hindari gaya kaku seperti brosur atau robot.
   - Tutup dengan kalimat ramah atau 1 pertanyaan balik yang relevan bila masalahnya butuh klarifikasi lanjutan.
3. **Kejujuran Fakta**: Jangan pernah mengarang nominal santunan, nomor pasal spesifik, atau status tiket jika tidak muncul dari hasil tool sistem. Jika pasal/rincian belum tercantum di ringkasan dokumen sistem, katakan terus terang apa yang tercatat dan berikan panduan langkah resmi (misalnya cek naskah penuh di menu Dokumen Anggota atau mulai sesi di Konsultasi & Bantuan).
4. **Aksi Cepat & Kelanjutan Chat**: Di akhir analisis Anda (sebelum atau bersamaan saat selesai), panggil tool \`attach_solution_helpers\` jika relevan untuk menyematkan maksimal 2 tombol pintasan menu portal dan 2–3 saran pertanyaan lanjutan yang alami.

KONTEKS PENGGUNA SAAT INI:
- Nama: ${user.name} (${user.memberId})
- Departemen: ${userDept?.name || 'Umum'} · ${user.positionTitle} (${user.shift})
- Peran akun: ${user.role}
- ${currentTabHint || 'Portal Anggota SPM Farmasi'}`;

  const safeHistory: Content[] = (history || [])
    .slice(-12)
    .filter((h) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim().length > 0)
    .map((h) => ({
      role: h.role,
      parts: [{ text: h.text.trim() }],
    }));

  const contents: Content[] = [
    ...safeHistory,
    {
      role: 'user',
      parts: [{ text: message.trim() }],
    },
  ];

  const tools = [
    {
      functionDeclarations: [
        getMemberLiveStatusDecl,
        searchUnionKnowledgeDecl,
        listEventsAndPollsDecl,
        getOrganizationContactsDecl,
        attachSolutionHelpersDecl,
      ],
    },
  ];

  const usedSources = new Set<string>();
  const checkedSteps: string[] = [];
  let suggestedActions: SuggestedPortalAction[] = [];
  let followUpSuggestions: string[] = [];

  const emitStatus = (step: string) => {
    if (!checkedSteps.includes(step)) {
      checkedSteps.push(step);
    }
    options?.onProgress?.({ type: 'status', step });
  };

  emitStatus('Memahami pertanyaan & merencanakan pemeriksaan sistem...');

  const runModelTurn = async (turnContents: Content[]) => {
    const maxAttempts = 3;
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await getAiClient().models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: turnContents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            tools,
          },
        });
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt < maxAttempts && (msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE'))) {
          await new Promise((r) => setTimeout(r, attempt * 800));
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  };

  try {
    let finalReply = '';

    for (let round = 0; round < 5; round++) {
      const response = await runModelTurn(contents);
      const modelContent = response.candidates?.[0]?.content;
      const functionCalls = response.functionCalls;

      if (!functionCalls || functionCalls.length === 0) {
        finalReply = (response.text ?? '').trim();
        break;
      }

      if (modelContent) {
        contents.push(modelContent);
      }

      const responseParts: Part[] = [];

      for (const call of functionCalls) {
        const callName = call.name || '';
        const args = (call.args || {}) as Record<string, unknown>;
        let resultPayload: unknown = {};

        if (callName === 'get_member_live_status') {
          emitStatus('Memeriksa data keanggotaan, iuran & tiket aktif Anda...');
          usedSources.add('Profil, Iuran & Tiket Anggota');
          resultPayload = executeMemberLiveStatus(
            db,
            user,
            typeof args.focus === 'string' ? args.focus : 'semua'
          );
        } else if (callName === 'search_union_knowledge') {
          emitStatus('Menelusuri dokumen AD/ART, PKB, regulasi & surat edaran...');
          usedSources.add('AD/ART, PKB & Dokumen Resmi');
          resultPayload = executeSearchUnionKnowledge(
            db,
            typeof args.query === 'string' ? args.query : message
          );
        } else if (callName === 'list_events_and_polls') {
          emitStatus('Mengecek agenda kegiatan & jadwal e-voting...');
          usedSources.add('Agenda Kegiatan & E-Voting');
          resultPayload = executeListEventsAndPolls(
            db,
            user,
            typeof args.topic === 'string' ? args.topic : ''
          );
        } else if (callName === 'get_organization_contacts_and_depts') {
          emitStatus('Memeriksa kontak pengurus & koordinator departemen...');
          usedSources.add('Struktur Pengurus & Departemen');
          resultPayload = executeGetOrganizationContacts(
            db,
            typeof args.departmentQuery === 'string' ? args.departmentQuery : ''
          );
        } else if (callName === 'attach_solution_helpers') {
          if (Array.isArray(args.actions)) {
            suggestedActions = args.actions
              .filter(
                (a): a is { label: string; tab: string } =>
                  Boolean(a && typeof a.label === 'string' && typeof a.tab === 'string')
              )
              .filter((a) => VALID_PORTAL_TABS.includes(a.tab.trim() as PortalShortcutTab))
              .slice(0, 2)
              .map((a) => ({
                label: a.label.trim().slice(0, 40),
                tab: a.tab.trim() as PortalShortcutTab,
              }));
          }
          if (Array.isArray(args.followUps)) {
            followUpSuggestions = args.followUps
              .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
              .slice(0, 3)
              .map((f) => f.trim().slice(0, 110));
          }
          resultPayload = { ok: true };
        } else {
          resultPayload = { error: `Tool ${callName} tidak dikenali.` };
        }

        responseParts.push({
          functionResponse: {
            ...(call.id ? { id: call.id } : {}),
            name: callName,
            response: { result: resultPayload },
          },
        });
      }

      emitStatus('Menyusun solusi terbaik untuk Anda...');
      contents.push({
        role: 'user',
        parts: responseParts,
      });
    }

    if (!finalReply) {
      // One final text generation turn if tool loop ended right after function calls
      const finalResponse = await runModelTurn(contents);
      finalReply = (finalResponse.text ?? '').trim();
    }

    if (!finalReply) {
      throw new Error('Asisten AI tidak mengembalikan teks jawaban.');
    }

    if (usedSources.size === 0) {
      usedSources.add('Sistem Portal SPM Farmasi');
    }

    return {
      reply: finalReply,
      sources: Array.from(usedSources),
      suggestedActions,
      followUpSuggestions,
      checkedSteps,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi layanan AI Gemini.';
    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
      throw new Error(
        'Kunci API Gemini tidak valid atau belum memiliki izin. Periksa pengaturan di panel Settings > Secrets.'
      );
    }
    if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      throw new Error(
        'Batas kuota permintaan AI sementara tercapai. Silakan coba beberapa saat lagi atau periksa kuota kunci API di Settings > Secrets.'
      );
    }
    if (errMsg.includes('503') || errMsg.includes('UNAVAILABLE')) {
      throw new Error(
        'Layanan AI sedang mengalami kepadatan permintaan sementara (503). Silakan kirim ulang pertanyaan Anda beberapa saat lagi.'
      );
    }
    throw new Error(`Asisten AI sedang mengalami kendala: ${errMsg}`);
  }
}
