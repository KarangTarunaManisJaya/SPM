import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  Globe,
  History,
  ImagePlus,
  Mail,
  Monitor,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { DEFAULT_BRAND_LOGO_URL, resolveBrandLogoUrl } from '../../lib/brandLogo';
import { AuditLog, DuesRecord, FinanceEntry, LoginLog, PublicPageKey, PublicUser } from '../../types/spm';
import { HeroSlideshowEditor } from './HeroSlideshowEditor';

const FINANCE_INCOME_CATEGORIES = [
  'Iuran Anggota Payroll',
  'Iuran Anggota',
  'Donasi & Solidaritas',
  'Bantuan Operasional / Hibah',
  'Pendapatan Kegiatan / Lainnya',
];

const FINANCE_EXPENSE_CATEGORIES = [
  'Dana Solidaritas Sosial',
  'Pendidikan & Pelatihan',
  'Operasional Sekretariat & Advokasi',
  'Rapat & Konsolidasi Anggota',
  'Perlengkapan & Inventaris',
  'Pengeluaran Lainnya',
];

const FINANCE_PAYMENT_METHODS: NonNullable<FinanceEntry['paymentMethod']>[] = [
  'Transfer Bank',
  'Potong Gaji (Payroll)',
  'Tunai / Kas Kecil',
  'QRIS / Virtual Account',
  'Lainnya',
];

function sanitizeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function splitTimestamp(ts: string): { date: string; time: string } {
  const clean = String(ts || '').trim();
  if (!clean) return { date: '-', time: '-' };
  const parts = clean.split(/\s+/);
  return {
    date: parts[0] || clean,
    time: parts[1] || '',
  };
}

function parseUserAgentSummary(ua: string): {
  browser: string;
  os: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop' | 'CLI / Otomatis';
} {
  const raw = String(ua || '').trim();
  const lower = raw.toLowerCase();

  let deviceType: 'Mobile' | 'Tablet' | 'Desktop' | 'CLI / Otomatis' = 'Desktop';
  if (!raw || lower.includes('curl') || lower.includes('node') || lower.includes('postman') || lower.includes('python')) {
    deviceType = 'CLI / Otomatis';
  } else if (/ipad|tablet/i.test(raw)) {
    deviceType = 'Tablet';
  } else if (/mobi|android|iphone|ipod/i.test(raw)) {
    deviceType = 'Mobile';
  }

  let os = 'Tidak Diketahui';
  if (lower.includes('windows nt 10')) os = 'Windows 10/11';
  else if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('android')) os = 'Android';
  else if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ios')) os = 'iOS / iPadOS';
  else if (lower.includes('mac os x') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('linux')) os = 'Linux';
  else if (lower.includes('curl') || lower.includes('node')) os = 'Server / CLI';

  let browser = 'Lainnya';
  if (lower.includes('edg/')) browser = 'Microsoft Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Google Chrome';
  else if (lower.includes('firefox/')) browser = 'Mozilla Firefox';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';
  else if (lower.includes('curl')) browser = 'cURL';
  else if (lower.includes('node')) browser = 'Node.js Fetch';
  else if (raw) browser = raw.slice(0, 28);

  return { browser, os, deviceType };
}

