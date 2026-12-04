import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Award,
  Building2,
  MessageSquare,
  ShieldAlert,
  Vote,
  Calendar,
  Wallet,
  FolderOpen,
  Newspaper,
  Megaphone,
  UserCog,
  BarChart3,
  Settings,
  History,
  ArrowLeft,
  User,
  LogOut,
  Download,
  Menu,
  X,
  Target,
  GitCompareArrows,
  TrendingUp,
  ListFilter,
  Images,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AnimatePresence, motion } from 'motion/react';
import { AdminOverviewResponse, api, getStoredToken, resolveApiUrl } from '../../lib/api';
import { resolveBrandLogoUrl } from '../../lib/brandLogo';
import { subscribeRealtimeUpdates } from '../../lib/realtime';
import { Department, PublicUser } from '../../types/spm';
import { AdminDepartments } from './AdminDepartments';
import { AdminMembersOrg } from './AdminMembersOrg';
import { AdminAdvocacy } from './AdminAdvocacy';
import { AdminContent } from './AdminContent';
import { AdminFinanceSystem } from './AdminFinanceSystem';

export type AdminTab =
  | 'dashboard'
  | 'anggota'
  | 'pengurus'
  | 'departemen'
  | 'aspirasi'
  | 'pengaduan'
  | 'voting'
  | 'kegiatan'
  | 'keuangan'
  | 'dokumen'
  | 'berita'
  | 'media'
  | 'pengumuman'
  | 'pengguna'
  | 'laporan'
  | 'pengaturan'
  | 'log';

interface AdminSidebarAppProps {
  currentUser: PublicUser;
  onBackToPublic: () => void;
  onOpenPortal: () => void;
  onLogout: () => void;
}

const ADMIN_MENU: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard Pengurus', icon: LayoutDashboard },
  { id: 'anggota', label: 'Manajemen Anggota', icon: Users },
  { id: 'pengurus', label: 'Manajemen Pengurus', icon: Award },
  { id: 'departemen', label: 'Manajemen Departemen', icon: Building2 },
  { id: 'aspirasi', label: 'Manajemen Aspirasi', icon: MessageSquare },
  { id: 'pengaduan', label: 'Manajemen Pengaduan', icon: ShieldAlert },
  { id: 'voting', label: 'Manajemen Voting', icon: Vote },
  { id: 'kegiatan', label: 'Manajemen Kegiatan', icon: Calendar },
  { id: 'keuangan', label: 'Manajemen Keuangan', icon: Wallet },
  { id: 'dokumen', label: 'Dokumen & PKB', icon: FolderOpen },
  { id: 'berita', label: 'Manajemen Berita', icon: Newspaper },
  { id: 'media', label: 'Galeri Media', icon: Images },
  { id: 'pengumuman', label: 'Manajemen Pengumuman', icon: Megaphone },
  { id: 'pengguna', label: 'Pengguna & Hak Akses', icon: UserCog },
  { id: 'laporan', label: 'Laporan dan Statistik', icon: BarChart3 },
  { id: 'pengaturan', label: 'Pengaturan Sistem', icon: Settings },
  { id: 'log', label: 'Log Aktivitas', icon: History },
];

const INDONESIAN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function isOwnerAdminUser(u?: PublicUser | null): boolean {
  if (!u) return false;
  return (
    u.id === 'usr-superadmin' ||
    u.username?.toLowerCase() === 'administrator' ||
    u.memberId?.toUpperCase() === 'SPM-ADM-0000' ||
    u.email?.toLowerCase() === 'administrator@spmfarmasi.or.id'
  );
}

function isVisibleMemberUser(u: PublicUser): boolean {
  return !isOwnerAdminUser(u);
}

export type MemberGrowthRange = '3m' | '6m' | '1y' | 'all';

interface MemberGrowthPoint {
  periodKey: string;
  bulan: string;
  totalAnggota: number | null;
  anggotaBaru: number | null;
  forecastTotalAnggota: number | null;
  forecastAnggotaBaru: number | null;
  isForecast?: boolean;
  prevYearLabel: string;
  prevYearTotalAnggota: number | null;
  prevYearAnggotaBaru: number | null;
  yoyTotalDeltaPct: number | null;
  yoyNewDeltaPct: number | null;
  periodTarget: number;
  targetKumulatif: number;
  targetAchievementPct: number;
  growthPct: number | null;
  shareOfCurrentPct: number;
  estimatedDuesTotal: number;
  estimatedNewDues: number;
}

