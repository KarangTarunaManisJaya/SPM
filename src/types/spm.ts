export type UserRole = 'anggota' | 'pengurus' | 'admin';

export interface UserAccount {
  id: string;
  memberId: string; // e.g. SPM-FRM-0001
  nik: string;
  username?: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  departmentId: string;
  positionTitle: string;
  shift: 'Shift 1 (Pagi)' | 'Shift 2 (Siang)' | 'Shift 3 (Malam)' | 'Non-Shift (Office)';
  phone: string;
  joinDate: string;
  status: 'aktif' | 'nonaktif' | 'pending';
  avatarUrl?: string;
  tokenVersion?: number;
  ktaCertCode?: string;
}

export type PublicUser = Omit<UserAccount, 'password' | 'tokenVersion'>;

export interface OrgOfficer {
  id: string;
  userId?: string;
  memberId?: string;
  name: string;
  position:
    | 'Ketua'
    | 'Wakil Ketua'
    | 'Sekretaris'
    | 'Wakil Sekretaris'
    | 'Bendahara'
    | 'Wakil Bendahara'
    | 'Kepala Bidang'
    | 'Anggota Pengurus';
  division?: string;
  departmentId?: string;
  period: string; // e.g. '2024–2027'
  isCurrent: boolean;
  responsibilities: string;
  photoUrl?: string;
  email: string;
  orderIndex: number;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  category: 'Operasional & Produksi' | 'Kualitas & Riset' | 'Teknik & Logistik' | 'Korporat & Pendukung';
  coordinatorName: string;
  coordinatorPhone: string;
  representativeName: string;
  baseMemberCount: number;
  active: boolean;
  description: string;
  workPrograms: string[];
  laborIssuesSummary: string;
}

export type NewsCategory =
  | 'Berita Organisasi'
  | 'Informasi Ketenagakerjaan'
  | 'Peraturan Perusahaan'
  | 'Informasi Perundingan'
  | 'Hasil Rapat'
  | 'Informasi Kebijakan Perusahaan'
  | 'Artikel Edukasi Pekerja'
  | 'Dokumentasi Kegiatan';

export interface NewsAttachment {
  id: string;
  name: string;
  fileType: string;
  fileSize: string;
  url: string;
  uploadedAt: string;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'photo' | 'document';
  fileType: string;
  fileSize: string;
  sizeBytes?: number;
  url: string;
  caption?: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  category: NewsCategory;
  summary: string;
  content: string;
  author: string;
  publishedAt: string;
  readTime: string;
  imageUrl?: string;
  imageCaption?: string;
  galleryUrls?: string[];
  attachments?: NewsAttachment[];
  location?: string;
  departmentScope?: string;
  sourceName?: string;
  tags?: string[];
  featured?: boolean;
  status?: 'published' | 'draft';
}

export type EventCategory =
  | 'Rapat Anggota'
  | 'Rapat Pengurus'
  | 'Musyawarah'
  | 'Pendidikan dan Pelatihan'
  | 'Kegiatan Sosial'
  | 'Aksi Organisasi';

export type EventExecutionMode = 'Tatap Muka' | 'Online' | 'Hybrid';

export interface UnionEvent {
  id: string;
  title: string;
  category: EventCategory;
  date: string; // YYYY-MM-DD
  time: string;
  location: string;
  description: string;
  quota: number;
  mode?: EventExecutionMode;
  meetingLink?: string;
  organizer?: string;
  speaker?: string;
  targetScope?: string;
  registrationDeadline?: string;
  agendaPoints?: string[];
  notes?: string;
  registeredUserIds: string[];
  registeredGuests: { name: string; department: string; email: string }[];
  status: 'terbuka' | 'penuh' | 'selesai';
}

export type AnnouncementCategory =
  | 'Umum'
  | 'Perundingan & PKB'
  | 'K3 & Operasional'
  | 'Kesejahteraan & Iuran'
  | 'Keanggotaan'
  | 'Darurat / Penting';

export interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: 'penting' | 'reguler';
  category?: AnnouncementCategory;
  letterNumber?: string;
  targetAudience?: string;
  issuerName?: string;
  validUntil?: string;
  summary?: string;
  attachmentLabel?: string;
  attachmentUrl?: string;
  publishedAt: string;
  active: boolean;
}

export type AspirationCategory =
  | 'K3 & Lingkungan Kerja'
  | 'Kesejahteraan & Fasilitas'
  | 'Operasional & Shift'
  | 'PKB & Kebijakan'
  | 'Lainnya';

export type AspirationPriority = 'Tinggi' | 'Normal' | 'Rendah';

