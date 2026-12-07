import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  LayoutDashboard,
  User,
  CreditCard,
  FileBadge,
  MessageSquarePlus,
  HelpCircle,
  Vote,
  MessagesSquare,
  Calendar,
  FolderOpen,
  Wallet,
  Bell,
  ArrowLeft,
  Shield,
  ShieldAlert,
  ShieldCheck,
  LogOut,
  Printer,
  Download,
  ScanLine,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  RefreshCw,
  Search,
  Menu,
  X,
  Loader2,
  Eye,
  EyeOff,
  KeyRound,
} from 'lucide-react';
import QRCode from 'qrcode';
import { assetUrl } from '../../lib/assetUrl';
import { resolveBrandLogoUrl } from '../../lib/brandLogo';
import { subscribeRealtimeUpdates } from '../../lib/realtime';
import { todayJakartaIso } from '../../lib/jakartaTime';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { api, PortalWorkspaceResponse } from '../../lib/api';
import { buildKtaQrPayload } from '../../lib/ktaCert';
import { computeKtaCertificateCode, downloadCertifiedKtaPdf } from '../../lib/ktaPdfExport';
import { PortalAdvocacyModules } from './PortalAdvocacyModules';
import { PortalCommunityModules } from './PortalCommunityModules';
import { PortalChatbotWidget } from './PortalChatbotWidget';

type KtaVerificationResponse = Awaited<ReturnType<typeof api.verifyKtaQr>>;

interface KtaScanHistoryEntry extends KtaVerificationResponse {
  id: string;
  rawInput: string;
}

interface QrVerificationToast {
  id: number;
  variant: 'valid' | 'invalid' | 'error';
  title: string;
  description: string;
  meta?: string;
}

const KTA_CELEBRATION_PARTICLES = [
  { id: 1, x: -72, y: -42, rotate: -145, color: 'bg-emerald-500', w: 'w-2.5', h: 'h-1.5', delay: 0.02 },
  { id: 2, x: -46, y: -64, rotate: 110, color: 'bg-amber-400', w: 'w-2', h: 'h-2', delay: 0.05 },
  { id: 3, x: -16, y: -74, rotate: -85, color: 'bg-teal-500', w: 'w-2.5', h: 'h-1.5', delay: 0.04 },
  { id: 4, x: 18, y: -72, rotate: 135, color: 'bg-emerald-400', w: 'w-2', h: 'h-2', delay: 0.03 },
  { id: 5, x: 48, y: -60, rotate: -120, color: 'bg-blue-700', w: 'w-2.5', h: 'h-1.5', delay: 0.06 },
  { id: 6, x: 76, y: -38, rotate: 160, color: 'bg-amber-400', w: 'w-2', h: 'h-2', delay: 0.02 },
  { id: 7, x: 88, y: -8, rotate: -95, color: 'bg-emerald-500', w: 'w-2.5', h: 'h-1.5', delay: 0.07 },
  { id: 8, x: 78, y: 28, rotate: 140, color: 'bg-teal-500', w: 'w-2', h: 'h-2', delay: 0.05 },
  { id: 9, x: 46, y: 48, rotate: -115, color: 'bg-blue-700', w: 'w-2.5', h: 'h-1.5', delay: 0.08 },
  { id: 10, x: -58, y: 40, rotate: 95, color: 'bg-emerald-500', w: 'w-2', h: 'h-2', delay: 0.06 },
  { id: 11, x: -82, y: 12, rotate: -155, color: 'bg-teal-400', w: 'w-2.5', h: 'h-1.5', delay: 0.04 },
  { id: 12, x: 112, y: -26, rotate: 180, color: 'bg-emerald-400', w: 'w-2', h: 'h-2', delay: 0.09 },
  { id: 13, x: 126, y: 10, rotate: -130, color: 'bg-amber-400', w: 'w-2.5', h: 'h-1.5', delay: 0.1 },
  { id: 14, x: 64, y: -76, rotate: 75, color: 'bg-teal-500', w: 'w-2', h: 'h-2', delay: 0.08 },
  { id: 15, x: -32, y: 54, rotate: -65, color: 'bg-amber-400', w: 'w-2', h: 'h-1.5', delay: 0.07 },
  { id: 16, x: 14, y: 56, rotate: 125, color: 'bg-emerald-500', w: 'w-2', h: 'h-2', delay: 0.09 },
];

export type PortalTab =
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

interface PortalSidebarAppProps {
  onBackToPublic: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

const PORTAL_REALTIME_SCOPES = [
  'users',
  'settings',
  'departments',
  'announcements',
  'aspirations',
  'complaints',
  'consultations',
  'polls',
  'forumThreads',
  'events',
  'documents',
  'pkbPeriods',
  'dues',
  'notifications',
] as const;

const PORTAL_MENU: { id: PortalTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard Anggota', icon: LayoutDashboard },
  { id: 'profil', label: 'Profil Saya', icon: User },
  { id: 'kta', label: 'Kartu Anggota Digital', icon: CreditCard },
  { id: 'keanggotaan', label: 'Data Keanggotaan', icon: FileBadge },
  { id: 'aspirasi', label: 'Aspirasi dan Pengaduan', icon: MessageSquarePlus },
  { id: 'konsultasi', label: 'Konsultasi dan Bantuan', icon: HelpCircle },
  { id: 'voting', label: 'Voting dan Polling', icon: Vote },
  { id: 'forum', label: 'Forum Diskusi', icon: MessagesSquare },
  { id: 'kegiatan', label: 'Kegiatan dan Pendaftaran', icon: Calendar },
  { id: 'dokumen', label: 'Dokumen Anggota', icon: FolderOpen },
  { id: 'iuran', label: 'Informasi Iuran', icon: Wallet },
  { id: 'notifikasi', label: 'Notifikasi', icon: Bell },
];

export const PortalSidebarApp: React.FC<PortalSidebarAppProps> = ({
  onBackToPublic,
  onOpenAdmin,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<PortalTab>('dashboard');
  const [workspace, setWorkspace] = useState<PortalWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Profile edit state
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePosition, setProfilePosition] = useState('');
  const [profileShift, setProfileShift] = useState<'Shift 1 (Pagi)' | 'Shift 2 (Siang)' | 'Shift 3 (Malam)' | 'Non-Shift (Office)'>('Shift 1 (Pagi)');
  const [profileDept, setProfileDept] = useState('');
  const [profileSaved, setProfileSaved] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);

  // Password change state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwSaved, setPwSaved] = useState('');
  const [pwError, setPwError] = useState('');