function computeLinearRegression(values: number[]): { slope: number; intercept: number } {
  const n = values.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  if (n === 1) return { slope: 0, intercept: values[0] };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }

  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) {
    return { slope: 0, intercept: sumY / n };
  }

  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function buildMemberGrowthSeries(
  totalMembers: number,
  activeUsers: PublicUser[],
  range: MemberGrowthRange,
  monthlyDuesAmount: number,
  monthlyTarget: number,
  includeForecast = false
): MemberGrowthPoint[] {
  const now = new Date();
  const duesPerMember = monthlyDuesAmount > 0 ? monthlyDuesAmount : 25000;
  const safeMonthlyTarget = monthlyTarget > 0 ? monthlyTarget : 20;
  const periodTarget = range === 'all' ? safeMonthlyTarget * 12 : safeMonthlyTarget;

  const enrichPoint = (
    periodKey: string,
    bulan: string,
    totalAnggota: number,
    anggotaBaru: number,
    prevYear?: { label: string; totalAnggota: number; anggotaBaru: number }
  ): MemberGrowthPoint => {
    const prevTotal = Math.max(0, totalAnggota - anggotaBaru);
    const growthPct = prevTotal > 0 ? (anggotaBaru / prevTotal) * 100 : null;
    const shareOfCurrentPct = totalMembers > 0 ? (totalAnggota / totalMembers) * 100 : 0;
    const targetAchievementPct = periodTarget > 0 ? (anggotaBaru / periodTarget) * 100 : 0;
    const prevYearTotalAnggota = prevYear?.totalAnggota ?? totalAnggota;
    const prevYearAnggotaBaru = prevYear?.anggotaBaru ?? anggotaBaru;
    const yoyTotalDeltaPct =
      prevYear && prevYear.totalAnggota > 0
        ? ((totalAnggota - prevYear.totalAnggota) / prevYear.totalAnggota) * 100
        : null;
    const yoyNewDeltaPct =
      prevYear && prevYear.anggotaBaru > 0
        ? ((anggotaBaru - prevYear.anggotaBaru) / prevYear.anggotaBaru) * 100
        : null;

    return {
      periodKey,
      bulan,
      totalAnggota,
      anggotaBaru,
      forecastTotalAnggota: null,
      forecastAnggotaBaru: null,
      isForecast: false,
      prevYearLabel: prevYear?.label || '',
      prevYearTotalAnggota,
      prevYearAnggotaBaru,
      yoyTotalDeltaPct,
      yoyNewDeltaPct,
      periodTarget,
      targetKumulatif: totalAnggota,
      targetAchievementPct,
      growthPct,
      shareOfCurrentPct,
      estimatedDuesTotal: totalAnggota * duesPerMember,
      estimatedNewDues: anggotaBaru * duesPerMember,
    };
  };

  const applyCumulativeTargets = (points: MemberGrowthPoint[]): MemberGrowthPoint[] => {
    if (points.length === 0) return points;
    const firstTotal = points[0].totalAnggota ?? 0;
    const firstNew = points[0].anggotaBaru ?? 0;
    const openingBase = Math.max(0, firstTotal - firstNew);
    return points.map((pt, idx) => ({
      ...pt,
      targetKumulatif: openingBase + periodTarget * (idx + 1),
    }));
  };

  if (range === 'all') {
    const currentYear = now.getFullYear();
    const parsedYears = activeUsers
      .map((u) => Number(u.joinDate?.slice(0, 4)))
      .filter((y) => Number.isFinite(y) && y >= 2000 && y <= currentYear);
    const earliestJoinYear = parsedYears.length > 0 ? Math.min(...parsedYears) : currentYear;
    const startYear = Math.min(earliestJoinYear, currentYear - 1);
    const years: number[] = [];
    for (let y = startYear; y <= currentYear; y++) {
      years.push(y);
    }

    const result: MemberGrowthPoint[] = [];
    let cumulative = 0;
    let remainingUnassigned = activeUsers.filter((u) => {
      const y = Number(u.joinDate?.slice(0, 4));
      return !Number.isFinite(y) || y < startYear || y > currentYear;
    }).length;

    for (let i = 0; i < years.length; i++) {
      const year = years[i];
      const liveYearJoins = activeUsers.filter((u) => u.joinDate?.startsWith(String(year))).length;
      const fallbackAdd = i === years.length - 1 ? remainingUnassigned : 0;
      if (i === years.length - 1) remainingUnassigned = 0;
      const anggotaBaru = liveYearJoins + fallbackAdd;
      cumulative += anggotaBaru;
      result.push(enrichPoint(String(year), String(year), cumulative, anggotaBaru));
    }
    return applyCumulativeTargets(result);
  }

  // Build 24-month window strictly from real active member joinDate values
  const buckets: { key: string; bulan: string }[] = [];
  for (let offset = 23; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bulan = `${INDONESIAN_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    buckets.push({ key, bulan });
  }

  const firstKey = buckets[0].key;
  const lastKey = buckets[buckets.length - 1].key;
  const beforeWindowCount = activeUsers.filter((u) => {
    const ym = (u.joinDate || '').slice(0, 7);
    return !/^\d{4}-\d{2}$/.test(ym) || ym < firstKey;
  }).length;
  const futureCount = activeUsers.filter((u) => {
    const ym = (u.joinDate || '').slice(0, 7);
    return /^\d{4}-\d{2}$/.test(ym) && ym > lastKey;
  }).length;

  const full24Months = new Array<{ key: string; bulan: string; totalAnggota: number; anggotaBaru: number }>(
    buckets.length
  );
  let cumulative = beforeWindowCount;
  for (let i = 0; i < buckets.length; i++) {
    const liveJoins = activeUsers.filter((u) => u.joinDate?.slice(0, 7) === buckets[i].key).length;
    const anggotaBaru = i === buckets.length - 1 ? liveJoins + futureCount : liveJoins;
    cumulative += anggotaBaru;
    full24Months[i] = {
      key: buckets[i].key,
      bulan: buckets[i].bulan,
      totalAnggota: cumulative,
      anggotaBaru,
    };
  }

  const latest12 = full24Months.slice(12).map((cur, idx) => {
    const prev = full24Months[idx];
    return enrichPoint(cur.key, cur.bulan, cur.totalAnggota, cur.anggotaBaru, {
      label: prev.bulan,
      totalAnggota: prev.totalAnggota,
      anggotaBaru: prev.anggotaBaru,
    });
  });

  const sliceCount = range === '3m' ? 3 : range === '6m' ? 6 : 12;
  const sliced = latest12.slice(-sliceCount);

  if (includeForecast && sliced.length >= 2) {
    const totalValues = sliced.map((pt) => pt.totalAnggota ?? 0);
    const newValues = sliced.map((pt) => pt.anggotaBaru ?? 0);
    const totalReg = computeLinearRegression(totalValues);
    const newReg = computeLinearRegression(newValues);

    const lastIdx = sliced.length - 1;
    const lastActual = sliced[lastIdx];
    sliced[lastIdx] = {
      ...lastActual,
      forecastTotalAnggota: lastActual.totalAnggota,
      forecastAnggotaBaru: lastActual.anggotaBaru,
    };

    let prevProjTotal = lastActual.totalAnggota ?? 0;
    for (let step = 1; step <= 3; step++) {
      const futureDate = new Date(now.getFullYear(), now.getMonth() + step, 1);
      const periodKey = `${futureDate.getFullYear()}-${String(futureDate.getMonth() + 1).padStart(2, '0')}`;
      const bulan = `${INDONESIAN_MONTHS[futureDate.getMonth()]} ${futureDate.getFullYear()}`;
      const x = lastIdx + step;
      const rawProjTotal = Math.round(totalReg.intercept + totalReg.slope * x);
      const projTotal = totalReg.slope >= 0 ? Math.max(prevProjTotal, rawProjTotal) : Math.max(0, rawProjTotal);
      const projNew = Math.max(0, Math.round(newReg.intercept + newReg.slope * x));
      const growthPct = prevProjTotal > 0 ? ((projTotal - prevProjTotal) / prevProjTotal) * 100 : null;
      prevProjTotal = projTotal;

      sliced.push({
        periodKey,
        bulan,
        totalAnggota: null,
        anggotaBaru: null,
        forecastTotalAnggota: projTotal,
        forecastAnggotaBaru: projNew,
        isForecast: true,
        prevYearLabel: '',
        prevYearTotalAnggota: null,
        prevYearAnggotaBaru: null,
        yoyTotalDeltaPct: null,
        yoyNewDeltaPct: null,
        periodTarget,
        targetKumulatif: projTotal,
        targetAchievementPct: periodTarget > 0 ? (projNew / periodTarget) * 100 : 0,
        growthPct,
        shareOfCurrentPct: totalMembers > 0 ? (projTotal / totalMembers) * 100 : 0,
        estimatedDuesTotal: projTotal * duesPerMember,
        estimatedNewDues: projNew * duesPerMember,
      });
    }
  }

  return applyCumulativeTargets(sliced);
}

interface TopDeptNewJoin {
  department: Department;
  newMembers: number;
  liveJoinedCount: number;
  sharePct: number;
}

function computeTopDepartmentsForPeriod(
  point: MemberGrowthPoint,
  departments: Department[],
  activeUsers: PublicUser[]
): TopDeptNewJoin[] {
  const activeDepts = departments.filter((d) => d.active);
  const newMembersInPeriod = point.anggotaBaru ?? 0;
  if (point.isForecast || activeDepts.length === 0 || newMembersInPeriod <= 0) return [];

  const liveByDept = new Map<string, number>();
  const deptTotalById = new Map<string, number>();
  for (const u of activeUsers) {
    if (u.departmentId) {
      deptTotalById.set(u.departmentId, (deptTotalById.get(u.departmentId) || 0) + 1);
      if (u.joinDate?.startsWith(point.periodKey)) {
        liveByDept.set(u.departmentId, (liveByDept.get(u.departmentId) || 0) + 1);
      }
    }
  }

  const allocations = activeDepts
    .map((dept) => {
      const liveJoinedCount = liveByDept.get(dept.id) || 0;
      const totalInDept = deptTotalById.get(dept.id) || 0;
      return {
        department: dept,
        liveJoinedCount,
        totalInDept,
        newMembers: liveJoinedCount > 0 ? liveJoinedCount : 0,
      };
    })
    .filter((item) => item.newMembers > 0);

  if (allocations.length === 0) {
    // Fallback jika anggota belum memiliki tanggal bergabung yang cocok dengan format YYYY-MM
    return activeDepts
      .map((dept) => ({
        department: dept,
        newMembers: deptTotalById.get(dept.id) || 0,
        liveJoinedCount: deptTotalById.get(dept.id) || 0,
        sharePct:
          newMembersInPeriod > 0
            ? ((deptTotalById.get(dept.id) || 0) / newMembersInPeriod) * 100
            : 0,
      }))
      .filter((item) => item.newMembers > 0)
      .sort((a, b) => b.newMembers - a.newMembers)
      .slice(0, 5);
  }

  return allocations
    .sort((a, b) => {
      if (b.newMembers !== a.newMembers) return b.newMembers - a.newMembers;
      return b.totalInDept - a.totalInDept;
    })
    .slice(0, 5)
    .map((item) => ({
      department: item.department,
      newMembers: item.newMembers,
      liveJoinedCount: item.liveJoinedCount,
      sharePct: newMembersInPeriod > 0 ? (item.newMembers / newMembersInPeriod) * 100 : 0,
    }));
}

interface MemberGrowthTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: MemberGrowthPoint }>;
  isYearly: boolean;
  showYoY: boolean;
}

const MemberGrowthTooltip: React.FC<MemberGrowthTooltipProps> = ({ active, payload, isYearly, showYoY }) => {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const point = payload[0].payload;
  const isForecast = Boolean(point.isForecast);
  const totalVal = isForecast ? (point.forecastTotalAnggota ?? 0) : (point.totalAnggota ?? 0);
  const newVal = isForecast ? (point.forecastAnggotaBaru ?? 0) : (point.anggotaBaru ?? 0);
  const formatPct = (val: number) =>
    val.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <div className="min-w-[260px] rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
        <span className="font-bold text-slate-900">
          {point.bulan}
          {isForecast ? ' (Proyeksi)' : ''}
        </span>
        {isForecast ? (
          <span className="font-mono text-[11px] font-bold text-sky-700">Regresi Linear</span>
        ) : (
          <span className="font-mono text-[11px] font-bold text-emerald-700">
            {point.growthPct !== null ? `+${formatPct(point.growthPct)}% ${isYearly ? 'YoY' : 'MoM'}` : 'Basis Awal'}
          </span>
        )}
      </div>

      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className={`h-2 w-2 rounded-full ${isForecast ? 'bg-sky-600' : 'bg-blue-900'}`} />
            {isForecast ? 'Proyeksi Total Anggota' : 'Total Anggota'}
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {totalVal.toLocaleString('id-ID')} ({formatPct(point.shareOfCurrentPct)}%)
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className={`h-2 w-2 rounded-full ${isForecast ? 'bg-rose-600' : 'bg-teal-600'}`} />
            {isForecast
              ? 'Proyeksi Anggota Baru / Bln'
              : isYearly
                ? 'Anggota Baru / Thn'
                : 'Anggota Baru / Bln'}
          </span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              isForecast ? 'text-rose-700' : 'text-teal-700'
            }`}
          >
            +{newVal.toLocaleString('id-ID')} orang
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-0.5 w-2.5 bg-amber-600" />
            Target ({point.periodTarget.toLocaleString('id-ID')})
          </span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              point.targetAchievementPct >= 100 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {formatPct(point.targetAchievementPct)}% tercapai
          </span>
        </div>
      </div>

      {showYoY && !isYearly && !isForecast && point.prevYearLabel && (
        <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2">
          <div className="flex items-center justify-between gap-4">
            <span className="font-semibold text-indigo-700">Vs {point.prevYearLabel} (YoY)</span>
            {point.yoyTotalDeltaPct !== null && (
              <span className="font-mono text-[11px] font-bold text-indigo-700">
                {point.yoyTotalDeltaPct >= 0 ? '+' : ''}
                {formatPct(point.yoyTotalDeltaPct)}% total
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="h-2 w-2 rounded-full bg-indigo-500" />
              Total Tahun Lalu
            </span>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {(point.prevYearTotalAnggota ?? 0).toLocaleString('id-ID')} orang
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              Baru Tahun Lalu
            </span>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              +{(point.prevYearAnggotaBaru ?? 0).toLocaleString('id-ID')}
              {point.yoyNewDeltaPct !== null
                ? ` (${point.yoyNewDeltaPct >= 0 ? '+' : ''}${formatPct(point.yoyNewDeltaPct)}%)`
                : ''}
            </span>
          </div>
        </div>
      )}

      <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">
            {isForecast ? 'Est. Potensi Iuran / Bln' : 'Potensi Iuran / Bln'}
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            Rp {point.estimatedDuesTotal.toLocaleString('id-ID')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">
            {isForecast ? 'Est. Kontribusi Baru / Bln' : 'Kontribusi Baru / Bln'}
          </span>
          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
            +Rp {point.estimatedNewDues.toLocaleString('id-ID')}
          </span>
        </div>
      </div>
    </div>
  );
};

export const AdminSidebarApp: React.FC<AdminSidebarAppProps> = ({
  currentUser,
  onBackToPublic,
  onOpenPortal,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [csvError, setCsvError] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [growthTimeRange, setGrowthTimeRange] = useState<MemberGrowthRange>('6m');
  const [growthChartMode, setGrowthChartMode] = useState<'gabungan' | 'kumulatif' | 'bulanan'>('gabungan');
  const [showYoYComparison, setShowYoYComparison] = useState(false);
  const [showForecast, setShowForecast] = useState(false);
  const [topDepartmentsOnly, setTopDepartmentsOnly] = useState(false);
  const [deptCategoryFilter, setDeptCategoryFilter] = useState<string>('all');
  const [selectedGrowthPoint, setSelectedGrowthPoint] = useState<MemberGrowthPoint | null>(null);
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState('20');
  const [targetBusy, setTargetBusy] = useState(false);
  const [targetError, setTargetError] = useState('');
  const [targetNotice, setTargetNotice] = useState('');
  const [msgFilter, setMsgFilter] = useState<'Semua' | 'Belum Dibaca' | 'Ditindaklanjuti'>('Semua');
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [msgBusyId, setMsgBusyId] = useState<string | null>(null);
  const [msgError, setMsgError] = useState('');

  const loadData = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
      }
      const res = await api.getAdminOverview();
      setData(res);
      setError('');
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Gagal memuat panel pengurus.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadData(false);
    return subscribeRealtimeUpdates({
      enabled: true,
      onUpdate: () => {
        loadData(true);
      },
    });
  }, [loadData]);

  useEffect(() => {
    if (editingTarget) return;
    const savedTarget = data?.settings?.monthlyMemberGrowthTarget;
    if (typeof savedTarget === 'number' && savedTarget > 0) {
      setTargetInput(String(savedTarget));
    }
  }, [data?.settings?.monthlyMemberGrowthTarget, editingTarget]);

  const canViewActivityLogs = isOwnerAdminUser(currentUser);
  const visibleAdminMenu = canViewActivityLogs
    ? ADMIN_MENU
    : ADMIN_MENU.filter((item) => item.id !== 'log');

  useEffect(() => {
    if (!canViewActivityLogs && activeTab === 'log') {
      setActiveTab('dashboard');
    }
  }, [activeTab, canViewActivityLogs]);

  useEffect(() => {
    if (!selectedGrowthPoint) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedGrowthPoint(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedGrowthPoint]);

  const handleDownloadCsv = async () => {
    setCsvError('');
    try {
      const token = getStoredToken();
      const res = await fetch(resolveApiUrl('/api/admin/reports/export'), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error((errData as { error?: string }).error || 'Gagal mengunduh laporan CSV.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'laporan-spm-departemen.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await loadData();
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Gagal mengunduh laporan CSV.');
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm font-semibold text-slate-800">Memuat Panel Pengurus & Administrator...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-red-700">{error || 'Gagal memuat data.'}</p>
          <button
            type="button"
            onClick={onBackToPublic}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Kembali ke Website
          </button>
        </div>
      </div>
    );
  }

  const visibleUsers = data.users.filter(isVisibleMemberUser);
  const activeMemberUsers = visibleUsers.filter((u) => u.status === 'aktif');
  const memberStatsByDeptId = new Map<string, { total: number; active: number }>();
  for (const u of visibleUsers) {
    if (!u.departmentId) continue;
    const current = memberStatsByDeptId.get(u.departmentId) || { total: 0, active: 0 };
    current.total += 1;
    if (u.status === 'aktif') {
      current.active += 1;
    }
    memberStatsByDeptId.set(u.departmentId, current);
  }

  const totalMembers = activeMemberUsers.length;
  const activeDepts = data.departments.filter((d) => d.active).length;
  const openComplaints = data.complaints.filter((c) => c.status !== 'Selesai').length;
  const cashBalance = data.financeEntries.reduce(
    (s, f) => s + (f.type === 'pemasukan' ? f.amount : -f.amount),
    0
  );
  const visibleUserIds = new Set(visibleUsers.map((u) => u.id));
  const activeMemberDues = (data.dues || []).filter((d) => visibleUserIds.has(d.userId));
  const paidDuesCount = activeMemberDues.filter((d) => d.status === 'Lunas').length;
  const activeMenuLabel = visibleAdminMenu.find((m) => m.id === activeTab)?.label || 'Dashboard Pengurus';
  const monthlyTarget =
    typeof data.settings.monthlyMemberGrowthTarget === 'number' && data.settings.monthlyMemberGrowthTarget > 0
      ? data.settings.monthlyMemberGrowthTarget
      : 20;
  const activePeriodTarget = growthTimeRange === 'all' ? monthlyTarget * 12 : monthlyTarget;
  const yoyActive = showYoYComparison && growthTimeRange !== 'all';
  const forecastActive = showForecast && growthTimeRange !== 'all';
  const memberGrowthData = buildMemberGrowthSeries(
    totalMembers,
    activeMemberUsers,
    growthTimeRange,
    data.settings.monthlyDuesAmount,
    monthlyTarget,
    forecastActive
  );
  const actualPoints = memberGrowthData.filter((pt) => !pt.isForecast);
  const totalGrowthInRange = actualPoints.reduce((s, item) => s + (item.anggotaBaru ?? 0), 0);
  const latestPoint = actualPoints[actualPoints.length - 1];
  const forecastEndPoint = forecastActive ? memberGrowthData[memberGrowthData.length - 1] : undefined;
  const latestPeriodNew = latestPoint?.anggotaBaru ?? 0;
  const latestYoYDeltaPct = latestPoint?.yoyTotalDeltaPct ?? null;
  const latestTargetPct = activePeriodTarget > 0 ? (latestPeriodNew / activePeriodTarget) * 100 : 0;
  const maxTargetKumulatif = memberGrowthData.reduce((m, item) => Math.max(m, item.targetKumulatif), 0);
  const maxForecastTotal = memberGrowthData.reduce(
    (m, item) => Math.max(m, item.forecastTotalAnggota ?? 0),
    0
  );
  const maxForecastNew = memberGrowthData.reduce(
    (m, item) => Math.max(m, item.forecastAnggotaBaru ?? 0),
    0
  );
  const minPrevYearTotal = actualPoints.reduce(
    (m, item) => Math.min(m, item.prevYearTotalAnggota ?? m),
    actualPoints[0]?.prevYearTotalAnggota ?? 0
  );
  const maxPrevYearNew = actualPoints.reduce((m, item) => Math.max(m, item.prevYearAnggotaBaru ?? 0), 0);
  const growthPeriodRange =
    actualPoints.length > 0
      ? `${actualPoints[0].bulan} – ${actualPoints[actualPoints.length - 1].bulan}${
          forecastActive && forecastEndPoint ? ` (+Proyeksi s.d. ${forecastEndPoint.bulan})` : ''
        }`
      : '';
  const growthRangeLabel =
    growthTimeRange === '3m'
      ? '3 Bulan'
      : growthTimeRange === '6m'
        ? '6 Bulan'
        : growthTimeRange === '1y'
          ? '1 Tahun'
          : 'Sepanjang Waktu';

  const handleToggleYoY = () => {
    if (!showYoYComparison && growthTimeRange === 'all') {
      setGrowthTimeRange('1y');
    }
    setShowYoYComparison((prev) => !prev);
  };

  const handleToggleForecast = () => {
    if (!showForecast && growthTimeRange === 'all') {
      setGrowthTimeRange('6m');
    }
    setShowForecast((prev) => !prev);
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    setTargetError('');
    setTargetNotice('');
    const parsed = Math.round(Number(targetInput));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5000) {
      setTargetError('Masukkan target antara 1 hingga 5.000 anggota/bulan.');
      return;
    }
    setTargetBusy(true);
    try {
      const res = await api.adminUpdateMemberGrowthTarget(parsed);
      setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
      setEditingTarget(false);
      setTargetNotice(`Target pertumbuhan bulanan ditetapkan: ${parsed.toLocaleString('id-ID')} anggota/bulan.`);
    } catch (err) {
      setTargetError(err instanceof Error ? err.message : 'Gagal menyimpan target pertumbuhan.');
    } finally {
      setTargetBusy(false);
    }
  };

  const handleDownloadChartCsv = () => {
    const sanitizeCsvCell = (val: string | number): string => {
      const str = String(val);
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Periode',
      'Kode Periode',
      ...(forecastActive ? ['Status Data'] : []),
      'Total Anggota Aktif',
      growthTimeRange === 'all' ? 'Anggota Baru per Tahun' : 'Anggota Baru per Bulan',
      'Target Pertumbuhan',
      'Capaian Target (%)',
      'Laju Pertumbuhan (%)',
      'Porsi Basis Saat Ini (%)',
      'Potensi Iuran Bulanan (IDR)',
      'Kontribusi Iuran Baru per Bulan (IDR)',
      ...(yoyActive
        ? ['Periode Tahun Lalu', 'Total Anggota (Tahun Lalu)', 'Anggota Baru (Tahun Lalu)', 'Pertumbuhan Total YoY (%)']
        : []),
    ];

    const rows = memberGrowthData.map((point) => {
      const totalVal = point.isForecast ? (point.forecastTotalAnggota ?? 0) : (point.totalAnggota ?? 0);
      const newVal = point.isForecast ? (point.forecastAnggotaBaru ?? 0) : (point.anggotaBaru ?? 0);
      return [
        sanitizeCsvCell(point.bulan),
        sanitizeCsvCell(point.periodKey),
        ...(forecastActive ? [sanitizeCsvCell(point.isForecast ? 'Proyeksi Regresi' : 'Aktual')] : []),
        totalVal,
        newVal,
        point.periodTarget,
        sanitizeCsvCell(point.targetAchievementPct.toFixed(2)),
        sanitizeCsvCell(point.growthPct !== null ? point.growthPct.toFixed(2) : 'Basis Awal'),
        sanitizeCsvCell(point.shareOfCurrentPct.toFixed(2)),
        point.estimatedDuesTotal,
        point.estimatedNewDues,
        ...(yoyActive
          ? [
              sanitizeCsvCell(point.isForecast ? '-' : point.prevYearLabel),
              point.isForecast ? '-' : (point.prevYearTotalAnggota ?? '-'),
              point.isForecast ? '-' : (point.prevYearAnggotaBaru ?? '-'),
              sanitizeCsvCell(!point.isForecast && point.yoyTotalDeltaPct !== null ? point.yoyTotalDeltaPct.toFixed(2) : '-'),
            ]
          : []),
      ];
    });

    const csvContent =
      '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tren-pertumbuhan-anggota-${growthTimeRange}${yoyActive ? '-yoy' : ''}${forecastActive ? '-forecast' : ''}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar 260px */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-900 text-slate-200 lg:flex">
        <div className="flex h-16 items-center justify-between gap-2 border-b border-slate-800 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={resolveBrandLogoUrl(data.settings.logoUrl)}
              alt={`Logo ${data.settings.shortName}`}
              referrerPolicy="no-referrer"
              className="h-7 w-7 shrink-0 rounded bg-white p-0.5 object-contain"
            />
            <span className="truncate text-sm font-bold tracking-tight text-white">
              Panel {data.settings.shortName}
            </span>
          </div>
          <span className="shrink-0 font-mono text-[11px] uppercase text-blue-300">{currentUser.role}</span>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {visibleAdminMenu.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'bg-blue-900 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3 space-y-1.5">
          <button
            type="button"
            onClick={onOpenPortal}
            className="flex w-full items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
          >
            <User className="h-3.5 w-3.5" />
            Portal Anggota Saya
          </button>
          <button
            type="button"
            onClick={onBackToPublic}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Website Publik
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-300 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="hidden sm:inline">Panel Pengurus & Admin</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeMenuLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-900">{currentUser.name}</p>
              <p className="text-[11px] text-slate-500 capitalize">{currentUser.role}</p>
            </div>
          </div>
        </header>

        {mobileNavOpen && (
          <div className="border-b border-slate-200 bg-slate-900 p-4 text-white lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {visibleAdminMenu.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setActiveTab(item.id); setMobileNavOpen(false); }}
                  className={`rounded-lg px-3 py-2 text-left text-xs font-medium ${
                    activeTab === item.id ? 'bg-blue-900 text-white' : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            {csvError && (
              <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {csvError}
              </div>
            )}
            {activeTab === 'dashboard' && (
              <div className="space-y-8">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">Dashboard Pengurus & Administrator</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Ikhtisar operasional organisasi lintas {data.departments.length} departemen perusahaan farmasi.
                  </p>
                </div>

                <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-4">
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Total Anggota Aktif</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      {totalMembers.toLocaleString('id-ID')}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeDepts} departemen aktif · {visibleUsers.length} tercatat
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Pengaduan Aktif</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">{openComplaints}</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pengaduan')}
                      className="mt-1 text-xs font-semibold text-blue-900 hover:underline"
                    >
                      Kelola Advokasi
                    </button>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Aspirasi Departemen</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      {data.aspirations.length}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('aspirasi')}
                      className="mt-1 text-xs font-semibold text-blue-900 hover:underline"
                    >
                      Tinjau Aspirasi
                    </button>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500">Saldo Kas Serikat</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                      Rp {cashBalance.toLocaleString('id-ID')}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('keuangan')}
                        className="text-xs font-semibold text-blue-900 hover:underline"
                      >
                        Buku Kas
                      </button>
                      <span className="text-[11px] text-slate-500">
                        {paidDuesCount} iuran lunas
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tren Pertumbuhan Anggota per Bulan (Recharts) */}
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-col gap-4 border-b border-slate-100 pb-4">
                    <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          Tren Pertumbuhan Anggota {growthTimeRange === 'all' ? 'Sepanjang Waktu' : 'per Bulan'}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {growthTimeRange === 'all'
                            ? `Perkembangan total anggota aktif dan penambahan anggota baru per tahun (${growthPeriodRange})`
                            : `Perkembangan total anggota aktif dan penambahan anggota baru per bulan (${growthPeriodRange})`}
                        </p>
                      </div>
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`${growthTimeRange}-${totalGrowthInRange}-${yoyActive}-${forecastActive}`}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: 'easeOut' }}
                          className="flex flex-wrap items-center gap-4 text-xs"
                        >
                          <div>
                            <span className="text-slate-500">Penambahan ({growthRangeLabel}): </span>
                            <span className="font-mono font-bold text-teal-700 tabular-nums">
                              +{totalGrowthInRange.toLocaleString('id-ID')} anggota
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500">
                              {growthTimeRange === 'all' ? 'Tahun Ini: ' : 'Bulan Ini: '}
                            </span>
                            <span className="font-mono font-bold text-blue-900 tabular-nums">
                              +{latestPeriodNew.toLocaleString('id-ID')}
                            </span>
                          </div>
                          {yoyActive && latestYoYDeltaPct !== null && (
                            <div>
                              <span className="text-slate-500">YoY ({latestPoint?.prevYearLabel}): </span>
                              <span className="font-mono font-bold text-indigo-700 tabular-nums">
                                {latestYoYDeltaPct >= 0 ? '+' : ''}
                                {latestYoYDeltaPct.toLocaleString('id-ID', {
                                  minimumFractionDigits: 1,
                                  maximumFractionDigits: 1,
                                })}
                                %
                              </span>
                            </div>
                          )}
                          {forecastActive && forecastEndPoint?.forecastTotalAnggota != null && (
                            <div>
                              <span className="text-slate-500">Proyeksi (+3 Bln): </span>
                              <span className="font-mono font-bold text-sky-700 tabular-nums">
                                {forecastEndPoint.forecastTotalAnggota.toLocaleString('id-ID')} anggota
                              </span>
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-medium text-slate-500">Rentang Waktu:</span>
                        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                          {(
                            [
                              { id: '3m', label: '3 Bulan Terakhir' },
                              { id: '6m', label: '6 Bulan Terakhir' },
                              { id: '1y', label: '1 Tahun Terakhir' },
                              { id: 'all', label: 'Sepanjang Waktu' },
                            ] as const
                          ).map((opt) => {
                            const isActive = growthTimeRange === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setGrowthTimeRange(opt.id)}
                                className={`relative rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {isActive && (
                                  <motion.span
                                    layoutId="adminGrowthRangeIndicator"
                                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                    className="absolute inset-0 rounded-md bg-blue-900 shadow-xs"
                                  />
                                )}
                                <span className="relative z-10">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                          {(
                            [
                              { id: 'gabungan', label: 'Gabungan' },
                              { id: 'kumulatif', label: 'Total Anggota' },
                              { id: 'bulanan', label: 'Anggota Baru' },
                            ] as const
                          ).map((opt) => {
                            const isActive = growthChartMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setGrowthChartMode(opt.id)}
                                className={`relative rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                                }`}
                              >
                                {isActive && (
                                  <motion.span
                                    layoutId="adminGrowthModeIndicator"
                                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                    className="absolute inset-0 rounded-md bg-white shadow-xs"
                                  />
                                )}
                                <span className="relative z-10">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={handleToggleYoY}
                          aria-pressed={yoyActive}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                            yoyActive
                              ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <GitCompareArrows className={`h-3.5 w-3.5 ${yoyActive ? 'text-white' : 'text-indigo-600'}`} />
                          Bandingkan YoY
                        </button>

                        <button
                          type="button"
                          onClick={handleToggleForecast}
                          aria-pressed={forecastActive}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                            forecastActive
                              ? 'border-sky-600 bg-sky-600 text-white shadow-xs'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <TrendingUp className={`h-3.5 w-3.5 ${forecastActive ? 'text-white' : 'text-sky-600'}`} />
                          Forecast Trend
                        </button>

                        <button
                          type="button"
                          onClick={handleDownloadChartCsv}
                          disabled={memberGrowthData.length === 0}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5 text-slate-500" />
                          Download Chart Data
                        </button>
                      </div>
                    </div>

                    {/* Bar Kontrol Target Pertumbuhan Anggota Bulanan */}
                    <div className="flex flex-col justify-between gap-3 rounded-lg border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5 sm:flex-row sm:items-center">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                          <Target className="h-3.5 w-3.5 text-amber-600" />
                          Target Pertumbuhan Bulanan:{' '}
                          <span className="font-mono font-bold text-amber-800 tabular-nums">
                            {monthlyTarget.toLocaleString('id-ID')} anggota/bln
                          </span>
                          {growthTimeRange === 'all' && (
                            <span className="text-[11px] font-normal text-slate-500">
                              ({activePeriodTarget.toLocaleString('id-ID')}/thn)
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-slate-600">
                          Capaian {growthTimeRange === 'all' ? 'Tahun Ini' : 'Bulan Ini'}:{' '}
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              latestTargetPct >= 100 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {latestPeriodNew.toLocaleString('id-ID')}/{activePeriodTarget.toLocaleString('id-ID')} (
                            {latestTargetPct.toLocaleString('id-ID', {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}
                            %)
                          </span>
                        </span>
                      </div>

                      {editingTarget ? (
                        <form onSubmit={handleSaveTarget} className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={5000}
                            value={targetInput}
                            onChange={(e) => setTargetInput(e.target.value)}
                            aria-label="Target pertumbuhan anggota per bulan"
                            className="w-24 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 focus:border-blue-900 focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={targetBusy}
                            className="rounded-md bg-blue-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                          >
                            {targetBusy ? 'Menyimpan...' : 'Simpan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTarget(false);
                              setTargetError('');
                              setTargetInput(String(monthlyTarget));
                            }}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Batal
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetNotice('');
                            setTargetError('');
                            setTargetInput(String(monthlyTarget));
                            setEditingTarget(true);
                          }}
                          className="self-start rounded-md border border-amber-300 bg-white px-3 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-50 sm:self-auto"
                        >
                          Atur Target
                        </button>
                      )}
                    </div>

                    {targetError && (
                      <p className="text-xs font-medium text-red-600">{targetError}</p>
                    )}
                    {targetNotice && !editingTarget && (
                      <p className="text-xs font-medium text-emerald-700">{targetNotice}</p>
                    )}
                  </div>

                  <div className="mt-5 h-72 w-full">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${growthTimeRange}-${growthChartMode}-${yoyActive}-${forecastActive}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="h-full w-full cursor-pointer"
                      >
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                          <ComposedChart
                            data={memberGrowthData}
                            margin={{ top: 10, right: 8, left: -8, bottom: 0 }}
                            onClick={(state) => {
                              const rawIdx = state?.activeTooltipIndex;
                              const idx =
                                typeof rawIdx === 'number'
                                  ? rawIdx
                                  : memberGrowthData.findIndex((item) => item.bulan === String(state?.activeLabel || ''));
                              const clickedPoint = idx >= 0 ? memberGrowthData[idx] : undefined;
                              if (clickedPoint && !clickedPoint.isForecast) {
                                setSelectedGrowthPoint(clickedPoint);
                              }
                            }}
                          >
                            <defs>
                              <linearGradient id="adminMemberAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#1e3a8a" stopOpacity={0.2} />
                                <stop offset="95%" stopColor="#1e3a8a" stopOpacity={0.01} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis
                              dataKey="bulan"
                              tick={{ fontSize: 12, fill: '#64748b' }}
                              axisLine={{ stroke: '#cbd5e1' }}
                              tickLine={false}
                            />
                            {(growthChartMode === 'gabungan' || growthChartMode === 'kumulatif') && (
                              <YAxis
                                yAxisId="total"
                                domain={[
                                  (dataMin: number) => {
                                    const minVal = yoyActive ? Math.min(dataMin, minPrevYearTotal) : dataMin;
                                    return Math.max(0, minVal - Math.max(2, Math.ceil(minVal * 0.15)));
                                  },
                                  (dataMax: number) => {
                                    const ceiling = Math.max(
                                      dataMax,
                                      growthChartMode === 'kumulatif' ? maxTargetKumulatif : 0,
                                      forecastActive ? maxForecastTotal : 0
                                    );
                                    return ceiling + Math.max(2, Math.ceil(ceiling * 0.2));
                                  },
                                ]}
                                tick={{ fontSize: 12, fill: '#64748b' }}
                                axisLine={false}
                                tickLine={false}
                                allowDecimals={false}
                                tickFormatter={(val: number) => val.toLocaleString('id-ID')}
                              />
                            )}
                            {(growthChartMode === 'gabungan' || growthChartMode === 'bulanan') && (
                              <YAxis
                                yAxisId="baru"
                                orientation={growthChartMode === 'gabungan' ? 'right' : 'left'}
                                domain={[
                                  0,
                                  (dataMax: number) => {
                                    const ceiling = Math.max(
                                      dataMax,
                                      activePeriodTarget,
                                      yoyActive ? maxPrevYearNew : 0,
                                      forecastActive ? maxForecastNew : 0
                                    );
                                    return ceiling + Math.max(4, Math.ceil(ceiling * 0.15));
                                  },
                                ]}
                                tick={{ fontSize: 12, fill: '#0f766e' }}
                                axisLine={false}
                                tickLine={false}
                                allowDecimals={false}
                              />
                            )}
                            <Tooltip content={<MemberGrowthTooltip isYearly={growthTimeRange === 'all'} showYoY={yoyActive} />} />
                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                            {(growthChartMode === 'gabungan' || growthChartMode === 'kumulatif') && (
                              <Area
                                yAxisId="total"
                                type="monotone"
                                dataKey="totalAnggota"
                                name="Total Anggota Aktif (Orang)"
                                stroke="#1e3a8a"
                                strokeWidth={2.5}
                                fill="url(#adminMemberAreaGrad)"
                                connectNulls={false}
                                dot={{ r: 3.5, fill: '#1e3a8a', strokeWidth: 0 }}
                                activeDot={(dotProps: { cx?: number; cy?: number; payload?: MemberGrowthPoint }) => {
                                  if (
                                    typeof dotProps.cx !== 'number' ||
                                    typeof dotProps.cy !== 'number' ||
                                    dotProps.payload?.isForecast
                                  ) {
                                    return <g />;
                                  }
                                  return (
                                    <circle
                                      cx={dotProps.cx}
                                      cy={dotProps.cy}
                                      r={6}
                                      fill="#1e3a8a"
                                      stroke="#ffffff"
                                      strokeWidth={2}
                                      className="cursor-pointer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (dotProps.payload && !dotProps.payload.isForecast) {
                                          setSelectedGrowthPoint(dotProps.payload);
                                        }
                                      }}
                                    />
                                  );
                                }}
                                isAnimationActive
                                animationDuration={550}
                                animationEasing="ease-out"
                              />
                            )}
                            {forecastActive && (growthChartMode === 'gabungan' || growthChartMode === 'kumulatif') && (
                              <Line
                                yAxisId="total"
                                type="linear"
                                dataKey="forecastTotalAnggota"
                                name="Proyeksi Total Anggota (3 Bln)"
                                stroke="#0284c7"
                                strokeDasharray="2 5"
                                strokeWidth={2.5}
                                strokeLinecap="round"
                                connectNulls={false}
                                dot={{ r: 3.5, fill: '#ffffff', stroke: '#0284c7', strokeWidth: 2 }}
                                activeDot={{ r: 5.5, fill: '#0284c7', stroke: '#ffffff', strokeWidth: 2 }}
                                isAnimationActive
                                animationDuration={500}
                              />
                            )}
                            {yoyActive && (growthChartMode === 'gabungan' || growthChartMode === 'kumulatif') && (
                              <Line
                                yAxisId="total"
                                type="monotone"
                                dataKey="prevYearTotalAnggota"
                                name="Total Anggota (Tahun Lalu)"
                                stroke="#6366f1"
                                strokeDasharray="4 4"
                                strokeWidth={2}
                                connectNulls={false}
                                dot={{ r: 2.5, fill: '#6366f1' }}
                                isAnimationActive
                                animationDuration={500}
                              />
                            )}
                            {growthChartMode === 'kumulatif' && (
                              <Line
                                yAxisId="total"
                                type="monotone"
                                dataKey="targetKumulatif"
                                name="Target Kumulatif (Orang)"
                                stroke="#d97706"
                                strokeDasharray="6 4"
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive
                                animationDuration={500}
                              />
                            )}
                            {(growthChartMode === 'gabungan' || growthChartMode === 'bulanan') && (
                              <Bar
                                yAxisId="baru"
                                dataKey="anggotaBaru"
                                name={growthTimeRange === 'all' ? 'Anggota Baru / Tahun (Orang)' : 'Anggota Baru / Bulan (Orang)'}
                                fill="#0d9488"
                                radius={[4, 4, 0, 0]}
                                maxBarSize={yoyActive ? 24 : 32}
                                cursor="pointer"
                                onClick={(barItem) => {
                                  const payload = (barItem as { payload?: MemberGrowthPoint })?.payload;
                                  if (payload && !payload.isForecast) {
                                    setSelectedGrowthPoint(payload);
                                  }
                                }}
                                isAnimationActive
                                animationDuration={500}
                                animationBegin={60}
                                animationEasing="ease-out"
                              />
                            )}
                            {forecastActive && (growthChartMode === 'gabungan' || growthChartMode === 'bulanan') && (
                              <Line
                                yAxisId="baru"
                                type="linear"
                                dataKey="forecastAnggotaBaru"
                                name="Proyeksi Anggota Baru (3 Bln)"
                                stroke="#e11d48"
                                strokeDasharray="2 5"
                                strokeWidth={2.5}
                                strokeLinecap="round"
                                connectNulls={false}
                                dot={{ r: 3.5, fill: '#ffffff', stroke: '#e11d48', strokeWidth: 2 }}
                                activeDot={{ r: 5.5, fill: '#e11d48', stroke: '#ffffff', strokeWidth: 2 }}
                                isAnimationActive
                                animationDuration={500}
                              />
                            )}
                            {yoyActive && (growthChartMode === 'gabungan' || growthChartMode === 'bulanan') && (
                              <Bar
                                yAxisId="baru"
                                dataKey="prevYearAnggotaBaru"
                                name="Anggota Baru (Tahun Lalu)"
                                fill="#94a3b8"
                                radius={[4, 4, 0, 0]}
                                maxBarSize={24}
                                cursor="pointer"
                                onClick={(barItem) => {
                                  const payload = (barItem as { payload?: MemberGrowthPoint })?.payload;
                                  if (payload && !payload.isForecast) {
                                    setSelectedGrowthPoint(payload);
                                  }
                                }}
                                isAnimationActive
                                animationDuration={500}
                                animationBegin={90}
                                animationEasing="ease-out"
                              />
                            )}
                            {(growthChartMode === 'gabungan' || growthChartMode === 'bulanan') && (
                              <ReferenceLine
                                yAxisId="baru"
                                y={activePeriodTarget}
                                stroke="#d97706"
                                strokeDasharray="6 4"
                                strokeWidth={2}
                                ifOverflow="extendDomain"
                                label={{
                                  value: `Target: ${activePeriodTarget.toLocaleString('id-ID')}/${growthTimeRange === 'all' ? 'thn' : 'bln'}`,
                                  position: 'insideTopRight',
                                  fill: '#b45309',
                                  fontSize: 11,
                                  fontWeight: 700,
                                }}
                              />
                            )}
                          </ComposedChart>
                        </ResponsiveContainer>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-400">
                    Klik batang atau titik periode aktual pada grafik untuk melihat 5 departemen dengan penambahan anggota baru terbanyak.
                    {forecastActive ? ' Garis bertitik menampilkan proyeksi regresi linear 3 bulan ke depan.' : ''}
                  </p>
                </div>

                {/* Top Departments Bar + Contact Inbox */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <motion.div
                    layout="size"
                    transition={{ layout: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
                    className="lg:col-span-7 self-start rounded-xl border border-slate-200 bg-white p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-slate-900">Sebaran Anggota per Departemen Terbesar</h2>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          value={deptCategoryFilter}
                          onChange={(e) => setDeptCategoryFilter(e.target.value)}
                          aria-label="Filter kategori departemen"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 focus:border-blue-900 focus:outline-hidden"
                        >
                          <option value="all">Semua Kategori</option>
                          {Array.from(new Set(data.departments.map((d) => d.category))).map((category) => (
                            <option key={category} value={category}>
                              {category}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setTopDepartmentsOnly((prev) => !prev)}
                          aria-pressed={topDepartmentsOnly}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all duration-200 active:scale-95 ${
                            topDepartmentsOnly
                              ? 'border-blue-900 bg-blue-900 text-white shadow-xs'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <ListFilter className={`h-3 w-3 transition-colors ${topDepartmentsOnly ? 'text-white' : 'text-blue-900'}`} />
                          Top 5
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('departemen')}
                          className="text-xs font-semibold text-blue-900 hover:underline"
                        >
                          Kelola {data.departments.length} Departemen
                        </button>
                      </div>
                    </div>
                    <motion.div
                      layout
                      transition={{ layout: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
                      className="mt-4 space-y-1.5"
                    >
                      <AnimatePresence mode="popLayout" initial>
                        {(() => {
                          const getDeptActiveCount = (deptId: string) =>
                            memberStatsByDeptId.get(deptId)?.active ?? 0;

                          const visibleDepts = data.departments
                            .filter((d) => deptCategoryFilter === 'all' || d.category === deptCategoryFilter)
                            .sort((a, b) => {
                              const diff = getDeptActiveCount(b.id) - getDeptActiveCount(a.id);
                              if (diff !== 0) return diff;
                              const totalDiff =
                                (memberStatsByDeptId.get(b.id)?.total ?? 0) -
                                (memberStatsByDeptId.get(a.id)?.total ?? 0);
                              if (totalDiff !== 0) return totalDiff;
                              return a.name.localeCompare(b.name, 'id');
                            })
                            .slice(0, topDepartmentsOnly ? 5 : 7);

                          if (visibleDepts.length === 0) {
                            return (
                              <p className="py-6 text-center text-xs text-slate-500">
                                Tidak ada departemen pada kategori ini.
                              </p>
                            );
                          }

                          const maxDeptCount = Math.max(
                            1,
                            ...visibleDepts.map((dept) => getDeptActiveCount(dept.id))
                          );

                          return visibleDepts.map((d, idx) => {
                            const deptCount = getDeptActiveCount(d.id);
                            const pct =
                              deptCount > 0
                                ? Math.min(100, Math.max(8, Math.round((deptCount / maxDeptCount) * 100)))
                                : 0;
                            return (
                              <motion.div
                                key={d.id}
                                layout
                                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                                whileHover={{ scale: 1.015, x: 2 }}
                                transition={{
                                  layout: { type: 'spring', stiffness: 360, damping: 30 },
                                  opacity: { duration: 0.22, delay: idx * 0.025 },
                                  y: { duration: 0.22, delay: idx * 0.025 },
                                  scale: { duration: 0.18, ease: 'easeOut' },
                                  x: { duration: 0.18, ease: 'easeOut' },
                                }}
                                className="group -mx-2.5 cursor-default space-y-1.5 rounded-lg px-2.5 py-1.5 transition-colors duration-200 hover:bg-blue-50/70"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-medium text-slate-800 transition-colors duration-200 group-hover:font-semibold group-hover:text-blue-950">
                                    {d.name}
                                  </span>
                                  <span className="font-mono font-semibold text-slate-900 tabular-nums transition-colors duration-200 group-hover:text-blue-700">
                                    {deptCount.toLocaleString('id-ID')} anggota
                                  </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 transition-all duration-200 group-hover:h-2.5 group-hover:bg-blue-100/80">
                                  <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${pct}%` }}
                                    transition={{
                                      duration: 0.55,
                                      delay: idx * 0.04,
                                      ease: [0.22, 1, 0.36, 1],
                                    }}
                                    className="h-full rounded-full bg-blue-900 transition-all duration-200 group-hover:bg-blue-600 group-hover:shadow-[0_0_8px_rgba(37,99,235,0.35)]"
                                  />
                                </div>
                              </motion.div>
                            );
                          });
                        })()}
                      </AnimatePresence>
                    </motion.div>
                  </motion.div>

                  <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">Pesan Masuk Formulir Kontak</h2>
                        <p className="text-xs text-slate-500">
                          {data.contactMessages.filter((m) => m.status === 'Belum Dibaca').length} belum dibaca
                        </p>
                      </div>
                      <select
                        value={msgFilter}
                        onChange={(e) => setMsgFilter(e.target.value as 'Semua' | 'Belum Dibaca' | 'Ditindaklanjuti')}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        <option value="Semua">Semua ({data.contactMessages.length})</option>
                        <option value="Belum Dibaca">Belum Dibaca</option>
                        <option value="Ditindaklanjuti">Ditindaklanjuti</option>
                      </select>
                    </div>
                    {msgError && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                        {msgError}
                      </div>
                    )}
                    <div className="mt-4 divide-y divide-slate-100">
                      {(() => {
                        const filteredMsgs = data.contactMessages.filter(
                          (m) => msgFilter === 'Semua' || m.status === msgFilter
                        );
                        if (filteredMsgs.length === 0) {
                          return (
                            <p className="py-6 text-center text-xs text-slate-500">
                              Tidak ada pesan kontak untuk filter ini.
                            </p>
                          );
                        }
                        return filteredMsgs.map((msg) => {
                          const isBusy = msgBusyId === msg.id;
                          return (
                            <div key={msg.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                              <div className="flex justify-between gap-2 text-xs text-slate-500">
                                <span className="font-semibold text-slate-900">{msg.name} · {msg.department}</span>
                                <span className="font-mono tabular-nums shrink-0">{msg.createdAt}</span>
                              </div>
                              <p className="text-xs font-semibold text-blue-900">{msg.subject}</p>
                              <p className="text-xs text-slate-600">{msg.message}</p>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <span
                                  className={`text-[11px] font-semibold ${
                                    msg.status === 'Ditindaklanjuti' ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  Status: {msg.status}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setMsgBusyId(msg.id);
                                      setMsgError('');
                                      try {
                                        const nextStatus =
                                          msg.status === 'Ditindaklanjuti' ? 'Belum Dibaca' : 'Ditindaklanjuti';
                                        await api.adminUpdateContactMessage(msg.id, nextStatus);
                                        await loadData(true);
                                      } catch (err) {
                                        setMsgError(err instanceof Error ? err.message : 'Gagal memperbarui pesan.');
                                      } finally {
                                        setMsgBusyId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {msg.status === 'Ditindaklanjuti' ? 'Tandai Belum Dibaca' : 'Ditindaklanjuti'}
                                  </button>
                                  {confirmDeleteMsgId === msg.id ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={async () => {
                                          setMsgBusyId(msg.id);
                                          setMsgError('');
                                          try {
                                            await api.adminDeleteContactMessage(msg.id);
                                            setConfirmDeleteMsgId(null);
                                            await loadData(true);
                                          } catch (err) {
                                            setMsgError(err instanceof Error ? err.message : 'Gagal menghapus pesan.');
                                          } finally {
                                            setMsgBusyId(null);
                                          }
                                        }}
                                        className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                      >
                                        Yakin
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteMsgId(null)}
                                        className="rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                                      >
                                        Batal
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMsgId(msg.id)}
                                      title="Hapus Pesan"
                                      className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'laporan' && (
              <div className="space-y-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">Laporan dan Statistik Organisasi</h1>
                    <p className="text-sm text-slate-500">
                      Rekapitulasi lengkap keanggotaan per 24 departemen, rasio penyelesaian kasus, dan ekspor CSV.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 self-start"
                  >
                    <Download className="h-4 w-4" />
                    Unduh Laporan CSV Departemen
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Rasio Departemen Aktif</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      {activeDepts} / {data.departments.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Partisipasi E-Voting Terakhir</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      {data.polls[0]?.options.reduce((s, o) => s + o.votes, 0) || 0} Suara
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs text-slate-500">Total Kegiatan Terpublikasi</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      {data.events.length} Agenda
                    </p>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Kategori Unit</th>
                        <th className="px-4 py-3 text-right">Jumlah Departemen</th>
                        <th className="px-4 py-3 text-right">Total Anggota</th>
                        <th className="px-4 py-3 text-right">Porsi (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {Array.from(
                        new Set([
                          'Operasional & Produksi',
                          'Kualitas & Riset',
                          'Teknik & Logistik',
                          'Korporat & Pendukung',
                          ...data.departments.map((d) => d.category).filter(Boolean),
                        ])
                      ).map((cat) => {
                        const grp = data.departments.filter((d) => d.category === cat && d.active);
                        const sum = grp.reduce((s, d) => s + (memberStatsByDeptId.get(d.id)?.active ?? 0), 0);
                        const pct = totalMembers > 0 ? ((sum / totalMembers) * 100).toFixed(1) : '0.0';
                        return (
                          <tr key={cat}>
                            <td className="px-4 py-3 font-semibold text-slate-900">{cat}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">{grp.length}</td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{sum}</td>
                            <td className="px-4 py-3 text-right font-mono text-blue-900 tabular-nums">{pct}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'departemen' && <AdminDepartments data={data} onRefresh={loadData} />}
            {(activeTab === 'anggota' || activeTab === 'pengurus' || activeTab === 'pengguna') && (
              <AdminMembersOrg mode={activeTab} currentUser={currentUser} data={data} onRefresh={loadData} />
            )}
            {(activeTab === 'aspirasi' || activeTab === 'pengaduan') && (
              <AdminAdvocacy mode={activeTab} data={data} onRefresh={loadData} />
            )}
            {(activeTab === 'voting' ||
              activeTab === 'kegiatan' ||
              activeTab === 'dokumen' ||
              activeTab === 'berita' ||
              activeTab === 'media' ||
              activeTab === 'pengumuman') && (
              <AdminContent
                mode={activeTab}
                data={data}
                onRefresh={loadData}
                onSwitchMode={(nextMode) => setActiveTab(nextMode)}
              />
            )}
            {(activeTab === 'keuangan' ||
              activeTab === 'pengaturan' ||
              (activeTab === 'log' && canViewActivityLogs)) && (
              <AdminFinanceSystem mode={activeTab} currentUser={currentUser} data={data} onRefresh={loadData} />
            )}
          </div>
        </main>
      </div>

      {/* Modal Top 5 Departemen pada Periode Terpilih */}
      <AnimatePresence>
        {selectedGrowthPoint && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setSelectedGrowthPoint(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="top-dept-modal-title"
              className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                    Rincian Rekrutmen Departemen
                  </p>
                  <h3 id="top-dept-modal-title" className="mt-0.5 text-base font-bold text-slate-900">
                    Top 5 Departemen — {selectedGrowthPoint.bulan}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Total penambahan{' '}
                    <span className="font-mono font-semibold text-teal-700">
                      +{(selectedGrowthPoint.anggotaBaru ?? 0).toLocaleString('id-ID')} anggota baru
                    </span>{' '}
                    (akumulasi {(selectedGrowthPoint.totalAnggota ?? 0).toLocaleString('id-ID')} anggota aktif)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGrowthPoint(null)}
                  aria-label="Tutup modal"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-6">
                {(() => {
                  const topDepts = computeTopDepartmentsForPeriod(
                    selectedGrowthPoint,
                    data.departments,
                    activeMemberUsers
                  );
                  if (topDepts.length === 0) {
                    return (
                      <p className="py-6 text-center text-xs text-slate-500">
                        Belum ada data departemen aktif atau penambahan anggota pada periode ini.
                      </p>
                    );
                  }
                  const maxNew = topDepts[0]?.newMembers || 1;
                  return (
                    <div className="space-y-3.5">
                      {topDepts.map((item, idx) => {
                        const barWidth = Math.max(8, Math.round((item.newMembers / maxNew) * 100));
                        return (
                          <div key={item.department.id} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-900 font-mono text-[11px] font-bold text-white">
                                  #{idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900">
                                    {item.department.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {item.department.code} · {item.department.category}
                                  </p>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-mono text-xs font-bold text-teal-700 tabular-nums">
                                  +{item.newMembers.toLocaleString('id-ID')} anggota
                                </p>
                                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  {item.sharePct.toLocaleString('id-ID', {
                                    minimumFractionDigits: 1,
                                    maximumFractionDigits: 1,
                                  })}
                                  % porsi
                                </p>
                              </div>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${barWidth}%` }}
                                transition={{
                                  duration: 0.45,
                                  delay: idx * 0.05,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                                className="h-full rounded-full bg-teal-600"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5 rounded-b-xl">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGrowthPoint(null);
                    setActiveTab('departemen');
                  }}
                  className="text-xs font-semibold text-blue-900 hover:underline"
                >
                  Lihat Semua Departemen
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedGrowthPoint(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
