import { jsPDF } from 'jspdf';
import { Aspiration, SystemSettings } from '../types/spm';
import { resolveBrandLogoUrl } from './brandLogo';
import { todayJakartaIso } from './jakartaTime';

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\u0000-\u0020]+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function extractAspirationYearMonth(asp: Aspiration): string {
  const dateSource = (asp.respondedAt || asp.createdAt || '').trim();
  const match = /^(\d{4}-\d{2})/.exec(dateSource);
  return match ? match[1] : '';
}

export function formatYearMonthLabel(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return ym;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = MONTH_NAMES_ID[monthIdx] || match[2];
  return `${monthName} ${year}`;
}

export function formatDateId(isoDate?: string): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const monthIdx = Number(match[2]) - 1;
  return `${Number(match[3])} ${MONTH_NAMES_ID[monthIdx] || match[2]} ${match[1]}`;
}

export function getAccommodatedAspirationMonths(aspirations: Aspiration[]): string[] {
  const set = new Set<string>();
  for (const asp of aspirations) {
    if (asp.status !== 'Diakomodasi') continue;
    const ym = extractAspirationYearMonth(asp);
    if (ym) set.add(ym);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function filterAccommodatedAspirations(
  aspirations: Aspiration[],
  monthFilter: string = 'Semua'
): Aspiration[] {
  const list = aspirations.filter((asp) => {
    if (asp.status !== 'Diakomodasi') return false;
    if (monthFilter !== 'Semua') {
      return extractAspirationYearMonth(asp) === monthFilter;
    }
    return true;
  });

  return [...list].sort((a, b) => {
    const aDate = a.respondedAt || a.createdAt || '';
    const bDate = b.respondedAt || b.createdAt || '';
    return bDate.localeCompare(aDate) || b.id.localeCompare(a.id);
  });
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function downloadAccommodatedAspirationsCsv(params: {
  aspirations: Aspiration[];
  allAspirationsCount: number;
  settings: SystemSettings;
  monthFilter?: string;
}): number {
  const { aspirations, allAspirationsCount, settings, monthFilter = 'Semua' } = params;
  const items = filterAccommodatedAspirations(aspirations, monthFilter);
  if (items.length === 0) return 0;

  const today = todayJakartaIso();
  const periodLabel = monthFilter === 'Semua' ? 'Semua Periode' : formatYearMonthLabel(monthFilter);
  const ratePct =
    allAspirationsCount > 0 ? ((items.length / allAspirationsCount) * 100).toFixed(1) : '0.0';

  const metaLines = [
    ['Lampiran Laporan Bulanan Pengurus', settings.organizationName],
    ['Judul Dokumen', 'Ringkasan Aspirasi Anggota yang Telah Diakomodasi'],
    ['Periode Lampiran', periodLabel],
    ['Periode Kepengurusan', settings.activePeriod],
    ['Total Aspirasi Diakomodasi', `${items.length} dari ${allAspirationsCount} total aspirasi (${ratePct}%)`],
    ['Tanggal Cetak', formatDateId(today)],
    [],
  ];

  const headers = [
    'No',
    'ID Aspirasi',
    'Periode Bulan',
    'Tanggal Pengajuan',
    'Departemen',
    'Kategori',
    'Prioritas',
    'Pelapor',
    'Judul Aspirasi',
    'Uraian Aspirasi',
    'Status',
    'PIC Pengurus',
    'Forum / Jadwal Pembahasan',
    'Tanggapan Resmi / Hasil Akomodasi',
    'Ditanggapi Oleh',
    'Tanggal Tindak Lanjut',
  ];

  const rows = items.map((asp, idx) => [
    idx + 1,
    asp.id.toUpperCase(),
    formatYearMonthLabel(extractAspirationYearMonth(asp)) || '-',
    asp.createdAt,
    asp.departmentName,
    asp.category || 'Umum',
    asp.priority || 'Normal',
    asp.isAnonymous ? 'Anggota (Anonim)' : asp.authorName,
    asp.title,
    asp.content,
    asp.status,
    asp.assignedOfficer || 'Pengurus SPM',
    asp.targetSchedule || '-',
    asp.officialResponse || '-',
    asp.respondedBy || '-',
    asp.respondedAt || '-',
  ]);

  const csvContent = [...metaLines, headers, ...rows]
    .map((row) => row.map((cell) => csvSafeCell(cell)).join(','))
    .join('\r\n');

  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const suffix = monthFilter === 'Semua' ? today : monthFilter;
  link.href = url;
  link.download = `ringkasan-aspirasi-diakomodasi-${suffix}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return items.length;
}

export async function downloadAccommodatedAspirationsPdf(params: {
  aspirations: Aspiration[];
  allAspirationsCount: number;
  settings: SystemSettings;
  monthFilter?: string;
}): Promise<number> {
  const { aspirations, allAspirationsCount, settings, monthFilter = 'Semua' } = params;
  const items = filterAccommodatedAspirations(aspirations, monthFilter);
  if (items.length === 0) return 0;

  const today = todayJakartaIso();
  const periodLabel = monthFilter === 'Semua' ? 'Semua Periode' : formatYearMonthLabel(monthFilter);
  const logoDataUrl = await loadImageAsDataUrl(resolveBrandLogoUrl(settings.logoUrl));
  const logoFormat: 'PNG' | 'JPEG' = logoDataUrl?.startsWith('data:image/png') ? 'PNG' : 'JPEG';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  const drawPageHeaderCompact = () => {
    doc.setFillColor(30, 58, 138);
    doc.rect(marginX, 12, contentWidth, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    doc.text(settings.organizationName.toUpperCase(), marginX, 18.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Lampiran Aspirasi Diakomodasi · ${periodLabel}`, pageWidth - marginX, 18.5, {
      align: 'right',
    });
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, 21, pageWidth - marginX, 21);
  };

  let y = 16;

  // Top institutional bar
  doc.setFillColor(30, 58, 138);
  doc.rect(marginX, y, contentWidth, 2.5, 'F');
  y += 6;

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, logoFormat, marginX, y, 14, 14);
  } else {
    doc.setFillColor(30, 58, 138);
    doc.roundedRect(marginX, y, 14, 14, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('SPM', marginX + 7, y + 8.5, { align: 'center' });
  }

  const headerTextX = marginX + 18;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(settings.organizationName.toUpperCase(), headerTextX, y + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Sektor ${settings.companySector} · Periode Kepengurusan ${settings.activePeriod}`,
    headerTextX,
    y + 8.5
  );
  doc.text(
    `${settings.secretariatAddress} | ${settings.officialEmail}`,
    headerTextX,
    y + 12.5,
    { maxWidth: contentWidth - 18 }
  );

  y += 18;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, pageWidth - marginX, y);

  // Document Title
  y += 7;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('LAMPIRAN LAPORAN BULANAN PENGURUS', marginX, y);

  y += 5.5;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13.5);
  doc.text('RINGKASAN ASPIRASI ANGGOTA YANG TELAH DIAKOMODASI', marginX, y);

  // Summary KPI Box
  y += 5;
  const deptCounts = new Map<string, number>();
  const catCounts = new Map<string, number>();
  for (const item of items) {
    const dept = item.departmentName || 'Umum';
    deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
    const cat = item.category || 'Umum';
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
  }
  const ratePct =
    allAspirationsCount > 0 ? ((items.length / allAspirationsCount) * 100).toFixed(1) : '0.0';

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentWidth, 21, 1.5, 1.5, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Periode Lampiran', marginX + 4, y + 5.5);
  doc.text('Total Diakomodasi', marginX + 55, y + 5.5);
  doc.text('Departemen Terwakili', marginX + 105, y + 5.5);
  doc.text('Tanggal Cetak', marginX + 148, y + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(periodLabel, marginX + 4, y + 11);
  doc.setTextColor(4, 120, 87);
  doc.text(`${items.length} Aspirasi`, marginX + 55, y + 11);
  doc.setTextColor(15, 23, 42);
  doc.text(`${deptCounts.size} Unit Kerja`, marginX + 105, y + 11);
  doc.text(formatDateId(today), marginX + 148, y + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const topCatText = Array.from(catCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} (${v})`)
    .join(', ');
  doc.text(
    `Rasio Akomodasi: ${ratePct}% dari ${allAspirationsCount} aspirasi masuk · Kategori: ${topCatText || '-'}`,
    marginX + 4,
    y + 17.5,
    { maxWidth: contentWidth - 8 }
  );

  y += 27;

  // Section header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Daftar Rincian Aspirasi Diakomodasi (${items.length} Item)`, marginX, y);
  y += 4;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawPageHeaderCompact();
      y = 27;
    }
  };

  for (let i = 0; i < items.length; i++) {
    const asp = items[i];
    const titleLines = doc.splitTextToSize(`${i + 1}. ${asp.title}`, contentWidth - 8) as string[];
    const contentLines = doc.splitTextToSize(asp.content, contentWidth - 8) as string[];
    const responseText = asp.officialResponse?.trim() || 'Telah diakomodasi dan ditindaklanjuti oleh Pengurus SPM.';
    const responseLines = doc.splitTextToSize(
      `Tanggapan Resmi: ${responseText}`,
      contentWidth - 12
    ) as string[];

    const metaLine = [
      `ID: ${asp.id.toUpperCase()}`,
      `Dept: ${asp.departmentName}`,
      `Kategori: ${asp.category || 'Umum'}`,
      `Tgl: ${formatDateId(asp.createdAt)}`,
      `Pelapor: ${asp.isAnonymous ? 'Anonim' : asp.authorName}`,
    ].join('  ·  ');
    const metaLines = doc.splitTextToSize(metaLine, contentWidth - 8) as string[];

    const followUpLine = [
      `PIC: ${asp.assignedOfficer || 'Pengurus SPM'}`,
      asp.targetSchedule ? `Forum/Jadwal: ${asp.targetSchedule}` : '',
      asp.respondedBy ? `Oleh: ${asp.respondedBy}` : '',
      asp.respondedAt ? `Selesai: ${formatDateId(asp.respondedAt)}` : '',
    ]
      .filter(Boolean)
      .join('  ·  ');
    const followUpLines = doc.splitTextToSize(followUpLine, contentWidth - 12) as string[];

    const cardHeight =
      6 +
      metaLines.length * 3.8 +
      titleLines.length * 4.5 +
      1.5 +
      contentLines.length * 3.9 +
      3 +
      responseLines.length * 3.9 +
      followUpLines.length * 3.8 +
      7;

    ensureSpace(Math.min(cardHeight, 95));

    const boxTop = y;
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(marginX, boxTop, contentWidth, cardHeight, 1.5, 1.5, 'FD');

    // Emerald left accent stripe
    doc.setFillColor(4, 120, 87);
    doc.rect(marginX, boxTop, 1.5, cardHeight, 'F');

    let cy = boxTop + 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(metaLines, marginX + 4.5, cy);
    cy += metaLines.length * 3.8 + 1;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(titleLines, marginX + 4.5, cy);
    cy += titleLines.length * 4.5 + 1;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);
    doc.text(contentLines, marginX + 4.5, cy);
    cy += contentLines.length * 3.9 + 2;

    // Tanggapan Resmi box
    const respBoxH = responseLines.length * 3.9 + followUpLines.length * 3.8 + 4;
    doc.setFillColor(236, 253, 245); // emerald-50
    doc.setDrawColor(167, 243, 208); // emerald-200
    doc.roundedRect(marginX + 4, cy, contentWidth - 8, respBoxH, 1, 1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(6, 95, 70);
    doc.text(responseLines, marginX + 6.5, cy + 4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(4, 120, 87);
    doc.text(followUpLines, marginX + 6.5, cy + 4 + responseLines.length * 3.9 + 0.5);

    y = boxTop + cardHeight + 4;
  }

  // Signature block at end of report
  ensureSpace(32);
  y += 4;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('Disiapkan sebagai Lampiran Laporan Bulanan Pengurus', marginX, y);
  doc.text(`Jakarta, ${formatDateId(today)}`, pageWidth - marginX, y, { align: 'right' });

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Mengetahui, Ketua Umum ${settings.shortName}`, pageWidth - marginX, y, {
    align: 'right',
  });

  y += 14;
  doc.text(settings.chairmanName || 'Pengurus SPM', pageWidth - marginX, y, { align: 'right' });

  // Page numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Dokumen Resmi ${settings.shortName} · Lampiran Aspirasi Diakomodasi`,
      marginX,
      pageHeight - 9
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 9, {
      align: 'right',
    });
  }

  const suffix = monthFilter === 'Semua' ? today : monthFilter;
  doc.save(`ringkasan-aspirasi-diakomodasi-${suffix}.pdf`);
  return items.length;
}