  const [pdfBusy, setPdfBusy] = useState(false);
  const [ktaFeedback, setKtaFeedback] = useState('');
  const [ktaError, setKtaError] = useState('');
  const [ktaSubView, setKtaSubView] = useState<'card' | 'scanner'>('card');
  const [ktaQrUrl, setKtaQrUrl] = useState<string>('');

  // Camera QR Scanner state & refs for KTA Digital verification
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const initialWorkspaceLoadedRef = useRef(false);
  const verifyingQrRef = useRef(false);
  const lastScannedRef = useRef<{ payload: string; ts: number }>({ payload: '', ts: 0 });
  const qrToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const prefersReducedMotion = useReducedMotion();
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [manualQrInput, setManualQrInput] = useState('');
  const [qrResult, setQrResult] = useState<KtaVerificationResponse | null>(null);
  const [qrResultSeq, setQrResultSeq] = useState(0);
  const [cameraValidFlash, setCameraValidFlash] = useState(false);
  const [qrHistory, setQrHistory] = useState<KtaScanHistoryEntry[]>([]);
  const [qrToast, setQrToast] = useState<QrVerificationToast | null>(null);

  const dismissQrToast = useCallback(() => {
    if (qrToastTimerRef.current) {
      clearTimeout(qrToastTimerRef.current);
      qrToastTimerRef.current = null;
    }
    setQrToast(null);
  }, []);