function classifyAuditModule(action: string): { label: string; badgeClass: string } {
  const a = String(action || '').toLowerCase();
  if (a.includes('login') || a.includes('logout') || a.includes('sandi')) {
    return { label: 'Autentikasi & Keamanan', badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800' };
  }
  if (a.includes('anggota') || a.includes('registrasi') || a.includes('hak akses') || a.includes('profil')) {
    return { label: 'Anggota & RBAC', badgeClass: 'border-blue-200 bg-blue-50 text-blue-900' };
  }
  if (a.includes('pengurus') || a.includes('departemen')) {
    return { label: 'Struktur & Departemen', badgeClass: 'border-cyan-200 bg-cyan-50 text-cyan-800' };
  }
  if (a.includes('aspirasi') || a.includes('pengaduan') || a.includes('advokasi') || a.includes('konsultasi')) {
    return { label: 'Advokasi & Aspirasi', badgeClass: 'border-amber-200 bg-amber-50 text-amber-800' };
  }
  if (a.includes('keuangan') || a.includes('kas') || a.includes('iuran')) {
    return { label: 'Keuangan & Iuran', badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800' };
  }
  if (a.includes('voting') || a.includes('kegiatan') || a.includes('agenda') || a.includes('suara')) {
    return { label: 'E-Voting & Agenda', badgeClass: 'border-violet-200 bg-violet-50 text-violet-800' };
  }
  if (a.includes('berita') || a.includes('dokumen') || a.includes('pkb') || a.includes('media') || a.includes('pengumuman')) {
    return { label: 'Konten, Berita & PKB', badgeClass: 'border-sky-200 bg-sky-50 text-sky-800' };
  }
  if (a.includes('pengaturan') || a.includes('sistem') || a.includes('laporan') || a.includes('kontak')) {
    return { label: 'Sistem & Laporan', badgeClass: 'border-slate-300 bg-slate-100 text-slate-800' };
  }
  return { label: 'Aktivitas Umum', badgeClass: 'border-slate-200 bg-slate-50 text-slate-700' };
}

interface AdminFinanceSystemProps {
  mode: 'keuangan' | 'pengaturan' | 'log';
  currentUser: PublicUser;
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

const GUEST_PAGE_OPTIONS: { key: PublicPageKey; label: string; desc: string }[] = [
  { key: 'beranda', label: 'Beranda (Wajib Terbuka)', desc: 'Halaman utama profil singkat & tombol login anggota.' },
  { key: 'tentang', label: 'Tentang SPM', desc: 'Sejarah, visi misi, AD/ART, dan dasar hukum organisasi.' },
  { key: 'struktur', label: 'Struktur Organisasi', desc: 'Susunan pengurus, foto, jabatan, dan masa bakti.' },
  { key: 'departemen', label: 'Departemen', desc: 'Daftar 24 departemen, koordinator, dan aspirasi.' },
  { key: 'berita', label: 'Berita dan Informasi', desc: 'Berita organisasi, dokumentasi, dan hasil perundingan.' },
  { key: 'agenda', label: 'Agenda Kegiatan', desc: 'Jadwal rapat, pelatihan, dan kalender kegiatan.' },
  { key: 'ketenagakerjaan', label: 'Informasi Ketenagakerjaan', desc: 'Edukasi pekerja, PKB, dan regulasi hubungan industrial.' },
  { key: 'kontak', label: 'Kontak dan Hubungi Kami', desc: 'Alamat sekretariat, email resmi, dan formulir pesan.' },
];

export const AdminFinanceSystem: React.FC<AdminFinanceSystemProps> = ({
  mode,
  currentUser,
  data,
  onRefresh,
}) => {
  // Finance state
  const [finTab, setFinTab] = useState<'kas' | 'iuran'>('kas');
  const [editingFinId, setEditingFinId] = useState<string | null>(null);
  const [finType, setFinType] = useState<'pemasukan' | 'pengeluaran'>('pemasukan');
  const [finCat, setFinCat] = useState('Iuran Anggota Payroll');
  const [finDesc, setFinDesc] = useState('');
  const [finAmount, setFinAmount] = useState('');
  const [finDate, setFinDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [finPaymentMethod, setFinPaymentMethod] =
    useState<NonNullable<FinanceEntry['paymentMethod']>>('Transfer Bank');
  const [finRefNo, setFinRefNo] = useState('');
  const [finCounterparty, setFinCounterparty] = useState('');
  const [finDeptId, setFinDeptId] = useState('umum');
  const [finNotes, setFinNotes] = useState('');
  const [finSearch, setFinSearch] = useState('');
  const [finTypeFilter, setFinTypeFilter] = useState<'all' | 'pemasukan' | 'pengeluaran'>('all');
  const [confirmDeleteFinId, setConfirmDeleteFinId] = useState<string | null>(null);

  // Dues state
  const [duesSearch, setDuesSearch] = useState('');
  const [duesStatusFilter, setDuesStatusFilter] = useState<'Semua' | DuesRecord['status']>('Semua');
  const [duesUserId, setDuesUserId] = useState('');
  const [duesPeriod, setDuesPeriod] = useState(() =>
    new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  );
  const [duesAmount, setDuesAmount] = useState(String(data.settings.monthlyDuesAmount || 25000));
  const [duesMethod, setDuesMethod] = useState<DuesRecord['method']>('Potong Gaji (Payroll)');
  const [duesStatus, setDuesStatus] = useState<DuesRecord['status']>('Lunas');
  const [confirmDeleteDuesId, setConfirmDeleteDuesId] = useState<string | null>(null);

  // Settings state
  const [orgName, setOrgName] = useState(data.settings.organizationName);
  const [shortName, setShortName] = useState(data.settings.shortName);
  const [companySector, setCompanySector] = useState(data.settings.companySector);
  const [period, setPeriod] = useState(data.settings.activePeriod);
  const [chairmanName, setChairmanName] = useState(data.settings.chairmanName);
  const [logoUrl, setLogoUrl] = useState(data.settings.logoUrl || DEFAULT_BRAND_LOGO_URL);
  const [logoPreviewError, setLogoPreviewError] = useState(false);
  const [duesAmt, setDuesAmt] = useState(data.settings.monthlyDuesAmount);
  const [growthTarget, setGrowthTarget] = useState(data.settings.monthlyMemberGrowthTarget ?? 20);
  const [address, setAddress] = useState(data.settings.secretariatAddress);
  const [email, setEmail] = useState(data.settings.officialEmail);
  const [phone, setPhone] = useState(data.settings.officialPhone);
  const [regOpen, setRegOpen] = useState(data.settings.registrationOpen);
  const [quote, setQuote] = useState(data.settings.chairmanWelcomeQuote);
  const [guestPages, setGuestPages] = useState<PublicPageKey[]>(
    data.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak']
  );

  // Log view state
  const [logTab, setLogTab] = useState<'login' | 'audit'>('login');
  const [loginFilterStatus, setLoginFilterStatus] = useState<'Semua' | 'Berhasil' | 'Gagal'>('Semua');
  const [loginFilterEvent, setLoginFilterEvent] = useState<'Semua' | 'Login' | 'Logout'>('Semua');
  const [loginFilterRole, setLoginFilterRole] = useState<string>('Semua');
  const [loginDateFilter, setLoginDateFilter] = useState('');
  const [loginSearch, setLoginSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFilterRole, setAuditFilterRole] = useState<string>('Semua');
  const [auditFilterModule, setAuditFilterModule] = useState<string>('Semua');
  const [auditDateFilter, setAuditDateFilter] = useState('');
  const [selectedLoginLog, setSelectedLoginLog] = useState<LoginLog | null>(null);
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);

  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setOrgName(data.settings.organizationName);
    setShortName(data.settings.shortName);
    setCompanySector(data.settings.companySector);
    setPeriod(data.settings.activePeriod);
    setChairmanName(data.settings.chairmanName);
    setLogoUrl(data.settings.logoUrl || DEFAULT_BRAND_LOGO_URL);
    setLogoPreviewError(false);
    setDuesAmt(data.settings.monthlyDuesAmount);
    setGrowthTarget(data.settings.monthlyMemberGrowthTarget ?? 20);
    setAddress(data.settings.secretariatAddress);
    setEmail(data.settings.officialEmail);
    setPhone(data.settings.officialPhone);
    setRegOpen(data.settings.registrationOpen);
    setQuote(data.settings.chairmanWelcomeQuote);
    setGuestPages(data.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak']);
  }, [data.settings]);

  useEffect(() => {
    setSavedMsg('');
    setErrorMsg('');
    setConfirmDeleteFinId(null);
    setConfirmDeleteDuesId(null);
    setEditingFinId(null);
    setSelectedLoginLog(null);
    setSelectedAuditLog(null);
  }, [mode]);

  useEffect(() => {
    if (!selectedLoginLog && !selectedAuditLog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedLoginLog(null);
        setSelectedAuditLog(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLoginLog, selectedAuditLog]);

  const toggleGuestPage = (key: PublicPageKey) => {
    if (key === 'beranda') return;
    setGuestPages((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setErrorMsg('Format logo harus PNG, JPG/JPEG, WebP, atau GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran file logo maksimal 5 MB sebelum kompresi.');
      return;
    }

    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        setErrorMsg('Gagal membaca file logo.');
        return;
      }

      // Preserve animated/native GIF if within safe size, otherwise resize/normalize PNG/JPEG
      if (file.type === 'image/gif' && rawDataUrl.length <= 1_800_000) {
        setLogoUrl(rawDataUrl);
        setLogoPreviewError(false);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
        const width = Math.max(1, Math.round((img.width || maxSide) * scale));
        const height = Math.max(1, Math.round((img.height || maxSide) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          if (rawDataUrl.length <= 1_800_000) {
            setLogoUrl(rawDataUrl);
            setLogoPreviewError(false);
          } else {
            setErrorMsg('Ukuran gambar terlalu besar untuk disimpan.');
          }
          return;
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Keep PNG or JPEG output so jsPDF (KTA PDF) renders custom logos cleanly
        const targetMime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        let optimized = canvas.toDataURL(targetMime, 0.9);
        if (optimized.length > 1_800_000) {
          optimized = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (optimized.length > 1_800_000) {
          setErrorMsg('Hasil kompresi logo masih melebihi batas 1.5 MB. Gunakan gambar beresolusi lebih kecil.');
          return;
        }
        setLogoUrl(optimized);
        setLogoPreviewError(false);
      };
      img.onerror = () => {
        setErrorMsg('File gambar tidak dapat diproses sebagai logo.');
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => {
      setErrorMsg('Gagal membaca file gambar logo.');
    };
    reader.readAsDataURL(file);
  };

  if (mode === 'keuangan') {
    const totalIncome = data.financeEntries
      .filter((f) => f.type === 'pemasukan')
      .reduce((s, f) => s + f.amount, 0);
    const totalExpense = data.financeEntries
      .filter((f) => f.type === 'pengeluaran')
      .reduce((s, f) => s + f.amount, 0);
    const balance = totalIncome - totalExpense;

    const activeUsersCount = data.users.filter(
      (u) =>
        u.id !== 'usr-superadmin' &&
        u.username?.toLowerCase() !== 'administrator' &&
        u.memberId?.toUpperCase() !== 'SPM-ADM-0000' &&
        u.status === 'aktif'
    ).length;

    const departmentById = new Map(data.departments.map((d) => [d.id, d]));

    const buildSuggestedRefNo = (type: 'pemasukan' | 'pengeluaran', dateStr: string) => {
      const prefix = type === 'pemasukan' ? 'BKM' : 'BKK';
      const ym = (dateStr || new Date().toISOString().slice(0, 10)).slice(0, 7).replace('-', '');
      const existingRefs = new Set(
        data.financeEntries.map((f) => (f.referenceNo || '').toUpperCase()).filter(Boolean)
      );
      let seq = 1;
      let candidate = `${prefix}-${ym}-${String(seq).padStart(3, '0')}`;
      while (existingRefs.has(candidate)) {
        seq += 1;
        candidate = `${prefix}-${ym}-${String(seq).padStart(3, '0')}`;
      }
      return candidate;
    };

    const resetFinanceForm = (nextType: 'pemasukan' | 'pengeluaran' = finType) => {
      setEditingFinId(null);
      setFinType(nextType);
      setFinCat(nextType === 'pemasukan' ? FINANCE_INCOME_CATEGORIES[0] : FINANCE_EXPENSE_CATEGORIES[0]);
      setFinDesc('');
      setFinAmount('');
      setFinDate(new Date().toISOString().slice(0, 10));
      setFinPaymentMethod(nextType === 'pemasukan' ? 'Potong Gaji (Payroll)' : 'Transfer Bank');
      setFinRefNo('');
      setFinCounterparty('');
      setFinDeptId('umum');
      setFinNotes('');
    };

    const startEditFinance = (entry: FinanceEntry) => {
      setErrorMsg('');
      setSavedMsg('');
      setConfirmDeleteFinId(null);
      setEditingFinId(entry.id);
      setFinType(entry.type);
      setFinCat(entry.category);
      setFinDesc(entry.description);
      setFinAmount(String(entry.amount));
      setFinDate(entry.date);
      setFinPaymentMethod(entry.paymentMethod || 'Transfer Bank');
      setFinRefNo(entry.referenceNo || '');
      setFinCounterparty(entry.counterparty || '');
      setFinDeptId(entry.departmentId || 'umum');
      setFinNotes(entry.notes || '');
    };

    const filteredFinance = data.financeEntries.filter((f) => {
      if (finTypeFilter !== 'all' && f.type !== finTypeFilter) return false;
      if (finSearch.trim()) {
        const q = finSearch.trim().toLowerCase();
        const deptName = f.departmentId ? (departmentById.get(f.departmentId)?.name || '') : '';
        const hit =
          f.category.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          f.recordedBy.toLowerCase().includes(q) ||
          f.date.toLowerCase().includes(q) ||
          (f.referenceNo || '').toLowerCase().includes(q) ||
          (f.counterparty || '').toLowerCase().includes(q) ||
          (f.paymentMethod || '').toLowerCase().includes(q) ||
          deptName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const handleAddFinance = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setErrorMsg('');
      setSavedMsg('');
      try {
        const payload = {
          date: finDate,
          type: finType,
          category: finCat.trim() || (finType === 'pemasukan' ? 'Iuran Anggota Payroll' : 'Operasional Sekretariat'),
          description: finDesc.trim(),
          amount: Number(finAmount),
          paymentMethod: finPaymentMethod,
          referenceNo: finRefNo.trim() || undefined,
          counterparty: finCounterparty.trim() || undefined,
          departmentId: finDeptId !== 'umum' ? finDeptId : undefined,
          notes: finNotes.trim() || undefined,
        };
        if (editingFinId) {
          await api.adminUpdateFinance(editingFinId, payload);
          setSavedMsg('Perubahan transaksi kas berhasil disimpan.');
        } else {
          await api.adminCreateFinance(payload);
          setSavedMsg('Transaksi kas detail berhasil dicatat ke Buku Kas Serikat.');
        }
        resetFinanceForm(finType);
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan transaksi keuangan.');
      } finally {
        setBusy(false);
      }
    };

    const handleDeleteFinance = async (id: string) => {
      setBusy(true);
      setErrorMsg('');
      setSavedMsg('');
      try {
        await api.adminDeleteFinance(id);
        if (editingFinId === id) {
          resetFinanceForm(finType);
        }
        setConfirmDeleteFinId(null);
        setSavedMsg('Transaksi kas berhasil dihapus.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus transaksi kas.');
      } finally {
        setBusy(false);
      }
    };

    const handleExportFinanceCsv = () => {
      const headers = [
        'Tanggal',
        'No. Bukti',
        'Jenis',
        'Kategori',
        'Metode Pembayaran',
        'Sumber / Penerima',
        'Departemen',
        'Keterangan',
        'Catatan Audit',
        'Pencatat',
        'Nominal (Rp)',
      ];
      const rows = filteredFinance.map((f) => [
        f.date,
        f.referenceNo || '-',
        f.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
        f.category,
        f.paymentMethod || 'Transfer Bank',
        f.counterparty || '-',
        f.departmentId ? departmentById.get(f.departmentId)?.name || '-' : 'Umum / Lintas Unit',
        f.description,
        f.notes || '-',
        f.recordedBy,
        f.type === 'pemasukan' ? f.amount : -f.amount,
      ]);
      const lines = [headers, ...rows].map((row) => row.map((c) => sanitizeCsvCell(c)).join(','));
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kas-spm-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    };

    // Dues stats & handlers
    const duesList = data.dues || [];
    const lunasDues = duesList.filter((d) => d.status === 'Lunas');
    const pendingDues = duesList.filter((d) => d.status === 'Menunggu Verifikasi');
    const overdueDues = duesList.filter((d) => d.status === 'Tertunggak');
    const totalCollectedDues = lunasDues.reduce((s, d) => s + d.amount, 0);

    const eligibleMembers = data.users.filter(
      (u) =>
        u.id !== 'usr-superadmin' &&
        u.username?.toLowerCase() !== 'administrator' &&
        u.memberId?.toUpperCase() !== 'SPM-ADM-0000' &&
        u.status === 'aktif'
    );
    const filteredDues = duesList.filter((d) => {
      if (duesStatusFilter !== 'Semua' && d.status !== duesStatusFilter) return false;
      if (duesSearch.trim()) {
        const q = duesSearch.trim().toLowerCase();
        if (!d.memberName.toLowerCase().includes(q) && !d.period.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const handleAutoGenerateDues = async () => {
      setBusy(true);
      setErrorMsg('');
      setSavedMsg('');
      try {
        const res = await api.adminAutoSyncUsers('generate_dues');
        setSavedMsg(`Sinkronisasi tagihan iuran periode ${res.period} selesai (${res.duesCreatedCount} tagihan baru dibuat).`);
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat tagihan iuran otomatis.');
      } finally {
        setBusy(false);
      }
    };

    const handleCreateDues = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!duesUserId) {
        setErrorMsg('Pilih anggota terlebih dahulu.');
        return;
      }
      setBusy(true);
      setErrorMsg('');
      setSavedMsg('');
      try {
        await api.adminCreateDues({
          userId: duesUserId,
          period: duesPeriod,
          amount: Number(duesAmount),
          method: duesMethod,
          status: duesStatus,
        });
        setSavedMsg(
          duesStatus === 'Lunas'
            ? 'Tagihan iuran anggota ditambahkan & otomatis tercatat ke Saldo Kas Serikat.'
            : 'Tagihan iuran anggota berhasil ditambahkan.'
        );
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan catatan iuran.');
      } finally {
        setBusy(false);
      }
    };

    const handleUpdateDuesStatus = async (id: string, status: DuesRecord['status']) => {
      setBusy(true);
      setErrorMsg('');
      setSavedMsg('');
      try {
        await api.adminUpdateDues(id, { status });
        setSavedMsg(
          status === 'Lunas'
            ? 'Status iuran diperbarui menjadi "Lunas" & saldo kas diperbarui otomatis.'
            : `Status iuran diperbarui menjadi "${status}" & buku kas disinkronkan.`
        );
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status iuran.');
      } finally {
        setBusy(false);
      }
    };

    const handleDeleteDues = async (id: string) => {
      setBusy(true);
      setErrorMsg('');
      setSavedMsg('');
      try {
        await api.adminDeleteDues(id);
        setConfirmDeleteDuesId(null);
        setSavedMsg('Catatan iuran berhasil dihapus & buku kas disinkronkan.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus catatan iuran.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Manajemen Keuangan & Iuran Anggota</h1>
            <p className="text-sm text-slate-500">
              Buku kas pemasukan iuran, dana solidaritas sosial, operasional sekretariat, serta verifikasi iuran bulanan anggota.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 self-start">
            <button
              type="button"
              onClick={() => setFinTab('kas')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                finTab === 'kas' ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Buku Kas Serikat
            </button>
            <button
              type="button"
              onClick={() => setFinTab('iuran')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                finTab === 'iuran' ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Iuran Anggota ({duesList.length})
            </button>
          </div>
        </div>

        {savedMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {savedMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {finTab === 'kas' ? (
          <>
            <div className="grid grid-cols-1 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3">
              <div className="p-5">
                <p className="text-xs text-slate-500">Total Pemasukan</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                  Rp {totalIncome.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-slate-500">Total Pengeluaran</p>
                <p className="mt-1 font-mono text-2xl font-bold text-red-700 tabular-nums">
                  Rp {totalExpense.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-slate-500">Saldo Kas Bersih</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  Rp {balance.toLocaleString('id-ID')}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Sinkron otomatis dengan {lunasDues.length} iuran lunas &amp; transaksi kas
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form onSubmit={handleAddFinance} className="lg:col-span-4 space-y-3.5 rounded-xl border border-slate-200 bg-white p-6 self-start">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {editingFinId ? 'Ubah Transaksi Kas' : 'Catat Transaksi Kas'}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {editingFinId
                        ? 'Perbarui rincian transaksi yang sudah tercatat.'
                        : 'Input detail kas masuk/keluar beserta bukti & pos unit.'}
                    </p>
                  </div>
                  {editingFinId && (
                    <button
                      type="button"
                      onClick={() => resetFinanceForm(finType)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <X className="h-3 w-3" />
                      Batal
                    </button>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">1. Jenis Arus Kas</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFinType('pemasukan');
                        setFinCat(FINANCE_INCOME_CATEGORIES[0]);
                        setFinPaymentMethod('Potong Gaji (Payroll)');
                      }}
                      className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                        finType === 'pemasukan' ? 'border-emerald-700 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      + Pemasukan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFinType('pengeluaran');
                        setFinCat(FINANCE_EXPENSE_CATEGORIES[0]);
                        setFinPaymentMethod('Transfer Bank');
                      }}
                      className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                        finType === 'pengeluaran' ? 'border-red-700 bg-red-50 text-red-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      - Pengeluaran
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">2. Tanggal Transaksi</label>
                    <input
                      type="date"
                      required
                      value={finDate}
                      onChange={(e) => setFinDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">No. Bukti / Ref</label>
                      <button
                        type="button"
                        onClick={() => setFinRefNo(buildSuggestedRefNo(finType, finDate))}
                        className="text-[10px] font-semibold text-blue-900 hover:underline"
                      >
                        Otomatis
                      </button>
                    </div>
                    <input
                      type="text"
                      value={finRefNo}
                      onChange={(e) => setFinRefNo(e.target.value)}
                      placeholder={buildSuggestedRefNo(finType, finDate)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">3. Kategori Pos Anggaran</label>
                  <select
                    value={
                      (finType === 'pemasukan' ? FINANCE_INCOME_CATEGORIES : FINANCE_EXPENSE_CATEGORIES).includes(finCat)
                        ? finCat
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setFinCat('');
                      } else {
                        setFinCat(e.target.value);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    {(finType === 'pemasukan' ? FINANCE_INCOME_CATEGORIES : FINANCE_EXPENSE_CATEGORIES).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__custom__">+ Tulis Kategori Khusus...</option>
                  </select>
                  {!(finType === 'pemasukan' ? FINANCE_INCOME_CATEGORIES : FINANCE_EXPENSE_CATEGORIES).includes(finCat) && (
                    <input
                      type="text"
                      required
                      value={finCat}
                      onChange={(e) => setFinCat(e.target.value)}
                      placeholder="Masukkan nama pos anggaran..."
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">4. Metode Pembayaran</label>
                    <select
                      value={finPaymentMethod}
                      onChange={(e) => setFinPaymentMethod(e.target.value as NonNullable<FinanceEntry['paymentMethod']>)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                    >
                      {FINANCE_PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {method}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {finType === 'pemasukan' ? 'Sumber Dana' : 'Penerima / Vendor'}
                    </label>
                    <input
                      type="text"
                      value={finCounterparty}
                      onChange={(e) => setFinCounterparty(e.target.value)}
                      placeholder={finType === 'pemasukan' ? 'HRD / Anggota / Donatur' : 'Penerima / Vendor / Toko'}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">5. Unit / Departemen Terkait</label>
                  <select
                    value={finDeptId}
                    onChange={(e) => setFinDeptId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="umum">Umum / Seluruh Organisasi</option>
                    {data.departments
                      .filter((d) => d.active)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} · {d.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">6. Nominal Transaksi (Rp)</label>
                    {finType === 'pemasukan' && activeUsersCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const duesTotal = activeUsersCount * (data.settings.monthlyDuesAmount || 25000);
                          setFinAmount(String(duesTotal));
                          if (!finDesc.trim()) {
                            const periodLabel = new Date(finDate || Date.now()).toLocaleDateString('id-ID', {
                              month: 'long',
                              year: 'numeric',
                            });
                            setFinDesc(
                              `Penerimaan kolektif iuran ${periodLabel} (${activeUsersCount} anggota aktif × Rp ${(
                                data.settings.monthlyDuesAmount || 25000
                              ).toLocaleString('id-ID')})`
                            );
                          }
                        }}
                        className="text-[10px] font-semibold text-blue-900 hover:underline"
                      >
                        Hitung {activeUsersCount} Anggota Aktif
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={500}
                    value={finAmount}
                    onChange={(e) => setFinAmount(e.target.value)}
                    placeholder="Contoh: 250000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-semibold focus:border-blue-900 focus:outline-hidden"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[25000, 100000, 250000, 500000, 1000000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFinAmount(String(preset))}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700 hover:border-blue-900 hover:text-blue-900"
                      >
                        {preset >= 1000000 ? `${preset / 1000000} jt` : `${preset / 1000} rb`}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const parsedNominal = Number(finAmount);
                  if (!Number.isFinite(parsedNominal) || parsedNominal <= 0) return null;
                  const originalEntry = editingFinId
                    ? data.financeEntries.find((item) => item.id === editingFinId)
                    : undefined;
                  const baseBeforeEdit = originalEntry
                    ? balance - (originalEntry.type === 'pemasukan' ? originalEntry.amount : -originalEntry.amount)
                    : balance;
                  const projectedBalance =
                    baseBeforeEdit + (finType === 'pemasukan' ? parsedNominal : -parsedNominal);
                  return (
                    <div
                      className={`rounded-lg border px-3 py-2 text-[11px] ${
                        projectedBalance < 0
                          ? 'border-red-200 bg-red-50 text-red-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>Estimasi Saldo Kas Setelah Simpan:</span>
                        <span className="font-mono font-bold tabular-nums">
                          Rp {projectedBalance.toLocaleString('id-ID')}
                        </span>
                      </div>
                      {projectedBalance < 0 && (
                        <p className="mt-0.5 text-[10px] font-medium text-red-700">
                          Perhatian: pengeluaran melebihi saldo kas bersih saat ini.
                        </p>
                      )}
                    </div>
                  );
                })()}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">7. Uraian &amp; Rincian Transaksi</label>
                  <textarea
                    rows={3}
                    required
                    value={finDesc}
                    onChange={(e) => setFinDesc(e.target.value)}
                    placeholder="Jelaskan keperluan, periode, atau rincian transaksi..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">8. Catatan Audit / Lampiran (Opsional)</label>
                  <input
                    type="text"
                    value={finNotes}
                    onChange={(e) => setFinNotes(e.target.value)}
                    placeholder="Mis. Disetujui rapat pengurus / nomor kwitansi fisik..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-blue-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                >
                  {busy
                    ? 'Menyimpan...'
                    : editingFinId
                      ? 'Simpan Perubahan Transaksi'
                      : 'Simpan Transaksi Kas'}
                </button>
              </form>

              <div className="lg:col-span-8 space-y-3">
                <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={finSearch}
                      onChange={(e) => setFinSearch(e.target.value)}
                      placeholder="Cari no. bukti, kategori, sumber/penerima, atau uraian..."
                      className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
                    />
                  </div>
                  <select
                    value={finTypeFilter}
                    onChange={(e) => setFinTypeFilter(e.target.value as 'all' | 'pemasukan' | 'pengeluaran')}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="all">Semua Jenis</option>
                    <option value="pemasukan">Pemasukan</option>
                    <option value="pengeluaran">Pengeluaran</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportFinanceCsv}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Ekspor CSV
                  </button>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-3">Tanggal &amp; Bukti</th>
                          <th className="px-4 py-3">Rincian &amp; Pos Anggaran</th>
                          <th className="px-4 py-3">Pencatat &amp; Metode</th>
                          <th className="px-4 py-3 text-right">Nominal</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredFinance.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                              Belum ada transaksi kas yang sesuai dengan filter.
                            </td>
                          </tr>
                        ) : (
                          filteredFinance.map((f) => {
                            const deptName = f.departmentId ? departmentById.get(f.departmentId)?.name : undefined;
                            return (
                              <tr key={f.id} className={editingFinId === f.id ? 'bg-blue-50/40' : undefined}>
                                <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap align-top">
                                  <p>{f.date}</p>
                                  {f.referenceNo && (
                                    <p className="mt-0.5 text-[11px] font-semibold text-blue-900">{f.referenceNo}</p>
                                  )}
                                </td>
                                <td className="px-4 py-3 align-top">
                                  <p className="font-semibold text-slate-900">{f.category}</p>
                                  <p className="text-xs text-slate-600">{f.description}</p>
                                  {(f.counterparty || deptName || f.notes) && (
                                    <p className="mt-1 text-[11px] text-slate-500">
                                      {[
                                        f.counterparty
                                          ? `${f.type === 'pemasukan' ? 'Dari' : 'Kepada'}: ${f.counterparty}`
                                          : '',
                                        deptName ? `Unit: ${deptName}` : '',
                                        f.notes ? `Catatan: ${f.notes}` : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600 align-top">
                                  <p className="font-medium text-slate-800">{f.recordedBy}</p>
                                  <p className="text-[11px] text-slate-500">{f.paymentMethod || 'Transfer Bank'}</p>
                                </td>
                                <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap align-top ${
                                  f.type === 'pemasukan' ? 'text-emerald-700' : 'text-red-700'
                                }`}>
                                  {f.type === 'pemasukan' ? '+' : '-'} Rp {f.amount.toLocaleString('id-ID')}
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap align-top">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => startEditFinance(f)}
                                      title="Edit Transaksi Kas"
                                      className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    {confirmDeleteFinId === f.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleDeleteFinance(f.id)}
                                          className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                        >
                                          Yakin
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteFinId(null)}
                                          className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600"
                                        >
                                          Batal
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteFinId(f.id)}
                                        title="Hapus Transaksi Kas"
                                        className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-6">
            {/* KPI Iuran */}
            <div className="grid grid-cols-1 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3">
              <div className="p-5">
                <p className="text-xs text-slate-500">Iuran Lunas ({lunasDues.length} catatan)</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                  Rp {totalCollectedDues.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-slate-500">Menunggu Verifikasi</p>
                <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                  {pendingDues.length} Tagihan
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-slate-500">Status Tertunggak</p>
                <p className="mt-1 font-mono text-2xl font-bold text-red-700 tabular-nums">
                  {overdueDues.length} Tagihan
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form onSubmit={handleCreateDues} className="lg:col-span-4 space-y-3 rounded-xl border border-slate-200 bg-white p-6 self-start">
                <h2 className="text-base font-bold text-slate-900">Catat Tagihan Iuran Manual</h2>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Anggota</label>
                  <select
                    required
                    value={duesUserId}
                    onChange={(e) => setDuesUserId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">-- Pilih Anggota Aktif --</option>
                    {eligibleMembers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.memberId} · {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Periode Tagihan</label>
                  <input
                    type="text"
                    required
                    value={duesPeriod}
                    onChange={(e) => setDuesPeriod(e.target.value)}
                    placeholder="Contoh: Desember 2026"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={duesAmount}
                    onChange={(e) => setDuesAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Metode</label>
                    <select
                      value={duesMethod}
                      onChange={(e) => setDuesMethod(e.target.value as DuesRecord['method'])}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    >
                      <option value="Potong Gaji (Payroll)">Potong Gaji (Payroll)</option>
                      <option value="Transfer Rekening SPM">Transfer Rekening SPM</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                    <select
                      value={duesStatus}
                      onChange={(e) => setDuesStatus(e.target.value as DuesRecord['status'])}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    >
                      <option value="Lunas">Lunas</option>
                      <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                      <option value="Tertunggak">Tertunggak</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-blue-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                >
                  Simpan Tagihan Iuran
                </button>
              </form>

              <div className="lg:col-span-8 space-y-3">
                <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={duesSearch}
                      onChange={(e) => setDuesSearch(e.target.value)}
                      placeholder="Cari nama anggota atau periode..."
                      className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
                    />
                  </div>
                  <select
                    value={duesStatusFilter}
                    onChange={(e) => setDuesStatusFilter(e.target.value as 'Semua' | DuesRecord['status'])}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Lunas">Lunas</option>
                    <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                    <option value="Tertunggak">Tertunggak</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAutoGenerateDues}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Buat Tagihan Bulan Ini
                  </button>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-3">Anggota</th>
                          <th className="px-4 py-3">Periode & Metode</th>
                          <th className="px-4 py-3 text-right">Nominal</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredDues.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                              Tidak ada catatan iuran anggota yang sesuai.
                            </td>
                          </tr>
                        ) : (
                          filteredDues.map((d) => (
                            <tr key={d.id}>
                              <td className="px-4 py-3 text-xs font-semibold text-slate-900">{d.memberName}</td>
                              <td className="px-4 py-3 text-xs">
                                <p className="font-medium text-slate-800">{d.period}</p>
                                <p className="text-slate-500">{d.method}{d.paidAt ? ` · Lunas ${d.paidAt}` : ''}</p>
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                Rp {d.amount.toLocaleString('id-ID')}
                              </td>
                              <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                                <span
                                  className={
                                    d.status === 'Lunas'
                                      ? 'text-emerald-700'
                                      : d.status === 'Menunggu Verifikasi'
                                        ? 'text-amber-700'
                                        : 'text-red-700'
                                  }
                                >
                                  {d.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {d.status !== 'Lunas' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleUpdateDuesStatus(d.id, 'Lunas')}
                                      className="inline-flex items-center gap-1 rounded border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      Lunas
                                    </button>
                                  )}
                                  {d.status !== 'Tertunggak' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleUpdateDuesStatus(d.id, 'Tertunggak')}
                                      className="rounded border border-amber-200 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                                    >
                                      Tunggak
                                    </button>
                                  )}
                                  {confirmDeleteDuesId === d.id ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleDeleteDues(d.id)}
                                        className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                      >
                                        Yakin
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteDuesId(null)}
                                        className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600"
                                      >
                                        Batal
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteDuesId(d.id)}
                                      title="Hapus Catatan Iuran"
                                      className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'pengaturan') {
    const mediaPhotos = (data.mediaAssets || []).filter((item) => item.kind === 'photo');
    const resolvedPreviewUrl = resolveBrandLogoUrl(logoUrl);
    const isCustomLogo =
      logoUrl.trim() !== '' && logoUrl.trim() !== DEFAULT_BRAND_LOGO_URL;

    const handleSaveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setSavedMsg('');
      setErrorMsg('');
      try {
        await api.adminUpdateSettings({
          organizationName: orgName,
          shortName,
          logoUrl: logoUrl.trim() || DEFAULT_BRAND_LOGO_URL,
          companySector,
          activePeriod: period,
          chairmanName,
          chairmanWelcomeQuote: quote,
          monthlyDuesAmount: Number(duesAmt),
          monthlyMemberGrowthTarget: Number(growthTarget),
          secretariatAddress: address,
          officialEmail: email,
          officialPhone: phone,
          registrationOpen: regOpen,
          guestAllowedPages: guestPages,
        });
        setSavedMsg('Pengaturan sistem, logo organisasi, & hak akses tamu berhasil diperbarui.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui pengaturan sistem.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pengaturan Sistem &amp; Tampilan Beranda</h1>
          <p className="text-sm text-slate-500">
            Kelola slideshow gambar bergerak halaman depan, logo resmi serikat, identitas &amp; kepengurusan, nominal iuran, serta hak akses pengunjung Tamu.
          </p>
        </div>

        {/* Slideshow Gambar Bergerak Beranda: Dapat diatur langsung oleh Pengurus & Administrator */}
        <HeroSlideshowEditor
          settings={data.settings}
          mediaAssets={data.mediaAssets}
          onRefresh={onRefresh}
        />

        {currentUser.role !== 'admin' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-800">
            Pengaturan inti sistem (nominal iuran, logo utama, kontak sekretariat, &amp; hak akses tamu) hanya dapat diubah oleh akun <strong>Administrator</strong>. Pengurus tetap dapat mengatur slideshow foto bergerak halaman Beranda di atas atau melalui menu <strong>Galeri Media</strong>.
          </div>
        ) : (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            {savedMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                {savedMsg}
              </div>
            )}
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {/* 1. Logo & Identitas Visual */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-900">
                    <ImagePlus className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Logo & Identitas Visual Organisasi</h2>
                    <p className="text-xs text-slate-500">
                      Ditampilkan otomatis pada header website, halaman login, sidebar portal, favicon browser, dan KTA Digital PDF.
                    </p>
                  </div>
                </div>
                {isCustomLogo && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrl(DEFAULT_BRAND_LOGO_URL);
                      setLogoPreviewError(false);
                    }}
                    className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Logo Default
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 sm:items-start">
                <div className="sm:col-span-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center">
                  <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white p-1.5 shadow-xs">
                    {logoPreviewError ? (
                      <span className="text-xs font-bold text-blue-900">{shortName || 'SPM'}</span>
                    ) : (
                      <img
                        src={resolvedPreviewUrl}
                        alt={`Pratinjau Logo ${shortName || 'Organisasi'}`}
                        onError={() => setLogoPreviewError(true)}
                        className="h-full w-full rounded-full object-contain"
                      />
                    )}
                  </div>
                  <p className="mt-3 text-xs font-semibold text-slate-800">{shortName || 'SPM Farmasi'}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Pratinjau langsung logo aktif
                  </p>
                </div>

                <div className="sm:col-span-8 space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-950">
                      <Upload className="h-3.5 w-3.5" />
                      Unggah File Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleLogoFileUpload}
                        className="hidden"
                      />
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Format PNG/JPG/WebP/GIF (otomatis dioptimalkan ke ukuran ideal).
                    </span>
                  </div>

                  {mediaPhotos.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Atau Pilih dari Galeri Media Organisasi
                      </label>
                      <select
                        value={mediaPhotos.some((m) => m.url === logoUrl) ? logoUrl : ''}
                        onChange={(e) => {
                          if (e.target.value) {
                            setLogoUrl(e.target.value);
                            setLogoPreviewError(false);
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                      >
                        <option value="">-- Pilih aset gambar dari Galeri Media --</option>
                        {mediaPhotos.map((asset) => (
                          <option key={asset.id} value={asset.url}>
                            {asset.caption ? `${asset.name} (${asset.caption})` : asset.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      URL / Path Logo Kustom
                    </label>
                    <input
                      type="text"
                      value={logoUrl}
                      onChange={(e) => {
                        setLogoUrl(e.target.value);
                        setLogoPreviewError(false);
                      }}
                      placeholder="/assets/aistudio/srm_b437dc58.jpg atau https://..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Kosongkan atau klik Reset Logo Default untuk kembali menggunakan lambang resmi SPM awal.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Identitas & Kepengurusan Organisasi */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Identitas & Kepengurusan Organisasi</h2>
                  <p className="text-xs text-slate-500">
                    Nama resmi, singkatan merek, sektor industri, periode jabatan, dan sambutan pimpinan.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Resmi Organisasi</label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Singkat / Brand Header</label>
                  <input
                    type="text"
                    required
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    placeholder="Contoh: SPM Farmasi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Sektor / Perusahaan</label>
                  <input
                    type="text"
                    required
                    value={companySector}
                    onChange={(e) => setCompanySector(e.target.value)}
                    placeholder="Contoh: PT Nulab Pharmaceutical Indonesia"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Periode Kepengurusan Aktif</label>
                  <input
                    type="text"
                    required
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    placeholder="Contoh: 2024–2027"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Ketua Umum</label>
                  <input
                    type="text"
                    required
                    value={chairmanName}
                    onChange={(e) => setChairmanName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kutipan Sambutan Ketua</label>
                <textarea
                  rows={3}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </section>

            {/* 3. Iuran, Target & Pendaftaran */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Iuran, Target Pertumbuhan & Pendaftaran</h2>
                  <p className="text-xs text-slate-500">
                    Parameter standar iuran payroll bulanan, target rekrutmen bulanan, dan status registrasi mandiri.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Iuran Bulanan Standar (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={duesAmt}
                    onChange={(e) => setDuesAmt(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Target Pertumbuhan Anggota / Bulan
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={growthTarget}
                    onChange={(e) => setGrowthTarget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Digunakan sebagai tolok ukur pencapaian anggota baru pada grafik dashboard admin.
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regOpen}
                  onChange={(e) => setRegOpen(e.target.checked)}
                />
                Buka Pendaftaran Anggota Baru Mandiri di Website (Form Daftar Akun)
              </label>
            </section>

            {/* 4. Kontak & Sekretariat Resmi */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Mail className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Kontak & Alamat Sekretariat Resmi</h2>
                  <p className="text-xs text-slate-500">
                    Informasi saluran advokasi, email resmi, dan lokasi sekretariat yang tampil di website publik & footer.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email Resmi Sekretariat</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nomor Telepon / WA Advokasi</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Alamat Lengkap Sekretariat</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </section>

            {/* 5. Hak Akses Tamu */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Halaman Publik yang Diizinkan untuk Tamu (Belum Login)</h2>
                  <p className="text-xs text-slate-500">
                    Pengunjung yang masuk tanpa login berstatus Tamu dan hanya dapat membuka halaman yang dicentang di bawah ini.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {GUEST_PAGE_OPTIONS.map((opt) => {
                  const checked = guestPages.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs transition-colors ${
                        checked ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-white'
                      } ${opt.key === 'beranda' ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer hover:border-slate-300'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={opt.key === 'beranda'}
                        onChange={() => toggleGuestPage(opt.key)}
                        className="mt-0.5"
                      />
                      <div>
                        <p className="font-semibold text-slate-900">{opt.label}</p>
                        <p className="mt-0.5 text-slate-500">{opt.desc}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                {busy ? 'Menyimpan...' : 'Simpan Pengaturan Sistem'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // LOG AKTIVITAS & LOG LOGIN USER
  const isOwnerAdmin =
    currentUser.id === 'usr-superadmin' ||
    currentUser.username?.toLowerCase() === 'administrator' ||
    currentUser.memberId?.toUpperCase() === 'SPM-ADM-0000' ||
    currentUser.email?.toLowerCase() === 'administrator@spmfarmasi.or.id';

  if (!isOwnerAdmin) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-slate-800">Akses Log Aktivitas Dibatasi</p>
        <p className="mt-1 text-xs text-slate-500">
          Halaman log aktivitas dan riwayat login hanya tersedia untuk akun pemilik sistem.
        </p>
      </div>
    );
  }

  const loginLogs = data.loginLogs || [];
  const auditLogs = data.auditLogs || [];
  const todayDateStr = new Date().toISOString().slice(0, 10);

  const userByIdMap = new Map(data.users.map((u) => [u.id, u]));
  const userByNameMap = new Map(data.users.map((u) => [u.name.trim().toLowerCase(), u]));
  const deptByIdMap = new Map(data.departments.map((d) => [d.id, d]));

  const loginSuccessCount = loginLogs.filter((l) => l.status === 'Berhasil').length;
  const loginFailCount = loginLogs.filter((l) => l.status === 'Gagal').length;
  const loginOnlyCount = loginLogs.filter((l) => l.event === 'Login').length;
  const logoutOnlyCount = loginLogs.filter((l) => l.event === 'Logout').length;
  const uniqueLoggedInUsers = new Set(
    loginLogs.filter((l) => l.status === 'Berhasil' && l.userId && l.userId !== 'unknown').map((l) => l.userId)
  ).size;
  const failedIpCount = new Set(
    loginLogs.filter((l) => l.status === 'Gagal' && l.ipAddress).map((l) => l.ipAddress)
  ).size;
  const latestFailedLog = loginLogs.find((l) => l.status === 'Gagal');
  const todayLoginCount = loginLogs.filter((l) => l.timestamp.startsWith(todayDateStr)).length;
  const todayAuditCount = auditLogs.filter((l) => l.timestamp.startsWith(todayDateStr)).length;
  const uniqueAuditActors = new Set(auditLogs.map((l) => l.actorName).filter(Boolean)).size;
  const loginSuccessRate =
    loginLogs.length > 0 ? ((loginSuccessCount / loginLogs.length) * 100).toFixed(1) : '0.0';

  const q = loginSearch.trim().toLowerCase();
  const filteredLoginLogs = loginLogs.filter((l) => {
    const matchStatus = loginFilterStatus === 'Semua' || l.status === loginFilterStatus;
    const matchEvent = loginFilterEvent === 'Semua' || l.event === loginFilterEvent;
    const matchRole = loginFilterRole === 'Semua' || l.role.toLowerCase() === loginFilterRole.toLowerCase();
    const matchDate = !loginDateFilter || l.timestamp.startsWith(loginDateFilter);
    const uaInfo = parseUserAgentSummary(l.userAgent);
    const linkedUser = userByIdMap.get(l.userId);
    const linkedDept = linkedUser ? deptByIdMap.get(linkedUser.departmentId) : undefined;
    const matchQuery =
      !q ||
      l.identifier.toLowerCase().includes(q) ||
      l.name.toLowerCase().includes(q) ||
      l.memberId.toLowerCase().includes(q) ||
      l.ipAddress.toLowerCase().includes(q) ||
      l.reason.toLowerCase().includes(q) ||
      l.userAgent.toLowerCase().includes(q) ||
      uaInfo.browser.toLowerCase().includes(q) ||
      uaInfo.os.toLowerCase().includes(q) ||
      (linkedDept?.name || '').toLowerCase().includes(q);
    return matchStatus && matchEvent && matchRole && matchDate && matchQuery;
  });

  const auditModulesList = Array.from(
    new Set(auditLogs.map((l) => classifyAuditModule(l.action).label))
  ).sort((a, b) => a.localeCompare(b, 'id'));
  const auditRolesList = Array.from(new Set(auditLogs.map((l) => l.actorRole).filter(Boolean)));

  const aq = auditSearch.trim().toLowerCase();
  const filteredAuditLogs = auditLogs.filter((l) => {
    const mod = classifyAuditModule(l.action).label;
    const matchRole =
      auditFilterRole === 'Semua' || l.actorRole.toLowerCase() === auditFilterRole.toLowerCase();
    const matchModule = auditFilterModule === 'Semua' || mod === auditFilterModule;
    const matchDate = !auditDateFilter || l.timestamp.startsWith(auditDateFilter);
    const matchQuery =
      !aq ||
      l.actorName.toLowerCase().includes(aq) ||
      l.actorRole.toLowerCase().includes(aq) ||
      l.action.toLowerCase().includes(aq) ||
      l.target.toLowerCase().includes(aq) ||
      l.timestamp.toLowerCase().includes(aq) ||
      mod.toLowerCase().includes(aq);
    return matchRole && matchModule && matchDate && matchQuery;
  });

  const hasLoginFilters =
    loginFilterStatus !== 'Semua' ||
    loginFilterEvent !== 'Semua' ||
    loginFilterRole !== 'Semua' ||
    loginDateFilter !== '' ||
    loginSearch.trim() !== '';

  const hasAuditFilters =
    auditFilterRole !== 'Semua' ||
    auditFilterModule !== 'Semua' ||
    auditDateFilter !== '' ||
    auditSearch.trim() !== '';

  const handleExportLogsCsv = () => {
    if (logTab === 'login') {
      const headers = [
        'ID Log',
        'Waktu',
        'Identitas Login',
        'Nama Pengguna',
        'No. KTA',
        'Peran',
        'Departemen',
        'Aktivitas',
        'Status',
        'Keterangan',
        'Alamat IP',
        'Perangkat',
        'OS',
        'Browser',
        'User-Agent Lengkap',
      ];
      const rows = filteredLoginLogs.map((l) => {
        const ua = parseUserAgentSummary(l.userAgent);
        const linkedUser = userByIdMap.get(l.userId);
        const deptName = linkedUser ? deptByIdMap.get(linkedUser.departmentId)?.name || '-' : '-';
        return [
          sanitizeCsvCell(l.id),
          sanitizeCsvCell(l.timestamp),
          sanitizeCsvCell(l.identifier),
          sanitizeCsvCell(l.name),
          sanitizeCsvCell(l.memberId),
          sanitizeCsvCell(l.role),
          sanitizeCsvCell(deptName),
          sanitizeCsvCell(l.event),
          sanitizeCsvCell(l.status),
          sanitizeCsvCell(l.reason),
          sanitizeCsvCell(l.ipAddress),
          sanitizeCsvCell(ua.deviceType),
          sanitizeCsvCell(ua.os),
          sanitizeCsvCell(ua.browser),
          sanitizeCsvCell(l.userAgent),
        ].join(',');
      });
      const csv = '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `log-login-spm-${todayDateStr}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      return;
    }

    const headers = ['ID Audit', 'Waktu', 'Aktor', 'Peran Aktor', 'Modul', 'Aksi', 'Objek Target'];
    const rows = filteredAuditLogs.map((l) =>
      [
        sanitizeCsvCell(l.id),
        sanitizeCsvCell(l.timestamp),
        sanitizeCsvCell(l.actorName),
        sanitizeCsvCell(l.actorRole),
        sanitizeCsvCell(classifyAuditModule(l.action).label),
        sanitizeCsvCell(l.action),
        sanitizeCsvCell(l.target),
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `log-aktivitas-sistem-spm-${todayDateStr}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleRefreshLogs = async () => {
    setBusy(true);
    try {
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const selectedLoginLinkedUser = selectedLoginLog ? userByIdMap.get(selectedLoginLog.userId) : undefined;
  const selectedLoginLinkedDept = selectedLoginLinkedUser
    ? deptByIdMap.get(selectedLoginLinkedUser.departmentId)
    : undefined;
  const selectedAuditLinkedUser = selectedAuditLog
    ? userByNameMap.get(selectedAuditLog.actorName.trim().toLowerCase())
    : undefined;
  const selectedAuditLinkedDept = selectedAuditLinkedUser
    ? deptByIdMap.get(selectedAuditLinkedUser.departmentId)
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-900">
            <ShieldCheck className="h-3.5 w-3.5" />
            Pemantauan Eksklusif Akun Utama
          </div>
          <h1 className="mt-1.5 text-xl font-bold text-slate-900">
            Log Aktivitas &amp; Riwayat Login User (Detail Forensik)
          </h1>
          <p className="text-sm text-slate-500">
            Rekaman rinci setiap sesi login, logout, percobaan gagal, alamat IP, informasi perangkat, serta jejak audit seluruh perubahan data sistem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            disabled={busy}
            onClick={handleRefreshLogs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
          <button
            type="button"
            disabled={logTab === 'login' ? filteredLoginLogs.length === 0 : filteredAuditLogs.length === 0}
            onClick={handleExportLogsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV ({logTab === 'login' ? filteredLoginLogs.length : filteredAuditLogs.length})
          </button>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setLogTab('login')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                logTab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Log Login User ({loginLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setLogTab('audit')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                logTab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Log Aktivitas Sistem ({auditLogs.length})
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan Statistik Log */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Total Riwayat Sesi</p>
            <History className="h-4 w-4 text-blue-900" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loginLogs.length.toLocaleString('id-ID')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Login: <span className="font-semibold text-slate-700">{loginOnlyCount}</span> · Logout:{' '}
            <span className="font-semibold text-slate-700">{logoutOnlyCount}</span> · Rasio Sukses{' '}
            <span className="font-mono font-semibold text-emerald-700">{loginSuccessRate}%</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Sesi Berhasil &amp; Akun Unik</p>
            <UserCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {loginSuccessCount.toLocaleString('id-ID')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {uniqueLoggedInUsers} akun unik · Hari ini:{' '}
            <span className="font-mono font-semibold text-slate-700">{todayLoginCount}</span> catatan
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            loginFailCount > 0 ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">Percobaan Login Gagal</p>
            <AlertTriangle
              className={`h-4 w-4 ${loginFailCount > 0 ? 'text-red-600' : 'text-slate-400'}`}
            />
          </div>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              loginFailCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {loginFailCount.toLocaleString('id-ID')}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500">
            {latestFailedLog
              ? `${failedIpCount} IP · Terakhir: @${latestFailedLog.identifier} (${latestFailedLog.timestamp.slice(0, 16)})`
              : 'Tidak ada percobaan login gagal tercatat'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Jejak Audit Sistem</p>
            <Activity className="h-4 w-4 text-blue-900" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {auditLogs.length.toLocaleString('id-ID')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {uniqueAuditActors} aktor aktif · Hari ini:{' '}
            <span className="font-mono font-semibold text-slate-700">{todayAuditCount}</span> aksi
          </p>
        </div>
      </div>

      {logTab === 'login' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['Semua', 'Berhasil', 'Gagal'] as const).map((statusOpt) => {
                  const countForStatus =
                    statusOpt === 'Semua'
                      ? loginLogs.length
                      : statusOpt === 'Berhasil'
                        ? loginSuccessCount
                        : loginFailCount;
                  return (
                    <button
                      key={statusOpt}
                      type="button"
                      onClick={() => setLoginFilterStatus(statusOpt)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        loginFilterStatus === statusOpt
                          ? 'border-blue-900 bg-blue-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {statusOpt} ({countForStatus})
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  Menampilkan <strong className="text-slate-900">{filteredLoginLogs.length}</strong> dari{' '}
                  {loginLogs.length} catatan
                </span>
                {hasLoginFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setLoginFilterStatus('Semua');
                      setLoginFilterEvent('Semua');
                      setLoginFilterRole('Semua');
                      setLoginDateFilter('');
                      setLoginSearch('');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
              <div className="relative lg:col-span-5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={loginSearch}
                  onChange={(e) => setLoginSearch(e.target.value)}
                  placeholder="Cari username, nama, No. KTA, departemen, IP, OS/browser..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <select
                value={loginFilterEvent}
                onChange={(e) => setLoginFilterEvent(e.target.value as 'Semua' | 'Login' | 'Logout')}
                aria-label="Filter jenis aktivitas login"
                className="lg:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Aktivitas</option>
                <option value="Login">Hanya Login</option>
                <option value="Logout">Hanya Logout</option>
              </select>

              <select
                value={loginFilterRole}
                onChange={(e) => setLoginFilterRole(e.target.value)}
                aria-label="Filter peran pengguna"
                className="lg:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Peran</option>
                <option value="admin">Admin</option>
                <option value="pengurus">Pengurus</option>
                <option value="anggota">Anggota</option>
                <option value="tamu">Tamu</option>
              </select>

              <div className="flex items-center gap-1.5 lg:col-span-3">
                <input
                  type="date"
                  value={loginDateFilter}
                  onChange={(e) => setLoginDateFilter(e.target.value)}
                  aria-label="Filter tanggal log login"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLoginDateFilter((prev) => (prev === todayDateStr ? '' : todayDateStr))
                  }
                  className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold whitespace-nowrap ${
                    loginDateFilter === todayDateStr
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Hari Ini
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Waktu &amp; ID</th>
                  <th className="px-4 py-3">Identitas &amp; Unit Anggota</th>
                  <th className="px-4 py-3">Aktivitas &amp; Status</th>
                  <th className="px-4 py-3">IP &amp; Perangkat Terdeteksi</th>
                  <th className="px-4 py-3 text-right">Rincian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLoginLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                      Tidak ada catatan log login yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredLoginLogs.map((log) => {
                    const { date, time } = splitTimestamp(log.timestamp);
                    const ua = parseUserAgentSummary(log.userAgent);
                    const linkedUser = userByIdMap.get(log.userId);
                    const linkedDept = linkedUser ? deptByIdMap.get(linkedUser.departmentId) : undefined;
                    return (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedLoginLog(log)}
                        className="cursor-pointer transition-colors hover:bg-blue-50/40"
                      >
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {date}
                          </p>
                          {time && (
                            <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums">
                              <Clock className="h-3 w-3 text-slate-400" />
                              {time}
                            </p>
                          )}
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">{log.id}</p>
                        </td>

                        <td className="px-4 py-3 align-top text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{log.name}</span>
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-700">
                              {log.role}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                            <span className="font-mono text-blue-900">@{log.identifier}</span>
                            {log.memberId && log.memberId !== '-' && (
                              <span className="rounded border border-blue-100 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-900">
                                {log.memberId}
                              </span>
                            )}
                          </div>
                          {linkedDept && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
                              <Building2 className="h-3 w-3 text-slate-400" />
                              {linkedDept.name}
                              {linkedUser?.email ? ` · ${linkedUser.email}` : ''}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                log.event === 'Login'
                                  ? 'border-blue-200 bg-blue-50 text-blue-900'
                                  : 'border-slate-200 bg-slate-100 text-slate-700'
                              }`}
                            >
                              {log.event}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                log.status === 'Berhasil'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-red-200 bg-red-50 text-red-700'
                              }`}
                            >
                              {log.status}
                            </span>
                          </div>
                          <p className="mt-1.5 max-w-xs leading-relaxed text-slate-600">
                            {log.reason || '-'}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top text-xs">
                          <p className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 tabular-nums">
                            <Globe className="h-3 w-3 text-slate-400" />
                            {log.ipAddress || '-'}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                            <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-medium text-slate-700">
                              {ua.deviceType === 'Mobile' ? (
                                <Smartphone className="h-3 w-3 text-slate-500" />
                              ) : (
                                <Monitor className="h-3 w-3 text-slate-500" />
                              )}
                              {ua.deviceType} · {ua.os}
                            </span>
                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-slate-600">
                              {ua.browser}
                            </span>
                          </div>
                          <p
                            className="mt-1 max-w-xs truncate font-mono text-[10px] text-slate-400"
                            title={log.userAgent}
                          >
                            {log.userAgent}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLoginLog(log);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                Filter Jejak Audit Perubahan Data ({filteredAuditLogs.length} dari {auditLogs.length} catatan)
              </p>
              {hasAuditFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setAuditSearch('');
                    setAuditFilterRole('Semua');
                    setAuditFilterModule('Semua');
                    setAuditDateFilter('');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Filter
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
              <div className="relative lg:col-span-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Cari nama aktor, jenis aksi, atau objek target..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <select
                value={auditFilterModule}
                onChange={(e) => setAuditFilterModule(e.target.value)}
                aria-label="Filter modul aktivitas sistem"
                className="lg:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Modul ({auditLogs.length})</option>
                {auditModulesList.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>

              <select
                value={auditFilterRole}
                onChange={(e) => setAuditFilterRole(e.target.value)}
                aria-label="Filter peran aktor"
                className="lg:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Peran</option>
                {auditRolesList.map((roleOpt) => (
                  <option key={roleOpt} value={roleOpt}>
                    {roleOpt}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 lg:col-span-3">
                <input
                  type="date"
                  value={auditDateFilter}
                  onChange={(e) => setAuditDateFilter(e.target.value)}
                  aria-label="Filter tanggal audit log"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() =>
                    setAuditDateFilter((prev) => (prev === todayDateStr ? '' : todayDateStr))
                  }
                  className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold whitespace-nowrap ${
                    auditDateFilter === todayDateStr
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Hari Ini
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Waktu &amp; ID</th>
                  <th className="px-4 py-3">Aktor &amp; Unit</th>
                  <th className="px-4 py-3">Modul &amp; Aksi</th>
                  <th className="px-4 py-3">Objek Target &amp; Rincian</th>
                  <th className="px-4 py-3 text-right">Rincian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                      Tidak ada log aktivitas sistem yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((log) => {
                    const { date, time } = splitTimestamp(log.timestamp);
                    const mod = classifyAuditModule(log.action);
                    const matchedActor = userByNameMap.get(log.actorName.trim().toLowerCase());
                    const matchedDept = matchedActor
                      ? deptByIdMap.get(matchedActor.departmentId)
                      : undefined;
                    return (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedAuditLog(log)}
                        className="cursor-pointer transition-colors hover:bg-blue-50/40"
                      >
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {date}
                          </p>
                          {time && (
                            <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums">
                              <Clock className="h-3 w-3 text-slate-400" />
                              {time}
                            </p>
                          )}
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">{log.id}</p>
                        </td>

                        <td className="px-4 py-3 align-top text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{log.actorName}</span>
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-700">
                              {log.actorRole}
                            </span>
                          </div>
                          {(matchedActor || matchedDept) && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              {matchedActor?.memberId ? `${matchedActor.memberId}` : ''}
                              {matchedDept ? ` · ${matchedDept.name}` : ''}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-xs">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${mod.badgeClass}`}
                          >
                            {mod.label}
                          </span>
                          <p className="mt-1 font-semibold text-blue-950">{log.action}</p>
                        </td>

                        <td className="px-4 py-3 align-top text-xs text-slate-700">
                          <p className="max-w-md whitespace-pre-wrap break-words leading-relaxed">
                            {log.target || '-'}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAuditLog(log);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Detail Log Login User */}
      {selectedLoginLog && (
        <div
          onClick={() => setSelectedLoginLog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-login-log-title"
            className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-blue-900">
                  Inspeksi Rincian Log Sesi ({selectedLoginLog.id})
                </p>
                <h3 id="detail-login-log-title" className="mt-1 text-lg font-bold text-slate-900">
                  {selectedLoginLog.event} · {selectedLoginLog.name}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {selectedLoginLog.timestamp}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLoginLog(null)}
                aria-label="Tutup rincian log login"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const ua = parseUserAgentSummary(selectedLoginLog.userAgent);
              return (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Identitas Akun
                      </p>
                      <p>
                        <span className="text-slate-500">Username / Identifier:</span>{' '}
                        <strong className="font-mono text-slate-900">@{selectedLoginLog.identifier}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Nama Lengkap:</span>{' '}
                        <strong className="text-slate-900">{selectedLoginLog.name}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">No. KTA / User ID:</span>{' '}
                        <strong className="font-mono text-slate-900">
                          {selectedLoginLog.memberId} ({selectedLoginLog.userId})
                        </strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Peran Sistem:</span>{' '}
                        <strong className="uppercase text-slate-900">{selectedLoginLog.role}</strong>
                      </p>
                      {selectedLoginLinkedUser && (
                        <>
                          <p>
                            <span className="text-slate-500">Departemen:</span>{' '}
                            <strong className="text-slate-900">
                              {selectedLoginLinkedDept?.name || '-'}
                            </strong>
                          </p>
                          <p>
                            <span className="text-slate-500">Email / Status:</span>{' '}
                            <strong className="text-slate-900">
                              {selectedLoginLinkedUser.email} ({selectedLoginLinkedUser.status})
                            </strong>
                          </p>
                        </>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Hasil &amp; Jaringan Perangkat
                      </p>
                      <p>
                        <span className="text-slate-500">Status Sesi:</span>{' '}
                        <span
                          className={`font-bold ${
                            selectedLoginLog.status === 'Berhasil'
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }`}
                        >
                          {selectedLoginLog.status}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-500">Alamat IP:</span>{' '}
                        <strong className="font-mono text-slate-900">{selectedLoginLog.ipAddress}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Tipe Perangkat:</span>{' '}
                        <strong className="text-slate-900">{ua.deviceType}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Sistem Operasi:</span>{' '}
                        <strong className="text-slate-900">{ua.os}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Browser / Klien:</span>{' '}
                        <strong className="text-slate-900">{ua.browser}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Keterangan / Alasan Sistem
                    </p>
                    <p className="text-sm font-medium text-slate-800">{selectedLoginLog.reason || '-'}</p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-900 p-3.5 text-slate-100 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      User-Agent Lengkap
                    </p>
                    <p className="break-all font-mono text-[11px] leading-relaxed text-slate-200">
                      {selectedLoginLog.userAgent || '-'}
                    </p>
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setSelectedLoginLog(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Log Aktivitas Sistem */}
      {selectedAuditLog && (
        <div
          onClick={() => setSelectedAuditLog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-audit-log-title"
            className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-blue-900">
                  Inspeksi Jejak Audit Sistem ({selectedAuditLog.id})
                </p>
                <h3 id="detail-audit-log-title" className="mt-1 text-lg font-bold text-slate-900">
                  {selectedAuditLog.action}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {selectedAuditLog.timestamp}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAuditLog(null)}
                aria-label="Tutup rincian log aktivitas"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <p>
                  <span className="text-slate-500">Pelaku / Aktor:</span>{' '}
                  <strong className="text-slate-900">{selectedAuditLog.actorName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Peran Aktor:</span>{' '}
                  <strong className="uppercase text-slate-900">{selectedAuditLog.actorRole}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Kategori Modul:</span>{' '}
                  <strong className="text-blue-900">
                    {classifyAuditModule(selectedAuditLog.action).label}
                  </strong>
                </p>
                {selectedAuditLinkedUser && (
                  <p>
                    <span className="text-slate-500">Profil Anggota Tertaut:</span>{' '}
                    <strong className="text-slate-900">
                      {selectedAuditLinkedUser.memberId} · {selectedAuditLinkedDept?.name || '-'} (
                      {selectedAuditLinkedUser.email})
                    </strong>
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Objek Target &amp; Detail Perubahan
                </p>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
                  {selectedAuditLog.target || '-'}
                </p>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setSelectedAuditLog(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