export interface Aspiration {
  id: string;
  userId: string;
  authorName: string;
  isAnonymous: boolean;
  departmentId: string;
  departmentName: string;
  title: string;
  content: string;
  createdAt: string;
  status: 'Baru' | 'Ditinjau' | 'Diakomodasi';
  category?: AspirationCategory;
  priority?: AspirationPriority;
  assignedOfficer?: string;
  targetSchedule?: string;
  respondedBy?: string;
  respondedAt?: string;
  officialResponse?: string;
}

export interface Complaint {
  id: string;
  ticketNumber: string;
  userId: string;
  authorName: string;
  departmentId: string;
  departmentName: string;
  category: 'Upah & Lembur' | 'Keselamatan Kerja (K3)' | 'Status Kerja & Mutasi' | 'Disiplin & SP' | 'Lainnya';
  urgency: 'Normal' | 'Tinggi' | 'Mendesak';
  subject: string;
  chronology: string;
  createdAt: string;
  resolvedAt?: string;
  status: 'Diajukan' | 'Verifikasi' | 'Mediasi Bipartit' | 'Selesai';
  assignedOfficer?: string;
  resolutionNotes?: string;
}

export interface BipartitHistoryCase {
  id: string;
  ticketNumber: string;
  createdAt: string;
  resolvedAt?: string;
  departmentId: string;
  departmentName: string;
  category: Complaint['category'];
  urgency: Complaint['urgency'];
  subject: string;
  status: Complaint['status'];
  assignedOfficer?: string;
  resolutionNotes?: string;
  authorName?: string;
}

export interface BipartitYearHistory {
  year: number;
  periodLabel: string;
  totalCases: number;
  resolvedCases: number;
  mediasiCases: number;
  openCases: number;
  resolutionRatePct: number;
  byStatus: {
    Diajukan: number;
    Verifikasi: number;
    'Mediasi Bipartit': number;
    Selesai: number;
  };
  byCategory: {
    category: Complaint['category'];
    total: number;
    resolved: number;
  }[];
  byUrgency: {
    Mendesak: number;
    Tinggi: number;
    Normal: number;
  };
  byDepartment: {
    departmentId: string;
    departmentName: string;
    total: number;
    resolved: number;
  }[];
  byMonth: {
    month: number;
    label: string;
    total: number;
    resolved: number;
  }[];
  cases: BipartitHistoryCase[];
  archivedAt: string;
  resetReason: 'Pergantian Tahun Otomatis' | 'Reset Manual Pengurus';
}

export interface PublicBipartitYearSummary {
  year: number;
  periodLabel: string;
  totalCases: number;
  resolvedCases: number;
  openCases: number;
  resolutionRatePct: number;
  archivedAt: string;
}

export interface Consultation {
  id: string;
  userId: string;
  memberName: string;
  departmentName: string;
  topic: string;
  createdAt: string;
  status: 'Menunggu Balasan' | 'Aktif' | 'Ditutup';
  messages: {
    id: string;
    senderName: string;
    senderRole: UserRole;
    text: string;
    timestamp: string;
  }[];
}

export type PollCategory =
  | 'Kebijakan & PKB'
  | 'Kesejahteraan & K3'
  | 'Pemilihan Pengurus'
  | 'Musyawarah & Agenda'
  | 'Umum';

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface Poll {
  id: string;
  title: string;
  description: string;
  category?: PollCategory;
  deadline: string;
  active: boolean;
  targetDepartmentId?: string;
  quorumTarget?: number;
  anonymous?: boolean;
  allowChangeVote?: boolean;
  createdAt?: string;
  createdBy?: string;
  options: PollOption[];
  votedUserIds: string[];
  voteSelections?: Record<string, string>;
  myOptionId?: string;
}

export interface ForumReply {
  id: string;
  authorId: string;
  authorName: string;
  departmentName: string;
  content: string;
  createdAt: string;
}

export interface ForumThread {
  id: string;
  authorId: string;
  authorName: string;
  departmentName: string;
  topic: 'PKB & Regulasi' | 'K3 & Lingkungan Kerja' | 'Kesejahteraan' | 'Umum';
  title: string;
  content: string;
  createdAt: string;
  replies: ForumReply[];
}

export type DocumentStatus = 'Berlaku' | 'Draf' | 'Arsip';

export interface UnionDocument {
  id: string;
  title: string;
  category: 'AD/ART' | 'PKB' | 'Peraturan Perusahaan' | 'Notulen Rapat' | 'Formulir Advokasi';
  version: string;
  documentNumber?: string;
  effectiveDate?: string;
  issuer?: string;
  status?: DocumentStatus;
  tags?: string[];
  attachmentUrl?: string;
  attachmentName?: string;
  updatedAt: string;
  fileSize: string;
  summary: string;
  contentPreview: string;
  memberOnly: boolean;
}

export type PkbPeriodStatus = 'Berlaku' | 'Draf Perundingan' | 'Arsip';