  const showQrToast = useCallback((payload: Omit<QrVerificationToast, 'id'>) => {
    if (qrToastTimerRef.current) {
      clearTimeout(qrToastTimerRef.current);
    }
    setQrToast({ ...payload, id: Date.now() });
    qrToastTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setQrToast(null);
      }
      qrToastTimerRef.current = null;
    }, 4500);
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const verifyQrPayload = useCallback(
    async (rawPayload: string) => {
      const trimmed = rawPayload.trim();
      if (!trimmed || verifyingQrRef.current) return;
      verifyingQrRef.current = true;
      setVerifyingQr(true);
      setCameraError('');
      try {
        const res = await api.verifyKtaQr(trimmed);
        if (!mountedRef.current) return;
        setQrResult(res);
        setQrResultSeq((prev) => prev + 1);
        if (res.valid) {
          setCameraValidFlash(true);
          setTimeout(() => {
            if (mountedRef.current) {
              setCameraValidFlash(false);
            }
          }, 1800);
          showQrToast({
            variant: 'valid',
            title: 'KTA Terverifikasi Valid',
            description: res.member
              ? `${res.member.name} (${res.member.memberId}) · ${res.statusLabel}`
              : res.reason,
            meta: `Kode ${res.certificateCode} · ${res.verifiedAt}`,
          });
        } else {
          setCameraValidFlash(false);
          showQrToast({
            variant: 'invalid',
            title: `Verifikasi KTA: ${res.statusLabel}`,
            description: res.reason,
            meta: `Waktu cek ${res.verifiedAt} · Kode ${res.certificateCode}`,
          });
        }
        setQrHistory((prev) => [
          { ...res, id: `scan-${Date.now()}`, rawInput: trimmed },
          ...prev.slice(0, 7),
        ]);
      } catch (err) {
        if (mountedRef.current) {
          const message = err instanceof Error ? err.message : 'Gagal memverifikasi KTA.';
          setCameraError(message);
          showQrToast({
            variant: 'error',
            title: 'Verifikasi QR Gagal',
            description: message,
          });
        }
      } finally {
        verifyingQrRef.current = false;
        if (mountedRef.current) {
          setVerifyingQr(false);
        }
      }
    },
    [showQrToast]
  );

  const scanQrFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!mountedRef.current || !video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0 && !verifyingQrRef.current) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (decoded && decoded.data) {
          const now = Date.now();
          const isDuplicate =
            lastScannedRef.current.payload === decoded.data &&
            now - lastScannedRef.current.ts < 3000;

          if (!isDuplicate) {
            lastScannedRef.current = { payload: decoded.data, ts: now };
            verifyQrPayload(decoded.data);
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanQrFrame);
  }, [verifyQrPayload]);

  const startCamera = async (preferredMode: 'environment' | 'user' = facingMode) => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Peramban atau konteks perangkat saat ini tidak mendukung akses kamera langsung. Gunakan unggah gambar QR atau input manual.'
      );
      return;
    }

    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: preferredMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (!mountedRef.current) {
        stopCamera();
        return;
      }
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(scanQrFrame);
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setCameraError(
          'Izin kamera ditolak. Berikan izin akses kamera pada peramban Anda atau gunakan fitur pindai dari file gambar.'
        );
      } else {
        setCameraError(
          'Kamera perangkat tidak terdeteksi atau sedang dipakai aplikasi lain. Anda tetap dapat memverifikasi lewat unggah foto QR atau No. KTA manual.'
        );
      }
      stopCamera();
    }
  };

  const handleToggleCameraFacing = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      startCamera(next);
    }
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
          if (decoded && decoded.data) {
            verifyQrPayload(decoded.data);
          } else {
            const msg = 'QR Code tidak terbaca pada gambar tersebut. Pastikan gambar tajam dan tidak terpotong.';
            setCameraError(msg);
            showQrToast({
              variant: 'error',
              title: 'QR Tidak Terbaca',
              description: msg,
            });
          }
        }
        URL.revokeObjectURL(objectUrl);
      };
      img.onerror = () => {
        const msg = 'Gagal membaca file gambar.';
        setCameraError(msg);
        showQrToast({
          variant: 'error',
          title: 'Berkas Gambar Gagal Dibaca',
          description: msg,
        });
        URL.revokeObjectURL(objectUrl);
      };
      img.src = objectUrl;
      e.target.value = '';
    };

  const handleManualQrSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQrInput.trim()) return;
    verifyQrPayload(manualQrInput);
  };

  const loadWorkspace = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
      }
      const data = await api.getPortalWorkspace();
      if (!mountedRef.current) return;
      setWorkspace(data);
      if (!silent || !initialWorkspaceLoadedRef.current) {
        setProfileName(data.user.name);
        setProfilePhone(data.user.phone);
        setProfilePosition(data.user.positionTitle);
        setProfileShift(data.user.shift);
        setProfileDept(data.user.departmentId);
        initialWorkspaceLoadedRef.current = true;
      }
      setError('');
    } catch (err) {
      if (!mountedRef.current) return;
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Gagal memuat workspace anggota.');
      }
    } finally {
      if (!silent && mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadWorkspace(false);
    const unsubscribe = subscribeRealtimeUpdates({
      enabled: true,
      scopes: PORTAL_REALTIME_SCOPES,
      onUpdate: () => {
        loadWorkspace(true);
      },
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
      stopCamera();
      if (qrToastTimerRef.current) {
        clearTimeout(qrToastTimerRef.current);
        qrToastTimerRef.current = null;
      }
    };
  }, [loadWorkspace, stopCamera]);

  useEffect(() => {
    if (activeTab !== 'kta' || ktaSubView !== 'scanner') {
      stopCamera();
    }
  }, [activeTab, ktaSubView, stopCamera]);

  useEffect(() => {
    if (!workspace?.user) return;
    const payload = buildKtaQrPayload(workspace.user);
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setKtaQrUrl(url))
      .catch(() => setKtaQrUrl(''));
  }, [workspace?.user]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="space-y-2 text-center">
          <p className="text-sm font-semibold text-slate-800">Memuat Portal Anggota SPM...</p>
          <p className="text-xs text-slate-500">Menyiapkan data keanggotaan dan layanan advokasi</p>
        </div>
      </div>
    );
  }

  if (error || !workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-red-700">{error || 'Data tidak tersedia.'}</p>
          <button
            type="button"
            onClick={onBackToPublic}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Kembali ke Website Publik
          </button>
        </div>
      </div>
    );
  }

  const { user, departments, announcements, myAspirations, myComplaints, polls, events, myDues, notifications } = workspace;
  const userDept = departments.find((d) => d.id === user.departmentId);
  const unreadNotifCount = notifications.filter((n) => !n.readBy.includes(user.id)).length;
  const activeMenuLabel = PORTAL_MENU.find((m) => m.id === activeTab)?.label || 'Dashboard Anggota';

  const monthlyBaseline: { key: string; bulan: string; baseVoting: number; baseKegiatan: number }[] = [
    { key: '2026-06', bulan: 'Jun 2026', baseVoting: 640, baseKegiatan: 145 },
    { key: '2026-07', bulan: 'Jul 2026', baseVoting: 715, baseKegiatan: 180 },
    { key: '2026-08', bulan: 'Agu 2026', baseVoting: 820, baseKegiatan: 240 },
    { key: '2026-09', bulan: 'Sep 2026', baseVoting: 690, baseKegiatan: 195 },
    { key: '2026-10', bulan: 'Okt 2026', baseVoting: 760, baseKegiatan: 215 },
    { key: '2026-11', bulan: 'Nov 2026', baseVoting: 0, baseKegiatan: 185 },
    { key: '2026-12', bulan: 'Des 2026', baseVoting: 420, baseKegiatan: 140 },
  ];

  const monthlyChartData = monthlyBaseline.map((item) => {
    const livePollVotes = polls
      .filter((p) => p.deadline.startsWith(item.key))
      .reduce((sum, p) => sum + p.options.reduce((s, o) => s + o.votes, 0), 0);
    const liveEventParticipants = events
      .filter((ev) => ev.date.startsWith(item.key))
      .reduce((sum, ev) => sum + ev.registeredUserIds.length + ev.registeredGuests.length, 0);

    return {
      bulan: item.bulan,
      voting: item.baseVoting + livePollVotes,
      kegiatan: item.baseKegiatan + liveEventParticipants,
    };
  });

  const totalLiveVotes = polls.reduce((sum, p) => sum + p.options.reduce((s, o) => s + o.votes, 0), 0);
  const totalLiveParticipants = events.reduce(
    (sum, ev) => sum + ev.registeredUserIds.length + ev.registeredGuests.length,
    0
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaved('');
    setProfileError('');
    setProfileBusy(true);
    try {
      const res = await api.updateProfile({
        name: profileName,
        phone: profilePhone,
        positionTitle: profilePosition,
        shift: profileShift,
        departmentId: profileDept,
      });
      setWorkspace({ ...workspace, user: res.user });
      setProfileSaved('Perubahan profil berhasil disimpan ke server.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaved('');
    setPwError('');
    if (newPw.length < 8) {
      setPwError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setPwBusy(true);
    try {
      await api.changePassword({ currentPassword: currentPw, newPassword: newPw });
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwSaved('Kata sandi akun berhasil diperbarui.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setPwBusy(false);
    }
  };

  const renderQRGrid = (seed: string) => {
    // Deterministic crisp geometric QR visual matrix tied to Member ID
    const cells: boolean[] = [];
    for (let i = 0; i < 49; i++) {
      const charCode = seed.charCodeAt(i % seed.length);
      cells.push((charCode + i * 7) % 3 !== 0);
    }
    return (
      <div className="grid grid-cols-7 gap-0.5 rounded bg-white p-1.5 border border-slate-200">
        {cells.map((filled, idx) => (
          <div key={idx} className={`h-2 w-2 ${filled ? 'bg-slate-900' : 'bg-white'}`} />
        ))}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar (260px) */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center justify-between gap-2 border-b border-slate-200 px-4">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={resolveBrandLogoUrl(workspace.settings.logoUrl)}
              alt={`Logo ${workspace.settings.shortName}`}
              referrerPolicy="no-referrer"
              className="h-7 w-7 shrink-0 rounded-md object-contain"
            />
            <span className="truncate text-sm font-bold tracking-tight text-slate-900">Portal Anggota</span>
          </div>
          <span className="shrink-0 font-mono text-[11px] font-medium text-blue-900">{user.memberId}</span>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {PORTAL_MENU.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifikasi' && unreadNotifCount > 0 && (
                  <span className={`font-mono text-[11px] font-semibold ${isActive ? 'text-blue-200' : 'text-blue-900'}`}>
                    {unreadNotifCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 space-y-1.5">
          {(user.role === 'pengurus' || user.role === 'admin') && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="flex w-full items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Shield className="h-3.5 w-3.5" />
              Panel Pengurus & Admin
            </button>
          )}
          <button
            type="button"
            onClick={onBackToPublic}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Website Publik
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Bar with Breadcrumb */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="hidden sm:inline">Portal Anggota</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeMenuLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-900">{user.name}</p>
              <p className="text-[11px] text-slate-500">
                {userDept?.name || 'Departemen'} · {user.role.toUpperCase()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('notifikasi')}
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Notifikasi"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-900 font-mono text-[10px] font-bold text-white">
                  {unreadNotifCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="no-print border-b border-slate-200 bg-white p-4 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {PORTAL_MENU.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2 text-left text-xs font-medium ${
                    activeTab === item.id ? 'bg-blue-900 text-white' : 'bg-slate-50 text-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
              {(user.role === 'pengurus' || user.role === 'admin') && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="flex-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white"
                >
                  Panel Pengurus
                </button>
              )}
              <button
                type="button"
                onClick={onBackToPublic}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-semibold text-slate-700"
              >
                Website Publik
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-8">
            {/* 1. DASHBOARD ANGGOTA */}
            {activeTab === 'dashboard' && (
              <div className="space-y-8">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900">
                      Selamat Datang, {user.name}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      {user.positionTitle} · {userDept?.name} · {user.shift}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('kta')}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 self-start"
                  >
                    Tampilkan KTA Digital
                  </button>
                </div>

                {/* KPI Grid */}
                <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-4">
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Status Keanggotaan</p>
                    <p className="mt-1.5 text-lg font-bold text-emerald-700 capitalize">{user.status}</p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">{user.memberId}</p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Iuran Bulan Berjalan</p>
                    <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {myDues[0]?.status || 'Lunas'}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      Rp {(myDues[0]?.amount || workspace.settings.monthlyDuesAmount).toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Voting Aktif</p>
                    <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {(() => {
                        const todayIso = todayJakartaIso();
                        return polls.filter(
                          (p) =>
                            p.active &&
                            (!p.deadline || p.deadline >= todayIso) &&
                            (!p.targetDepartmentId ||
                              p.targetDepartmentId === 'all' ||
                              p.targetDepartmentId === user.departmentId) &&
                            !p.votedUserIds.includes(user.id)
                        ).length;
                      })()}{' '}
                      Belum Dipilih
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('voting')}
                      className="mt-0.5 text-xs font-semibold text-blue-900 hover:underline"
                    >
                      Buka E-Voting
                    </button>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Pengaduan & Aspirasi Saya</p>
                    <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {myComplaints.length + myAspirations.length} Laporan
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('aspirasi')}
                      className="mt-0.5 text-xs font-semibold text-blue-900 hover:underline"
                    >
                      Pantau Progres
                    </button>
                  </div>
                </div>

                {/* Grafik Tren Partisipasi Bulanan (Recharts) */}
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Tren Partisipasi Anggota Bulanan
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Rekapitulasi suara masuk pada E-Voting dan total peserta kegiatan setiap bulan (Juni – Desember 2026)
                      </p>
                    </div>
                    <div className="flex items-center gap-5 text-xs">
                      <div>
                        <span className="text-slate-500">Voting Aktif: </span>
                        <span className="font-mono font-bold text-blue-900 tabular-nums">
                          {totalLiveVotes.toLocaleString('id-ID')} suara
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Pendaftar Agenda: </span>
                        <span className="font-mono font-bold text-teal-700 tabular-nums">
                          {totalLiveParticipants.toLocaleString('id-ID')} peserta
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart data={monthlyChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis
                          dataKey="bulan"
                          tick={{ fontSize: 12, fill: '#64748b' }}
                          axisLine={{ stroke: '#cbd5e1' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 12, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '8px',
                            borderColor: '#e2e8f0',
                            fontSize: '12px',
                            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                        <Bar
                          dataKey="voting"
                          name="Partisipasi Voting (Suara)"
                          fill="#1e3a8a"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={34}
                        />
                        <Bar
                          dataKey="kegiatan"
                          name="Peserta Kegiatan (Orang)"
                          fill="#0d9488"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={34}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Pengumuman & Agenda Terdekat */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="text-base font-bold text-slate-900">Pengumuman Organisasi</h2>
                    <div className="mt-4 divide-y divide-slate-100">
                      {announcements.map((ann) => (
                        <div key={ann.id} className="py-3 first:pt-0 last:pb-0">
                          <p className="text-xs font-semibold text-blue-900">
                            {ann.priority === 'penting' ? 'Penting' : 'Informasi'} · {ann.publishedAt}
                          </p>
                          <h3 className="mt-1 text-sm font-semibold text-slate-900">{ann.title}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">{ann.content}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-slate-900">Kegiatan Mendatang</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('kegiatan')}
                        className="text-xs font-semibold text-blue-900 hover:underline"
                      >
                        Lihat Semua
                      </button>
                    </div>
                    <div className="mt-4 divide-y divide-slate-100">
                      {events.slice(0, 3).map((ev) => {
                        const registered = ev.registeredUserIds.includes(user.id);
                        return (
                          <div key={ev.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                            <div>
                              <p className="font-mono text-xs text-slate-500 tabular-nums">{ev.date} · {ev.time}</p>
                              <p className="mt-0.5 text-sm font-semibold text-slate-900">{ev.title}</p>
                              <p className="text-xs text-slate-500">{ev.location}</p>
                            </div>
                            <span className={`shrink-0 text-xs font-semibold ${registered ? 'text-emerald-700' : 'text-blue-900'}`}>
                              {registered ? 'Terdaftar' : 'Terbuka'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. PROFIL SAYA */}
            {activeTab === 'profil' && (
              <div className="max-w-2xl space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8" aria-busy={profileBusy}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900">Profil Saya</h1>
                      <p className="mt-1 text-sm text-slate-500">
                        Perbarui informasi kontak, departemen unit kerja, dan jadwal shift Anda.
                      </p>
                    </div>
                    {profileBusy && (
                      <span
                        role="status"
                        aria-live="polite"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900"
                      >
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                        Menyimpan data...
                      </span>
                    )}
                  </div>

                  <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
                    {profileBusy && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="flex items-center gap-2.5 rounded-lg border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-xs font-medium text-blue-900"
                      >
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-700" />
                        <span>Sedang memperbarui data profil Anda ke server, mohon tunggu sebentar...</span>
                      </div>
                    )}
                    {!profileBusy && profileSaved && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                        {profileSaved}
                      </div>
                    )}
                    {!profileBusy && profileError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                        {profileError}
                      </div>
                    )}

                    {profileBusy ? (
                      <div className="space-y-4" aria-hidden="true">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <div className="mb-1.5 h-3.5 w-24 animate-pulse rounded bg-slate-200" />
                            <div className="h-[38px] w-full animate-pulse rounded-lg bg-slate-200/80" />
                          </div>
                          <div>
                            <div className="mb-1.5 h-3.5 w-36 animate-pulse rounded bg-slate-200" />
                            <div className="h-[38px] w-full animate-pulse rounded-lg bg-slate-200/80" />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <div className="mb-1.5 h-3.5 w-20 animate-pulse rounded bg-slate-200" />
                            <div className="h-[38px] w-full animate-pulse rounded-lg bg-slate-200/80" />
                          </div>
                          <div>
                            <div className="mb-1.5 h-3.5 w-20 animate-pulse rounded bg-slate-200" />
                            <div className="h-[38px] w-full animate-pulse rounded-lg bg-slate-200/80" />
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                          <div className="h-[38px] w-full animate-pulse rounded-lg bg-slate-200/80" />
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap</label>
                            <input
                              type="text"
                              required
                              value={profileName}
                              onChange={(e) => setProfileName(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-700">Nomor WhatsApp / Telepon</label>
                            <input
                              type="text"
                              value={profilePhone}
                              onChange={(e) => setProfilePhone(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-700">Departemen</label>
                            <select
                              value={profileDept}
                              onChange={(e) => setProfileDept(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                            >
                              {departments.filter((d) => d.active).map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-700">Shift Kerja</label>
                            <select
                              value={profileShift}
                              onChange={(e) => setProfileShift(e.target.value as typeof profileShift)}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                            >
                              <option value="Shift 1 (Pagi)">Shift 1 (Pagi)</option>
                              <option value="Shift 2 (Siang)">Shift 2 (Siang)</option>
                              <option value="Shift 3 (Malam)">Shift 3 (Malam)</option>
                              <option value="Non-Shift (Office)">Non-Shift (Office)</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">Jabatan Fungsional</label>
                          <input
                            type="text"
                            value={profilePosition}
                            onChange={(e) => setProfilePosition(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                          />
                        </div>
                      </>
                    )}

                    <button
                      type="submit"
                      disabled={profileBusy}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {profileBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                      {profileBusy ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
                    </button>
                  </form>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-blue-900">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Keamanan &amp; Ubah Kata Sandi</h2>
                      <p className="text-xs text-slate-500">
                        Ganti kata sandi akun Anda secara berkala. Sesi perangkat lain otomatis dicabut setelah perubahan.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
                    {pwSaved && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                        {pwSaved}
                      </div>
                    )}
                    {pwError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                        {pwError}
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Kata Sandi Saat Ini</label>
                      <div className="relative">
                        <input
                          type={showCurrentPw ? 'text' : 'password'}
                          required
                          value={currentPw}
                          onChange={(e) => setCurrentPw(e.target.value)}
                          placeholder="Masukkan kata sandi saat ini"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPw((v) => !v)}
                          aria-label={showCurrentPw ? 'Sembunyikan kata sandi saat ini' : 'Tampilkan kata sandi saat ini'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">Kata Sandi Baru</label>
                        <div className="relative">
                          <input
                            type={showNewPw ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={newPw}
                            onChange={(e) => setNewPw(e.target.value)}
                            placeholder="Minimal 8 karakter"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-blue-900 focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPw((v) => !v)}
                            aria-label={showNewPw ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          >
                            {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">Konfirmasi Kata Sandi Baru</label>
                        <input
                          type={showNewPw ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={confirmPw}
                          onChange={(e) => setConfirmPw(e.target.value)}
                          placeholder="Ulangi kata sandi baru"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={pwBusy}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {pwBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                      {pwBusy ? 'Memproses...' : 'Perbarui Kata Sandi'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* 3. KARTU ANGGOTA DIGITAL & PEMINDAI QR PENGURUS */}
            {activeTab === 'kta' && (() => {
              const certCode = computeKtaCertificateCode(user);
              const isStaff = user.role === 'pengurus' || user.role === 'admin';
              const handleDownloadPdf = async () => {
                setPdfBusy(true);
                setKtaFeedback('');
                setKtaError('');
                try {
                  const filename = await downloadCertifiedKtaPdf({
                    user,
                    departmentName: userDept?.name || 'Umum',
                    settings: workspace.settings,
                  });
                  setKtaFeedback(`KTA Digital tersertifikasi berhasil diunduh (${filename}).`);
                } catch (err) {
                  setKtaError(err instanceof Error ? err.message : 'Gagal menyusun file PDF KTA.');
                } finally {
                  setPdfBusy(false);
                }
              };

              return (
                <div className="space-y-6">
                  <div className="no-print flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900">Kartu Tanda Anggota (KTA) Digital</h1>
                      <p className="text-sm text-slate-500">
                        Bukti keanggotaan resmi SPM Farmasi tersertifikasi digital & pemindai kamera QR untuk verifikasi kartu anggota.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 self-start">
                      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                        <button
                          type="button"
                          onClick={() => setKtaSubView('card')}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            ktaSubView === 'card' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          KTA Saya
                        </button>
                        <button
                          type="button"
                          onClick={() => setKtaSubView('scanner')}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            ktaSubView === 'scanner' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Camera className="h-3.5 w-3.5" />
                          {isStaff ? 'Pemindai QR (Pengurus)' : 'Pemindai QR (Kamera)'}
                        </button>
                      </div>
                      {ktaSubView === 'card' && (
                        <>
                          <button
                            type="button"
                            disabled={pdfBusy}
                            onClick={handleDownloadPdf}
                            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60"
                          >
                            <Download className="h-4 w-4" />
                            {pdfBusy ? 'Menyusun PDF...' : 'Unduh PDF Tersertifikasi'}
                          </button>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            <Printer className="h-4 w-4" />
                            Cetak KTA
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {ktaSubView === 'scanner' ? (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      {/* Left: Camera-Access Viewport + Green Active Overlay Frame */}
                      <div className="lg:col-span-6 space-y-4">
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <ScanLine className={`h-4 w-4 ${cameraActive ? 'text-emerald-600' : 'text-blue-900'}`} />
                              <h2 className="text-sm font-bold text-slate-900">Pemindai Kamera QR KTA</h2>
                              {cameraActive && (
                                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                                  Aktif
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {cameraActive && (
                                <button
                                  type="button"
                                  onClick={handleToggleCameraFacing}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                  title="Ganti kamera depan/belakang"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Ganti Kamera
                                </button>
                              )}
                              {cameraActive ? (
                                <button
                                  type="button"
                                  onClick={stopCamera}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                                >
                                  <CameraOff className="h-3.5 w-3.5" />
                                  Hentikan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => startCamera(facingMode)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950"
                                >
                                  <Camera className="h-3.5 w-3.5" />
                                  Aktifkan Kamera
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="relative aspect-4/3 w-full bg-slate-950 flex items-center justify-center overflow-hidden">
                            <video
                              ref={videoRef}
                              playsInline
                              muted
                              className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                            />
                            <canvas ref={canvasRef} className="hidden" />

                            {cameraActive ? (
                              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-emerald-400/80 bg-emerald-950/85 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-300 shadow-sm">
                                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                                  {verifyingQr ? 'MEMVERIFIKASI KARTU...' : 'PEMINDAIAN QR AKTIF'}
                                </div>

                                {/* Green overlay frame indicating active QR scanning state */}
                                <div className="relative h-52 w-52 rounded-xl border-2 border-emerald-400 bg-emerald-500/10 shadow-[0_0_0_9999px_rgba(2,6,23,0.52)]">
                                  <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-emerald-400" />
                                  <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-emerald-400" />
                                  <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
                                  <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-emerald-400" />
                                  <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_10px_rgba(52,211,153,0.9)] animate-pulse" />
                                  <AnimatePresence>
                                    {cameraValidFlash && (
                                      <motion.div
                                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.78 }}
                                        animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.92 }}
                                        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                                        className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-emerald-950/80 backdrop-blur-[1px]"
                                      >
                                        <CheckCircle2 className="h-11 w-11 text-emerald-400" />
                                        <span className="mt-1.5 text-xs font-bold tracking-wider text-emerald-200">
                                          KTA VALID
                                        </span>
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </div>

                                <p className="mt-3 rounded-md bg-slate-950/85 px-3 py-1 text-xs font-medium text-emerald-200 border border-emerald-500/30">
                                  {verifyingQr
                                    ? 'Memverifikasi tanda tangan digital ke server...'
                                    : 'Posisikan QR Code KTA anggota di dalam bingkai hijau'}
                                </p>
                              </div>
                            ) : (
                              <div className="p-6 text-center text-slate-300">
                                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-dashed border-emerald-500/40 bg-slate-900">
                                  <Camera className="h-7 w-7 text-emerald-400" />
                                </div>
                                <p className="mt-3 text-sm font-semibold text-white">Kamera Pemindai Siap Diaktifkan</p>
                                <p className="mt-1 max-w-xs mx-auto text-xs text-slate-400">
                                  Klik &ldquo;Aktifkan Kamera&rdquo; untuk memindai QR Code pada KTA Digital maupun PDF cetak dengan bingkai pemindaian hijau real-time.
                                </p>
                              </div>
                            )}
                          </div>

                          <AnimatePresence initial={false}>
                            {cameraError && (
                              <motion.div
                                key="camera-error-banner"
                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                className="border-t border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
                              >
                                {cameraError}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Upload QR Photo + Manual Verification */}
                        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <h3 className="text-xs font-bold text-slate-900">Alternatif Tanpa Kamera Langsung</h3>
                              <p className="text-[11px] text-slate-500">Pindai gambar tangkapan QR atau cek Nomor KTA manual.</p>
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 self-start">
                              <ImageUp className="h-3.5 w-3.5" />
                              Pindai File Gambar QR
                              <input type="file" accept="image/*" onChange={handleUploadQrImage} className="hidden" />
                            </label>
                          </div>

                          <form onSubmit={handleManualQrSubmit} className="flex gap-2">
                            <input
                              type="text"
                              value={manualQrInput}
                              onChange={(e) => setManualQrInput(e.target.value)}
                              placeholder="Masukkan No. KTA (mis. SPM-FRM-0001) atau payload QR..."
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                            />
                            <button
                              type="submit"
                              disabled={verifyingQr || !manualQrInput.trim()}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
                            >
                              <Search className="h-3.5 w-3.5" />
                              Cek
                            </button>
                          </form>
                        </div>
                      </div>

                      {/* Right: Real-time Verification Verdict & Session Log */}
                      <div className="lg:col-span-6 space-y-4">
                        <div className="rounded-xl border border-slate-200 bg-white p-6">
                          <div className="flex items-center justify-between gap-3">
                            <h2 className="text-sm font-bold text-slate-900">Hasil Verifikasi Keaslian KTA</h2>
                            {verifyingQr && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-900">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Memverifikasi...
                              </span>
                            )}
                          </div>

                          <AnimatePresence mode="wait">
                            {verifyingQr && !qrResult ? (
                              <motion.div
                                key="qr-verdict-loading"
                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                className="mt-4 rounded-lg border border-blue-200 bg-blue-50/50 p-8 text-center"
                              >
                                <Loader2 className="mx-auto h-7 w-7 animate-spin text-blue-900" />
                                <p className="mt-2.5 text-xs font-semibold text-slate-800">Memverifikasi Keaslian KTA</p>
                                <p className="mt-1 text-xs text-slate-500">
                                  Memeriksa tanda tangan digital dan status keanggotaan aktif pada server...
                                </p>
                              </motion.div>
                            ) : !qrResult ? (
                              <motion.div
                                key="qr-verdict-empty"
                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                                className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center"
                              >
                                <ShieldCheck className="mx-auto h-8 w-8 text-slate-400" />
                                <p className="mt-2 text-xs font-semibold text-slate-700">Belum Ada KTA yang Dipindai</p>
                                <p className="mt-1 text-xs text-slate-500">
                                  Data keanggotaan, departemen, status keaktifan, dan validitas kode sertifikat akan tampil otomatis di sini.
                                </p>
                              </motion.div>
                            ) : (
                              <motion.div
                                key={`qr-verdict-${qrResultSeq}`}
                                initial={
                                  prefersReducedMotion
                                    ? { opacity: 0 }
                                    : qrResult.valid
                                      ? { opacity: 0, scale: 0.96, y: 10 }
                                      : { opacity: 0, y: 8 }
                                }
                                animate={
                                  prefersReducedMotion
                                    ? { opacity: 1 }
                                    : qrResult.valid
                                      ? { opacity: 1, scale: 1, y: 0 }
                                      : { opacity: 1, y: 0, x: [0, -4, 4, -2, 2, 0] }
                                }
                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -6 }}
                                transition={
                                  qrResult.valid
                                    ? { type: 'spring', stiffness: 360, damping: 26 }
                                    : { duration: 0.32, ease: [0.16, 1, 0.3, 1] }
                                }
                                className="mt-4 space-y-4"
                              >
                                {qrResult.valid ? (
                                  <div className="relative overflow-hidden rounded-xl border border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 p-4 text-emerald-950 shadow-xs">
                                    {/* Celebratory light sheen sweep */}
                                    {!prefersReducedMotion && (
                                      <motion.div
                                        aria-hidden="true"
                                        initial={{ x: '-115%', opacity: 0.75 }}
                                        animate={{ x: '220%', opacity: 0 }}
                                        transition={{ duration: 0.95, ease: 'easeOut' }}
                                        className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-emerald-200/55 to-transparent"
                                      />
                                    )}

                                    <div className="relative flex items-start gap-3.5">
                                      {/* Animated emblem + expanding halo rings + confetti burst */}
                                      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                                        {!prefersReducedMotion && (
                                          <>
                                            <motion.span
                                              aria-hidden="true"
                                              initial={{ scale: 0.65, opacity: 0.7 }}
                                              animate={{ scale: 2.1, opacity: 0 }}
                                              transition={{ duration: 0.85, ease: 'easeOut' }}
                                              className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400"
                                            />
                                            <motion.span
                                              aria-hidden="true"
                                              initial={{ scale: 0.7, opacity: 0.55 }}
                                              animate={{ scale: 2.5, opacity: 0 }}
                                              transition={{ duration: 1.05, delay: 0.14, ease: 'easeOut' }}
                                              className="pointer-events-none absolute inset-0 rounded-full border border-teal-400"
                                            />
                                            {KTA_CELEBRATION_PARTICLES.map((p) => (
                                              <motion.span
                                                key={p.id}
                                                aria-hidden="true"
                                                initial={{ x: 0, y: 0, scale: 0, opacity: 0, rotate: 0 }}
                                                animate={{
                                                  x: p.x,
                                                  y: p.y,
                                                  scale: [0, 1.25, 0.75, 0],
                                                  opacity: [0, 1, 1, 0],
                                                  rotate: p.rotate,
                                                }}
                                                transition={{
                                                  duration: 1.05,
                                                  delay: p.delay,
                                                  ease: [0.16, 1, 0.3, 1],
                                                }}
                                                className={`pointer-events-none absolute rounded-[2px] ${p.w} ${p.h} ${p.color}`}
                                              />
                                            ))}
                                          </>
                                        )}

                                        <motion.div
                                          initial={
                                            prefersReducedMotion
                                              ? { scale: 1 }
                                              : { scale: 0.35, rotate: -14 }
                                          }
                                          animate={
                                            prefersReducedMotion
                                              ? { scale: 1 }
                                              : { scale: [0.35, 1.18, 1], rotate: [-14, 5, 0] }
                                          }
                                          transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                                          className="relative z-10 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs"
                                        >
                                          <svg
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2.6"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            className="h-5 w-5"
                                            aria-hidden="true"
                                          >
                                            <motion.path
                                              d="M5 12.5l4.2 4.2L19 7"
                                              initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                                              animate={{ pathLength: 1 }}
                                              transition={{ duration: 0.42, delay: 0.14, ease: 'easeOut' }}
                                            />
                                          </svg>
                                        </motion.div>
                                      </div>

                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold tracking-wide text-emerald-800">
                                          KTA Valid · {qrResult.statusLabel}
                                        </p>
                                        <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">
                                          {qrResult.reason}
                                        </p>
                                        <p className="mt-1.5 font-mono text-[11px] text-emerald-800/80 tabular-nums">
                                          Waktu cek: {qrResult.verifiedAt} · Kode: {qrResult.certificateCode}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
                                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                                    <div>
                                      <p className="text-xs font-bold tracking-wide">{qrResult.statusLabel}</p>
                                      <p className="mt-0.5 text-xs leading-relaxed">{qrResult.reason}</p>
                                      <p className="mt-1 font-mono text-[11px] opacity-80 tabular-nums">
                                        Waktu cek: {qrResult.verifiedAt} · Kode: {qrResult.certificateCode}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {qrResult.member && (
                                  <motion.dl
                                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.28, delay: qrResult.valid ? 0.12 : 0.04 }}
                                    className={`grid grid-cols-2 gap-4 rounded-lg border p-4 text-xs ${
                                      qrResult.valid
                                        ? 'border-emerald-200/80 bg-emerald-50/30'
                                        : 'border-slate-200 bg-slate-50/60'
                                    }`}
                                  >
                                    <div>
                                      <dt className="text-slate-500">Nama Anggota</dt>
                                      <dd className="mt-0.5 font-bold text-slate-900">{qrResult.member.name}</dd>
                                    </div>
                                    <div>
                                      <dt className="text-slate-500">Nomor KTA</dt>
                                      <dd className="mt-0.5 font-mono font-semibold text-blue-900">{qrResult.member.memberId}</dd>
                                    </div>
                                    <div>
                                      <dt className="text-slate-500">NIK Karyawan</dt>
                                      <dd className="mt-0.5 font-mono text-slate-800">{qrResult.member.nik}</dd>
                                    </div>
                                    <div>
                                      <dt className="text-slate-500">Departemen</dt>
                                      <dd className="mt-0.5 font-semibold text-slate-800">{qrResult.member.departmentName}</dd>
                                    </div>
                                    <div>
                                      <dt className="text-slate-500">Jabatan &amp; Shift</dt>
                                      <dd className="mt-0.5 text-slate-800">
                                        {qrResult.member.positionTitle} · {qrResult.member.shift}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt className="text-slate-500">Status Iuran &amp; Bergabung</dt>
                                      <dd className="mt-0.5 text-slate-800">
                                        {qrResult.member.latestDuesStatus} · {qrResult.member.joinDate}
                                      </dd>
                                    </div>
                                  </motion.dl>
                                )}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Session Scan History */}
                        <div className="rounded-xl border border-slate-200 bg-white p-5">
                          <h3 className="text-xs font-bold text-slate-900">Riwayat Pemindaian Sesi Ini</h3>
                          {qrHistory.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">Belum ada riwayat verifikasi pada sesi ini.</p>
                          ) : (
                            <div className="mt-3 divide-y divide-slate-100">
                              <AnimatePresence initial={false}>
                                {qrHistory.map((item) => (
                                  <motion.div
                                    key={item.id}
                                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                                    className="flex items-center justify-between py-2 text-xs"
                                  >
                                    <div>
                                      <p className="font-semibold text-slate-900">
                                        {item.member ? `${item.member.name} (${item.member.memberId})` : item.rawInput}
                                      </p>
                                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">{item.verifiedAt}</p>
                                    </div>
                                    <span
                                      className={`font-semibold ${
                                        item.valid ? 'text-emerald-700' : 'text-red-700'
                                      }`}
                                    >
                                      {item.statusLabel}
                                    </span>
                                  </motion.div>
                                ))}
                              </AnimatePresence>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {ktaFeedback && (
                        <div className="no-print rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                          {ktaFeedback}
                        </div>
                      )}
                      {ktaError && (
                        <div className="no-print rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                          {ktaError}
                        </div>
                      )}

                      <div className="print-only-card mx-auto max-w-lg overflow-hidden rounded-xl border border-slate-300 bg-slate-900 text-white shadow-lg">
                        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={resolveBrandLogoUrl(workspace.settings.logoUrl)}
                              alt={`Logo ${workspace.settings.shortName}`}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded bg-white p-0.5 object-contain"
                            />
                            <div>
                              <p className="text-[11px] font-semibold tracking-wider text-blue-300">KARTU ANGGOTA DIGITAL</p>
                              <h2 className="text-base font-bold">{workspace.settings.organizationName}</h2>
                            </div>
                          </div>
                          <span className="font-mono text-xs text-slate-300">{workspace.settings.activePeriod}</span>
                        </div>

                        <div className="flex items-center justify-between gap-6 p-6">
                          <div className="space-y-3">
                            <div>
                              <p className="text-[11px] text-slate-400">Nama Anggota</p>
                              <p className="text-lg font-bold">{user.name}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <p className="text-[11px] text-slate-400">Nomor KTA</p>
                                <p className="font-mono text-xs font-semibold text-blue-300">{user.memberId}</p>
                              </div>
                              <div>
                                <p className="text-[11px] text-slate-400">NIK Karyawan</p>
                                <p className="font-mono text-xs">{user.nik}</p>
                              </div>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-400">Departemen & Unit</p>
                              <p className="text-xs font-medium">{userDept?.name} · {user.positionTitle}</p>
                            </div>
                          </div>

                          <div className="shrink-0 text-center">
                            {ktaQrUrl ? (
                              <img
                                src={ktaQrUrl}
                                alt={`QR Verifikasi ${user.memberId}`}
                                className="h-20 w-20 rounded-md bg-white p-1"
                              />
                            ) : (
                              renderQRGrid(user.memberId + user.nik)
                            )}
                            <p className="mt-1.5 font-mono text-[10px] text-emerald-400">VERIFIED</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/70 px-6 py-3 text-xs text-slate-300">
                          <span>Status: <strong className="text-emerald-400 uppercase">{user.status}</strong></span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-300">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                            {certCode}
                          </span>
                          <span className="font-mono">Bergabung: {user.joinDate}</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {/* 4. DATA KEANGGOTAAN */}
            {activeTab === 'keanggotaan' && (
              <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
                <div className="border-b border-slate-200 pb-4">
                  <h1 className="text-xl font-bold text-slate-900">Data Administrasi Keanggotaan</h1>
                  <p className="text-sm text-slate-500">Ringkasan identitas registrasi serikat pekerja dan koordinator departemen Anda.</p>
                </div>

                <dl className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Nomor Registrasi KTA</dt>
                    <dd className="mt-1 font-mono font-semibold text-slate-900">{user.memberId}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Nomor Induk Karyawan (NIK)</dt>
                    <dd className="mt-1 font-mono font-semibold text-slate-900">{user.nik}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Tanggal Terdaftar</dt>
                    <dd className="mt-1 font-mono text-slate-900">{user.joinDate}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Departemen Saat Ini</dt>
                    <dd className="mt-1 font-semibold text-slate-900">{userDept?.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Koordinator Departemen</dt>
                    <dd className="mt-1 text-slate-900">{userDept?.coordinatorName} ({userDept?.coordinatorPhone})</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Perwakilan Anggota Departemen</dt>
                    <dd className="mt-1 text-slate-900">{userDept?.representativeName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Email Terdaftar</dt>
                    <dd className="mt-1 text-slate-900">{user.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Peran Akses Sistem</dt>
                    <dd className="mt-1 font-semibold capitalize text-blue-900">{user.role}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Keikutsertaan Kegiatan</dt>
                    <dd className="mt-1 font-mono text-slate-900">
                      {events.filter((e) => e.registeredUserIds.includes(user.id)).length} Agenda Terdaftar
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {/* 5 & 6. ASPIRASI, PENGADUAN, KONSULTASI */}
            {(activeTab === 'aspirasi' || activeTab === 'konsultasi') && (
              <PortalAdvocacyModules
                activeTab={activeTab}
                workspace={workspace}
                onRefresh={loadWorkspace}
              />
            )}

            {/* 7, 8, 9, 10, 11, 12. VOTING, FORUM, KEGIATAN, DOKUMEN, IURAN, NOTIFIKASI */}
            {(activeTab === 'voting' ||
              activeTab === 'forum' ||
              activeTab === 'kegiatan' ||
              activeTab === 'dokumen' ||
              activeTab === 'iuran' ||
              activeTab === 'notifikasi') && (
              <PortalCommunityModules
                activeTab={activeTab}
                workspace={workspace}
                onRefresh={loadWorkspace}
              />
            )}
          </div>
        </main>
      </div>

      <PortalChatbotWidget
        memberName={user.name}
        departmentName={userDept?.name || 'Anggota SPM'}
        currentTab={activeTab}
        onNavigateTab={(tab) => setActiveTab(tab as PortalTab)}
      />

      {/* Floating QR KTA Verification Toast */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="no-print pointer-events-none fixed top-4 right-4 z-50 w-[min(92vw,24rem)]"
      >
        <AnimatePresence>
          {qrToast && (
            <motion.div
              key={qrToast.id}
              role={qrToast.variant === 'error' ? 'alert' : 'status'}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-auto relative overflow-hidden rounded-xl border p-4 shadow-lg backdrop-blur-xs ${
                qrToast.variant === 'valid'
                  ? 'border-emerald-300 bg-white/95 text-emerald-950'
                  : qrToast.variant === 'invalid'
                    ? 'border-amber-300 bg-white/95 text-amber-950'
                    : 'border-red-300 bg-white/95 text-red-950'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    qrToast.variant === 'valid'
                      ? 'bg-emerald-600 text-white'
                      : qrToast.variant === 'invalid'
                        ? 'bg-amber-600 text-white'
                        : 'bg-red-600 text-white'
                  }`}
                >
                  {qrToast.variant === 'valid' ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <ShieldAlert className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold tracking-wide text-slate-900">{qrToast.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-700">{qrToast.description}</p>
                  {qrToast.meta && (
                    <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">{qrToast.meta}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={dismissQrToast}
                  aria-label="Tutup notifikasi verifikasi QR"
                  className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {!prefersReducedMotion && (
                <motion.div
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 4.5, ease: 'linear' }}
                  style={{ transformOrigin: 'left center' }}
                  className={`absolute inset-x-0 bottom-0 h-0.5 ${
                    qrToast.variant === 'valid'
                      ? 'bg-emerald-500'
                      : qrToast.variant === 'invalid'
                        ? 'bg-amber-500'
                        : 'bg-red-500'
                  }`}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
