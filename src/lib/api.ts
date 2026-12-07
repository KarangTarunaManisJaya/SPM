import {
  Announcement,
  AnnouncementCategory,
  Aspiration,
  AuditLog,
  Complaint,
  Consultation,
  ContactMessage,
  Department,
  DuesRecord,
  EventCategory,
  EventExecutionMode,
  FinanceEntry,
  ForumThread,
  HeroMotionStyle,
  HeroSlide,
  LoginLog,
  MediaAsset,
  NewsArticle,
  NewsCategory,
  NotificationItem,
  OrgOfficer,
  PkbClause,
  PkbPeriod,
  PkbPeriodStatus,
  Poll,
  PollCategory,
  PublicBipartitYearSummary,
  PublicUser,
  SystemSettings,
  UnionDocument,
  UnionEvent,
} from '../types/spm';

import { assetUrl } from './assetUrl';

let inMemoryAuthToken: string | null = null;
const RAW_API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').trim();

function normalizeOriginBase(raw: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // fallback if non-standard URL string
  }
  return raw.replace(/\/api(\/.*)?$/i, '').replace(/\/+$/, '');
}

export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.vercel.app')
    ) {
      return '';
    }
  }
  return normalizeOriginBase(RAW_API_BASE);
}

const API_BASE = getApiBase();

export function hasConfiguredApiBase(): boolean {
  return Boolean(API_BASE);
}

export function getStoredToken(): string | null {
  return inMemoryAuthToken;
}

export function setStoredToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function resolveApiUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return API_BASE ? `${API_BASE}${url}` : url;
}

const LEGACY_PROTECTED_PDF_MAP: Record<string, string> = {
  '/assets/aistudio/PKB_2026_362156e8.pdf': '/api/portal/pkb-periods/pkb-2026-2028/download',
  '/assets/aistudio/PKB_2024_42edd604.pdf': '/api/portal/pkb-periods/pkb-2024-2026/download',
};

export function normalizeProtectedDownloadPath(rawUrl?: string): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (LEGACY_PROTECTED_PDF_MAP[trimmed]) {
    return LEGACY_PROTECTED_PDF_MAP[trimmed];
  }
  return trimmed;
}

export function isProtectedDownloadUrl(rawUrl?: string): boolean {
  const normalized = normalizeProtectedDownloadPath(rawUrl);
  if (!normalized) return false;
  if (normalized.startsWith('/api/portal/')) return true;
  try {
    const parsed = new URL(normalized, 'http://localhost');
    return parsed.pathname.startsWith('/api/portal/');
  } catch {
    return false;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(resolveApiUrl(url), { ...options, headers });
  } catch {
    throw new Error(
      API_BASE
        ? 'Tidak dapat terhubung ke server backend API. Pastikan layanan server backend aktif dan terhubung ke database Turso.'
        : 'Gagal terhubung ke server backend API.'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) {
      if (!API_BASE && typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
        throw new Error(
          'GitHub Pages hanya menjalankan file statis tanpa backend API/WebSocket. Hubungkan VITE_API_BASE_URL di GitHub Actions ke URL server backend Anda (yang memakai database Turso) agar login dan pembaruan real-time aktif.'
        );
      }
      throw new Error(
        'Server backend API belum merespons JSON yang valid. Pastikan server backend aktif dan dapat diakses publik.'
      );
    }
    throw new Error('Respons server tidak valid.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Terjadi kesalahan pada server.');
  }
  return data as T;
}

export interface PublicOverviewResponse {
  isAuthenticated?: boolean;
  staticMode?: boolean;
  settings: SystemSettings;
  stats: {
    totalMembers: number;
    activeDepartments: number;
    totalDepartments: number;
    activeOfficers: number;
    resolvedCases: number;
    bipartitYear?: number;
    bipartitTotalCases?: number;
    bipartitYearlyHistory?: PublicBipartitYearSummary[];
  };
  officers: OrgOfficer[];
  departments: Department[];
  news: NewsArticle[];
  events: UnionEvent[];
  announcements: Announcement[];
  publicAspirations: {
    id: string;
    departmentId: string;
    departmentName: string;
    title: string;
    content: string;
    createdAt: string;
    status: string;
    officialResponse?: string;
    authorName: string;
  }[];
  publicDocuments: UnionDocument[];
  pkbPeriods?: PkbPeriod[];
}