export type PkbClauseTopic =
  | 'Upah & Lembur'
  | 'K3 & CPOB'
  | 'Cuti & Hak Normatif'
  | 'Bipartit & Advokasi'
  | 'Kesejahteraan & Shift';

export type PkbClauseChangeType = 'Tetap' | 'Diperbarui' | 'Baru';

export interface PkbClause {
  id: string;
  code: string;
  topic: PkbClauseTopic;
  title: string;
  summary: string;
  points: string[];
  changeType: PkbClauseChangeType;
  changeNote?: string;
}

export interface PkbDocumentPage {
  pageNumber: number;
  bookPageRange?: string;
  title: string;
  sectionLabel?: string;
  content: string;
}

export interface PkbPeriod {
  id: string;
  periodLabel: string;
  title: string;
  startYear: number;
  endYear: number;
  status: PkbPeriodStatus;
  registrationNumber?: string;
  effectiveDate?: string;
  summary: string;
  highlightChanges: string[];
  linkedDocumentId?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  memberOnlyDocument?: boolean;
  clauses: PkbClause[];
  pages?: PkbDocumentPage[];
  totalPages?: number;
  guestPreviewOnly?: boolean;
  orderIndex: number;
  updatedAt: string;
}

export interface DuesRecord {
  id: string;
  userId: string;
  memberName: string;
  period: string; // e.g. 'November 2026'
  amount: number;
  method: 'Potong Gaji (Payroll)' | 'Transfer Rekening SPM';
  status: 'Lunas' | 'Menunggu Verifikasi' | 'Tertunggak';
  paidAt?: string;
}

export interface FinanceEntry {
  id: string;
  date: string;
  type: 'pemasukan' | 'pengeluaran';
  category: string;
  description: string;
  amount: number;
  recordedBy: string;
  paymentMethod?: 'Transfer Bank' | 'Tunai / Kas Kecil' | 'Potong Gaji (Payroll)' | 'QRIS / Virtual Account' | 'Lainnya';
  referenceNo?: string;
  counterparty?: string;
  departmentId?: string;
  notes?: string;
}

export interface NotificationItem {
  id: string;
  userId: string | 'all';
  title: string;
  message: string;
  createdAt: string;
  readBy: string[];
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  department: string;
  subject: string;
  message: string;
  createdAt: string;
  status: 'Belum Dibaca' | 'Ditindaklanjuti';
}

export type PublicPageKey =
  | 'beranda'
  | 'tentang'
  | 'struktur'
  | 'departemen'
  | 'berita'
  | 'agenda'
  | 'ketenagakerjaan'
  | 'kontak';

export type HeroMotionStyle = 'kenburns' | 'slide' | 'zoom' | 'fade';

export interface HeroSlide {
  id: string;
  imageUrl: string;
  caption: string;
  alt: string;
  orderIndex?: number;
}

export interface SystemSettings {
  organizationName: string;
  shortName: string;
  logoUrl?: string;
  companySector: string;
  activePeriod: string;
  monthlyDuesAmount: number;
  monthlyMemberGrowthTarget?: number;
  secretariatAddress: string;
  officialEmail: string;
  officialPhone: string;
  registrationOpen: boolean;
  chairmanWelcomeQuote: string;
  chairmanName: string;
  guestAllowedPages: PublicPageKey[];
  heroSlides?: HeroSlide[];
  heroAutoPlay?: boolean;
  heroIntervalSec?: number;
  heroMotionStyle?: HeroMotionStyle;
  bipartitResetInitialized?: boolean;
  bipartitActiveYear?: number;
  bipartitLastResetAt?: string;
  bipartitYearlyHistory?: BipartitYearHistory[];
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
}

export interface LoginLog {
  id: string;
  timestamp: string;
  userId: string;
  identifier: string;
  name: string;
  memberId: string;
  role: string;
  event: 'Login' | 'Logout';
  status: 'Berhasil' | 'Gagal';
  reason: string;
  ipAddress: string;
  userAgent: string;
}

export interface SpmDatabase {
  users: UserAccount[];
  officers: OrgOfficer[];
  departments: Department[];
  news: NewsArticle[];
  events: UnionEvent[];
  announcements: Announcement[];
  aspirations: Aspiration[];
  complaints: Complaint[];
  consultations: Consultation[];
  polls: Poll[];
  forumThreads: ForumThread[];
  documents: UnionDocument[];
  pkbPeriods: PkbPeriod[];
  mediaAssets: MediaAsset[];
  dues: DuesRecord[];
  financeEntries: FinanceEntry[];
  notifications: NotificationItem[];
  contactMessages: ContactMessage[];
  settings: SystemSettings;
  auditLogs: AuditLog[];
  loginLogs: LoginLog[];
}