export interface PortalWorkspaceResponse {
  user: PublicUser;
  settings: SystemSettings;
  departments: Department[];
  announcements: Announcement[];
  myAspirations: Aspiration[];
  departmentAspirations: Aspiration[];
  myComplaints: Complaint[];
  myConsultations: Consultation[];
  polls: Poll[];
  forumThreads: ForumThread[];
  events: UnionEvent[];
  documents: UnionDocument[];
  pkbPeriods?: PkbPeriod[];
  myDues: DuesRecord[];
  notifications: NotificationItem[];
}

export interface AdminOverviewResponse {
  users: PublicUser[];
  officers: OrgOfficer[];
  departments: Department[];
  aspirations: Aspiration[];
  complaints: Complaint[];
  consultations: Consultation[];
  polls: Poll[];
  events: UnionEvent[];
  documents: UnionDocument[];
  pkbPeriods?: PkbPeriod[];
  mediaAssets: MediaAsset[];
  news: NewsArticle[];
  announcements: Announcement[];
  financeEntries: FinanceEntry[];
  dues: DuesRecord[];
  contactMessages: ContactMessage[];
  settings: SystemSettings;
  auditLogs: AuditLog[];
  loginLogs: LoginLog[];
}

export const api = {
  getPublicOverview: async (): Promise<PublicOverviewResponse> => {
    const isStaticGithubOnly =
      !API_BASE &&
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.github.io');

    const maxAttempts = isStaticGithubOnly ? 1 : 3;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await request<PublicOverviewResponse>('/api/public/overview');
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts - 1) {
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }

    try {
      const fallbackRes = await fetch(assetUrl('static-overview.json'));
      const ct = fallbackRes.headers.get('content-type') || '';
      if (fallbackRes.ok && ct.includes('application/json')) {
        return (await fallbackRes.json()) as PublicOverviewResponse;
      }
    } catch {
      // ignore fallback fetch/parse errors
    }

    throw new Error(
      lastError instanceof Error
        ? lastError.message
        : 'Gagal memuat data awal dari server.'
    );
  },

  getBootstrapStatus: () =>
    request<{ needsAdminSetup: boolean }>('/api/auth/bootstrap-status'),

  bootstrapAdmin: (password: string) =>
    request<{ token: string; user: PublicUser }>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  login: (username: string, password: string) =>
    request<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  register: (payload: {
    name: string;
    nik: string;
    username?: string;
    email: string;
    password: string;
    departmentId: string;
    positionTitle?: string;
    shift?: string;
    phone?: string;
  }) =>
    request<{
      pendingApproval?: boolean;
      message?: string;
      token?: string;
      user: PublicUser;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: PublicUser }>('/api/auth/me'),

  registerEvent: (eventId: string, guest?: { name: string; department: string; email: string }) =>
    request<{ event: UnionEvent }>(`/api/public/events/${eventId}/register`, {
      method: 'POST',
      body: JSON.stringify(guest || {}),
    }),

  unregisterEvent: (eventId: string) =>
    request<{ event: UnionEvent }>(`/api/public/events/${eventId}/register`, {
      method: 'DELETE',
    }),

  sendContact: (payload: { name: string; email: string; department: string; subject: string; message: string }) =>
    request<{ message: ContactMessage }>('/api/public/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Portal Anggota
  getPortalWorkspace: () => request<PortalWorkspaceResponse>('/api/portal/workspace'),

  downloadProtectedFile: async (rawUrl: string, fallbackFilename = 'dokumen-spm.pdf'): Promise<void> => {
    const token = getStoredToken();
    if (!token) {
      throw new Error('Silakan login sebagai anggota terlebih dahulu untuk mengunduh dokumen ini.');
    }
    const targetPath = normalizeProtectedDownloadPath(rawUrl);
    if (!targetPath) {
      throw new Error('Tautan unduhan dokumen tidak valid.');
    }

    let res: Response;
    try {
      res = await fetch(resolveApiUrl(targetPath), {
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      throw new Error('Gagal terhubung ke server saat mengunduh dokumen.');
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        (errData as { error?: string }).error ||
          (res.status === 401
            ? 'Sesi login tidak valid atau belum login sebagai anggota SPM.'
            : 'Gagal mengunduh berkas dokumen.')
      );
    }

    const disposition = res.headers.get('content-disposition') || '';
    const filenameMatch = /filename="?([^";\n]+)"?/i.exec(disposition);
    const resolvedFilename = (filenameMatch?.[1] || fallbackFilename || 'dokumen-spm.pdf').trim();

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = resolvedFilename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  },

  updateProfile: (payload: Partial<PublicUser>) =>
    request<{ user: PublicUser }>('/api/portal/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  changePassword: async (payload: { currentPassword: string; newPassword: string }) => {
    const res = await request<{ ok: boolean; token?: string }>('/api/portal/password', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (res.token) {
      setStoredToken(res.token);
    }
    return res;
  },

  submitAspiration: (payload: { departmentId: string; title: string; content: string; isAnonymous: boolean }) =>
    request<{ aspiration: Aspiration }>('/api/portal/aspirations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitComplaint: (payload: {
    category: string;
    urgency: string;
    subject: string;
    chronology: string;
    departmentId: string;
  }) =>
    request<{ complaint: Complaint }>('/api/portal/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createConsultation: (payload: { topic: string; text: string }) =>
    request<{ consultation: Consultation }>('/api/portal/consultations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replyConsultation: (id: string, text: string) =>
    request<{ consultation: Consultation }>(`/api/portal/consultations/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  votePoll: (pollId: string, optionId: string) =>
    request<{ poll: Poll }>(`/api/portal/polls/${pollId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    }),

  createForumThread: (payload: { topic: string; title: string; content: string }) =>
    request<{ thread: ForumThread }>('/api/portal/forum', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replyForumThread: (threadId: string, content: string) =>
    request<{ thread: ForumThread }>(`/api/portal/forum/${threadId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  deleteForumThread: (threadId: string) =>
    request<{ ok: boolean }>(`/api/portal/forum/${threadId}`, { method: 'DELETE' }),

  markAllNotificationsRead: () =>
    request<{ ok: boolean; markedCount: number }>('/api/portal/notifications/read-all', {
      method: 'POST',
    }),

  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/api/portal/notifications/${id}/read`, { method: 'POST' }),

  askPortalChatbot: (payload: {
    message: string;
    history: { role: 'user' | 'model'; text: string }[];
    currentTab?: string;
  }) =>
    request<{
      reply: string;
      sources: string[];
      suggestedActions?: Array<{ label: string; tab: string }>;
      followUpSuggestions?: string[];
      checkedSteps?: string[];
    }>('/api/portal/chatbot', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  askPortalChatbotStream: async (
    payload: {
      message: string;
      history: { role: 'user' | 'model'; text: string }[];
      currentTab?: string;
    },
    onStatus?: (step: string) => void
  ): Promise<{
    reply: string;
    sources: string[];
    suggestedActions?: Array<{ label: string; tab: string }>;
    followUpSuggestions?: string[];
    checkedSteps?: string[];
  }> => {
    const token = getStoredToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let res: Response;
    try {
      res = await fetch(resolveApiUrl('/api/portal/chatbot/stream'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error('Gagal terhubung ke layanan Asisten AI SPM.');
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      const text = await res.text();
      try {
        const parsed = JSON.parse(text) as { error?: string; reply?: string; sources?: string[] };
        if (!res.ok) throw new Error(parsed.error || 'Gagal menghubungi Asisten AI SPM.');
        if (parsed.reply) {
          return { reply: parsed.reply, sources: parsed.sources || [] };
        }
      } catch (err) {
        if (err instanceof Error && err.message) throw err;
      }
      throw new Error('Respons stream Asisten AI tidak valid.');
    }

    if (!res.body) {
      throw new Error('Browser tidak mendukung pembacaan stream respons AI.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalResult: {
      reply: string;
      sources: string[];
      suggestedActions?: Array<{ label: string; tab: string }>;
      followUpSuggestions?: string[];
      checkedSteps?: string[];
    } | null = null;

    const processBlock = (block: string) => {
      const lines = block.split('\n');
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) return;
      const rawData = dataLines.join('\n');
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawData) as Record<string, unknown>;
      } catch {
        return;
      }
      if (eventName === 'status' && typeof parsed.step === 'string') {
        onStatus?.(parsed.step);
      } else if (eventName === 'error') {
        throw new Error(
          typeof parsed.error === 'string' ? parsed.error : 'Asisten AI sedang mengalami kendala.'
        );
      } else if (eventName === 'done') {
        finalResult = parsed as unknown as {
          reply: string;
          sources: string[];
          suggestedActions?: Array<{ label: string; tab: string }>;
          followUpSuggestions?: string[];
          checkedSteps?: string[];
        };
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        if (block.trim()) processBlock(block);
      }
    }
    if (buffer.trim()) {
      processBlock(buffer);
    }

    if (!finalResult) {
      throw new Error('Koneksi dengan Asisten AI terputus sebelum jawaban selesai.');
    }
    return finalResult;
  },

  verifyKtaQr: (qrPayload: string) =>
    request<{
      valid: boolean;
      statusLabel: string;
      reason: string;
      verifiedAt: string;
      certificateCode: string;
      member: {
        memberId: string;
        nik: string;
        name: string;
        role: string;
        departmentName: string;
        positionTitle: string;
        shift: string;
        joinDate: string;
        status: string;
        latestDuesStatus: string;
      } | null;
    }>('/api/kta/verify', {
      method: 'POST',
      body: JSON.stringify({ qrPayload }),
    }),

  // Panel Pengurus & Admin
  getAdminOverview: () => request<AdminOverviewResponse>('/api/admin/overview'),

  adminCreateUser: (payload: Record<string, unknown>) =>
    request<{
      user: PublicUser;
      generatedPassword?: string;
      createdDues?: boolean;
      createdNotification?: boolean;
      createdOfficer?: boolean;
    }>('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateUser: (id: string, payload: Record<string, unknown>) =>
    request<{ user: PublicUser }>(`/api/admin/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminReviewRegistration: (id: string, decision: 'approve' | 'reject', reason?: string) =>
    request<{
      ok: boolean;
      decision: 'approve' | 'reject';
      user?: PublicUser;
      rejectedId?: string;
    }>(`/api/admin/users/${id}/review-registration`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason }),
    }),

  adminDeleteUser: (id: string) =>
    request<{ ok: boolean; deletedId: string }>(`/api/admin/users/${id}`, { method: 'DELETE' }),

  adminBulkDeleteUsers: (userIds: string[]) =>
    request<{ deletedCount: number; deletedIds: string[]; skippedSelf: boolean }>(
      '/api/admin/users/bulk-delete',
      { method: 'POST', body: JSON.stringify({ userIds }) }
    ),

  adminBulkUpdateUsers: (payload: {
    userIds: string[];
    status?: 'aktif' | 'nonaktif' | 'pending';
    departmentId?: string;
    shift?: PublicUser['shift'];
  }) =>
    request<{ updatedCount: number; skippedSelf: boolean; users: PublicUser[] }>(
      '/api/admin/users/bulk',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  adminAutoSyncUsers: (action: 'verify_pending' | 'generate_dues' | 'fill_usernames' | 'sync_all') =>
    request<{
      action: string;
      period: string;
      verifiedCount: number;
      duesCreatedCount: number;
      usernamesFilledCount: number;
    }>('/api/admin/users/auto-sync', {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  adminCreateOfficer: (payload: Record<string, unknown>) =>
    request<{ officer: OrgOfficer }>('/api/admin/officers', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateOfficer: (id: string, payload: Record<string, unknown>) =>
    request<{ officer: OrgOfficer }>(`/api/admin/officers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteOfficer: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/officers/${id}`, { method: 'DELETE' }),

  adminCreateDepartment: (payload: Record<string, unknown>) =>
    request<{ department: Department }>('/api/admin/departments', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateDepartment: (id: string, payload: Record<string, unknown>) =>
    request<{ department: Department }>(`/api/admin/departments/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteDepartment: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/departments/${id}`, { method: 'DELETE' }),

  adminUpdateAspiration: (
    id: string,
    payload: {
      status: string;
      officialResponse: string;
      category?: string;
      priority?: string;
      assignedOfficer?: string;
      targetSchedule?: string;
    }
  ) =>
    request<{ aspiration: Aspiration }>(`/api/admin/aspirations/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteAspiration: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/aspirations/${id}`, { method: 'DELETE' }),

  adminUpdateComplaint: (id: string, payload: { status: string; assignedOfficer?: string; resolutionNotes?: string }) =>
    request<{ complaint: Complaint }>(`/api/admin/complaints/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminUpdateConsultationStatus: (id: string, status: Consultation['status']) =>
    request<{ consultation: Consultation }>(`/api/admin/consultations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  adminCreatePoll: (payload: {
    title: string;
    description: string;
    deadline: string;
    options: string[];
    category?: PollCategory;
    targetDepartmentId?: string;
    quorumTarget?: number;
    anonymous?: boolean;
    allowChangeVote?: boolean;
  }) => request<{ poll: Poll }>('/api/admin/polls', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdatePoll: (
    id: string,
    payload: {
      active?: boolean;
      title?: string;
      description?: string;
      deadline?: string;
      category?: PollCategory;
      targetDepartmentId?: string;
      quorumTarget?: number;
      anonymous?: boolean;
      allowChangeVote?: boolean;
      options?: Array<{ id?: string; label: string }>;
    }
  ) => request<{ poll: Poll }>(`/api/admin/polls/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminTogglePoll: (id: string, active: boolean) =>
    request<{ poll: Poll }>(`/api/admin/polls/${id}`, { method: 'PUT', body: JSON.stringify({ active }) }),

  adminResetPollVotes: (id: string) =>
    request<{ poll: Poll }>(`/api/admin/polls/${id}/reset`, { method: 'POST' }),

  adminDeletePoll: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/polls/${id}`, { method: 'DELETE' }),

  adminCreateEvent: (payload: {
    title: string;
    category: EventCategory;
    date: string;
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
  }) => request<{ event: UnionEvent }>('/api/admin/events', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateEvent: (
    id: string,
    payload: {
      title?: string;
      category?: EventCategory;
      date?: string;
      time?: string;
      location?: string;
      description?: string;
      quota?: number;
      status?: UnionEvent['status'];
      mode?: EventExecutionMode;
      meetingLink?: string;
      organizer?: string;
      speaker?: string;
      targetScope?: string;
      registrationDeadline?: string;
      agendaPoints?: string[];
      notes?: string;
    }
  ) => request<{ event: UnionEvent }>(`/api/admin/events/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteEvent: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/events/${id}`, { method: 'DELETE' }),

  adminCreateNews: (payload: Partial<Omit<NewsArticle, 'id' | 'readTime'>> & { title: string; category: NewsCategory; content: string }) =>
    request<{ article: NewsArticle }>('/api/admin/news', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateNews: (id: string, payload: Partial<Omit<NewsArticle, 'id' | 'readTime'>>) =>
    request<{ article: NewsArticle }>(`/api/admin/news/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteNews: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/news/${id}`, { method: 'DELETE' }),

  adminCreateAnnouncement: (payload: {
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
  }) => request<{ announcement: Announcement }>('/api/admin/announcements', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateAnnouncement: (
    id: string,
    payload: {
      title?: string;
      content?: string;
      priority?: 'penting' | 'reguler';
      active?: boolean;
      category?: AnnouncementCategory;
      letterNumber?: string;
      targetAudience?: string;
      issuerName?: string;
      validUntil?: string;
      summary?: string;
      attachmentLabel?: string;
      attachmentUrl?: string;
      notifyMembers?: boolean;
    }
  ) =>
    request<{ announcement: Announcement }>(`/api/admin/announcements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminToggleAnnouncement: (id: string, active: boolean) =>
    request<{ announcement: Announcement }>(`/api/admin/announcements/${id}`, { method: 'PUT', body: JSON.stringify({ active }) }),

  adminDeleteAnnouncement: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/announcements/${id}`, { method: 'DELETE' }),

  adminCreateDocument: (payload: Record<string, unknown>) =>
    request<{ document: UnionDocument }>('/api/admin/documents', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateDocument: (id: string, payload: Record<string, unknown>) =>
    request<{ document: UnionDocument }>(`/api/admin/documents/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteDocument: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/documents/${id}`, { method: 'DELETE' }),

  adminCreatePkbPeriod: (payload: {
    periodLabel: string;
    title: string;
    startYear: number;
    endYear: number;
    status: PkbPeriodStatus;
    registrationNumber?: string;
    effectiveDate?: string;
    summary: string;
    highlightChanges?: string[];
    linkedDocumentId?: string;
    attachmentUrl?: string;
    attachmentName?: string;
    memberOnlyDocument?: boolean;
    clauses?: PkbClause[];
    copyFromPeriodId?: string;
    orderIndex?: number;
  }) =>
    request<{ pkbPeriod: PkbPeriod }>('/api/admin/pkb-periods', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdatePkbPeriod: (
    id: string,
    payload: Partial<{
      periodLabel: string;
      title: string;
      startYear: number;
      endYear: number;
      status: PkbPeriodStatus;
      registrationNumber: string;
      effectiveDate: string;
      summary: string;
      highlightChanges: string[];
      linkedDocumentId: string;
      attachmentUrl: string;
      attachmentName: string;
      memberOnlyDocument: boolean;
      clauses: PkbClause[];
      orderIndex: number;
    }>
  ) =>
    request<{ pkbPeriod: PkbPeriod }>(`/api/admin/pkb-periods/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDeletePkbPeriod: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/pkb-periods/${id}`, { method: 'DELETE' }),

  adminUploadMedia: (
    items: Array<{
      name: string;
      kind: 'photo' | 'document';
      fileType: string;
      fileSize: string;
      sizeBytes?: number;
      url: string;
      caption?: string;
    }>
  ) =>
    request<{ added: MediaAsset[]; mediaAssets: MediaAsset[] }>('/api/admin/media', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  adminDeleteMedia: (id: string) =>
    request<{ ok: boolean; mediaAssets: MediaAsset[] }>(`/api/admin/media/${id}`, { method: 'DELETE' }),

  adminBulkDeleteMedia: (payload: { ids?: string[]; unusedOnly?: boolean }) =>
    request<{ deletedIds: string[]; deletedCount: number; skippedUsedCount: number; mediaAssets: MediaAsset[] }>(
      '/api/admin/media/bulk-delete',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  adminCreateFinance: (payload: {
    date: string;
    type: 'pemasukan' | 'pengeluaran';
    category: string;
    description: string;
    amount: number;
    paymentMethod?: FinanceEntry['paymentMethod'];
    referenceNo?: string;
    counterparty?: string;
    departmentId?: string;
    notes?: string;
  }) => request<{ entry: FinanceEntry }>('/api/admin/finance', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateFinance: (
    id: string,
    payload: {
      date?: string;
      type?: 'pemasukan' | 'pengeluaran';
      category?: string;
      description?: string;
      amount?: number;
      paymentMethod?: FinanceEntry['paymentMethod'];
      referenceNo?: string;
      counterparty?: string;
      departmentId?: string;
      notes?: string;
    }
  ) => request<{ entry: FinanceEntry }>(`/api/admin/finance/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteFinance: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/finance/${id}`, { method: 'DELETE' }),

  adminCreateDues: (payload: {
    userId: string;
    period: string;
    amount: number;
    method: DuesRecord['method'];
    status: DuesRecord['status'];
    paidAt?: string;
  }) => request<{ dues: DuesRecord }>('/api/admin/dues', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateDues: (
    id: string,
    payload: {
      status?: DuesRecord['status'];
      method?: DuesRecord['method'];
      amount?: number;
      paidAt?: string;
    }
  ) => request<{ dues: DuesRecord }>(`/api/admin/dues/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  adminDeleteDues: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/dues/${id}`, { method: 'DELETE' }),

  adminUpdateContactMessage: (id: string, status: ContactMessage['status']) =>
    request<{ message: ContactMessage }>(`/api/admin/contact-messages/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  adminDeleteContactMessage: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/contact-messages/${id}`, { method: 'DELETE' }),

  adminUpdateSettings: (payload: Partial<SystemSettings>) =>
    request<{ settings: SystemSettings }>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  adminUpdateHeroSlides: (payload: {
    heroSlides: HeroSlide[];
    heroAutoPlay: boolean;
    heroIntervalSec: number;
    heroMotionStyle: HeroMotionStyle;
  }) =>
    request<{ settings: SystemSettings }>('/api/admin/hero-slides', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminUpdateMemberGrowthTarget: (target: number) =>
    request<{ settings: SystemSettings }>('/api/admin/member-growth-target', {
      method: 'PUT',
      body: JSON.stringify({ target }),
    }),
};
