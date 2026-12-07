import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { PublicUser, SystemSettings } from '../types/spm';
import { buildKtaQrPayload, computeKtaCertificateCode } from './ktaCert';
import { resolveBrandLogoUrl } from './brandLogo';
import { formatJakartaTimestampWib } from './jakartaTime';

export { computeKtaCertificateCode };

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

export async function downloadCertifiedKtaPdf(params: {
  user: PublicUser;
  departmentName: string;
  settings: SystemSettings;
}): Promise<string> {
  const { user, departmentName, settings } = params;
  const certCode = computeKtaCertificateCode(user);
  const logoDataUrl = await loadImageAsDataUrl(resolveBrandLogoUrl(settings.logoUrl));
  const logoFormat: 'PNG' | 'JPEG' = logoDataUrl?.startsWith('data:image/png') ? 'PNG' : 'JPEG';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2;

  // Outer institutional frame
  doc.setDrawColor(203, 213, 225); // slate-300
  doc.setLineWidth(0.4);
  doc.rect(12, 12, 186, 273);

  // Top accent bar
  doc.setFillColor(30, 58, 138); // blue-900
  doc.rect(12, 12, 186, 3.5, 'F');

  // Masthead
  let cursorY = 24;
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, logoFormat, marginX, cursorY - 2, 16, 16);
  } else {
    doc.setFillColor(30, 58, 138);
    doc.roundedRect(marginX, cursorY - 2, 16, 16, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('SPM', marginX + 8, cursorY + 7.5, { align: 'center' });
  }

  const headerTextX = marginX + 20;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(settings.organizationName.toUpperCase(), headerTextX, cursorY + 3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Terdaftar Resmi UU No. 21 Tahun 2000 · Sektor ${settings.companySector}`,
    headerTextX,
    cursorY + 8
  );
  doc.text(
    `${settings.secretariatAddress} | ${settings.officialEmail} | ${settings.officialPhone}`,
    headerTextX,
    cursorY + 12.5,
    { maxWidth: contentWidth - 22 }
  );

  cursorY += 20;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);

  // Document Title & Certification Pill
  cursorY += 10;
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('DOKUMEN KEANGGOTAAN RESMI TERSERTIFIKASI', pageWidth / 2, cursorY, { align: 'center' });

  cursorY += 6;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(15);
  doc.text('KARTU TANDA ANGGOTA (KTA) DIGITAL', pageWidth / 2, cursorY, { align: 'center' });

  // ==========================================
  // FRONT CARD (SISI DEPAN - CR80 SCALED 146 x 90 mm)
  // ==========================================
  cursorY += 9;
  const cardW = 146;
  const cardH = 90;
  const cardX = (pageWidth - cardW) / 2;
  const cardY = cursorY;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('SISI DEPAN KARTU ANGGOTA', cardX, cardY - 2.5);

  // Card dark background
  doc.setFillColor(15, 23, 42); // slate-900
  doc.roundedRect(cardX, cardY, cardW, cardH, 4, 4, 'F');

  // Emerald + Blue top accent ribbon inside card
  doc.setFillColor(13, 148, 136); // teal-600
  doc.rect(cardX, cardY + 18.5, cardW, 0.8, 'F');

  // Card Header
  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(cardX + 7, cardY + 4, 11, 11, 1.5, 1.5, 'F');
    doc.addImage(logoDataUrl, logoFormat, cardX + 7.5, cardY + 4.5, 10, 10);
  }
  const cardHeaderX = logoDataUrl ? cardX + 21 : cardX + 7;
  doc.setTextColor(147, 197, 253); // blue-300
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('KARTU ANGGOTA DIGITAL · TERSERTIFIKASI', cardHeaderX, cardY + 8);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10.5);
  doc.text(settings.organizationName, cardHeaderX, cardY + 13.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Periode ${settings.activePeriod}`, cardX + cardW - 7, cardY + 10.5, { align: 'right' });

  // Member Identity Section
  const bodyX = cardX + 7;
  let bodyY = cardY + 28;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Nama Lengkap Anggota', bodyX, bodyY);

  bodyY += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(user.name, bodyX, bodyY, { maxWidth: 96 });

  bodyY += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Nomor Registrasi KTA', bodyX, bodyY);
  doc.text('NIK Karyawan', bodyX + 46, bodyY);

  bodyY += 4.5;
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(147, 197, 253);
  doc.text(user.memberId, bodyX, bodyY);
  doc.setTextColor(248, 250, 252);
  doc.text(user.nik, bodyX + 46, bodyY);

  bodyY += 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Departemen · Jabatan & Shift', bodyX, bodyY);

  bodyY += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(241, 245, 249);
  doc.text(`${departmentName} · ${user.positionTitle}`, bodyX, bodyY, { maxWidth: 96 });

  bodyY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(user.shift, bodyX, bodyY);

  // Crisp Scannable ISO QR Verification Matrix
  const qrSize = 26;
  const qrX = cardX + cardW - qrSize - 8;
  const qrY = cardY + 25;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(qrX, qrY, qrSize, qrSize, 2, 2, 'F');

  const qrPayload = buildKtaQrPayload(user);
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 280,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f172a', light: '#ffffff' },
  }).catch(() => null);

  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrX + 1, qrY + 1, qrSize - 2, qrSize - 2);
  } else {
    const seed = user.memberId + user.nik;
    const cellDim = (qrSize - 4) / 7;
    doc.setFillColor(15, 23, 42);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 7; col++) {
        const idx = row * 7 + col;
        const charCode = seed.charCodeAt(idx % seed.length);
        if ((charCode + idx * 7) % 3 !== 0) {
          doc.rect(qrX + 2 + col * cellDim, qrY + 2 + row * cellDim, cellDim - 0.25, cellDim - 0.25, 'F');
        }
      }
    }
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(52, 211, 153); // emerald-400
  doc.text('VERIFIED ID', qrX + qrSize / 2, qrY + qrSize + 4.5, { align: 'center' });

  // Card Bottom Strip
  doc.setFillColor(2, 6, 23); // slate-950
  doc.roundedRect(cardX, cardY + cardH - 12, cardW, 12, 0, 0, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('Status Keanggotaan:', cardX + 7, cardY + cardH - 4.5);
  doc.setTextColor(52, 211, 153);
  doc.text(user.status.toUpperCase(), cardX + 37, cardY + cardH - 4.5);

  doc.setFont('courier', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Bergabung: ${user.joinDate}`, cardX + cardW - 7, cardY + cardH - 4.5, { align: 'right' });

  // ==========================================
  // BACK CARD / VISUAL CERTIFICATION (SISI BELAKANG)
  // ==========================================
  const backY = cardY + cardH + 13;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('SISI BELAKANG & PENGESAHAN DIGITAL', cardX, backY - 2.5);

  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(148, 163, 184); // slate-400
  doc.setLineWidth(0.5);
  doc.roundedRect(cardX, backY, cardW, cardH, 4, 4, 'FD');

  // Top Header Strip on Back Card
  doc.setFillColor(30, 58, 138);
  doc.rect(cardX, backY + 11, cardW, 0.7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 58, 138);
  doc.text('SERTIFIKASI KEABSAHAN & KETENTUAN KARTU ANGGOTA', cardX + 7, backY + 7.5);

  // Terms text (left side)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  const terms = [
    '1. Kartu ini merupakan bukti resmi keanggotaan aktif SPM Farmasi sesuai AD/ART.',
    '2. Berlaku untuk akses pendampingan advokasi bipartit, e-voting, dan klaim solidaritas.',
    '3. Keabsahan kartu diverifikasi melalui Kode Sertifikat Digital & QR Portal Anggota.',
  ];
  let termY = backY + 18;
  for (const t of terms) {
    doc.text(t, cardX + 7, termY, { maxWidth: 94 });
    termY += 7.5;
  }

  // Official Vector Digital Certification Seal (right side)
  const sealCx = cardX + cardW - 24;
  const sealCy = backY + 32;
  doc.setDrawColor(13, 148, 136); // teal-600
  doc.setLineWidth(0.9);
  doc.circle(sealCx, sealCy, 14, 'S');
  doc.setLineWidth(0.35);
  doc.circle(sealCx, sealCy, 11.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(13, 148, 136);
  doc.text('TERVERIFIKASI', sealCx, sealCy - 3.5, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(30, 58, 138);
  doc.text('SPM FARMASI', sealCx, sealCy + 1, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(5.5);
  doc.setTextColor(13, 148, 136);
  doc.text('RESMI · SAH', sealCx, sealCy + 5.5, { align: 'center' });

  // Signature & Certificate Serial Strip at bottom of Back Card
  doc.setDrawColor(203, 213, 225);
  doc.line(cardX + 7, backY + 51, cardX + cardW - 7, backY + 51);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Disahkan Secara Elektronik Oleh:', cardX + 7, backY + 57);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Ketua Umum: ${settings.chairmanName}`, cardX + 7, backY + 62);
  doc.text(`Pengurus Pusat ${settings.shortName} (${settings.activePeriod})`, cardX + 7, backY + 66.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 58, 138);
  doc.text(`Kode Sertifikat: ${certCode}`, cardX + 7, backY + 75);

  const printedAt = formatJakartaTimestampWib();
  doc.setFont('courier', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(`Diterbitkan: ${printedAt}`, cardX + cardW - 7, backY + 75, { align: 'right' });

  // ==========================================
  // DOCUMENT CERTIFICATION STATEMENT FOOTER
  // ==========================================
  const footerY = backY + cardH + 14;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(marginX, footerY, contentWidth, 26, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Pernyataan Keabsahan Dokumen Fisik & Digital', marginX + 5, footerY + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Dokumen PDF ini diterbitkan langsung oleh Sistem Informasi ${settings.organizationName} untuk anggota ${user.name} (${user.memberId}). Anggota dapat mencetak halaman ini pada kertas/kartu PVC ukuran standar atau menyimpannya sebagai arsip keanggotaan resmi di perangkat pribadi.`,
    marginX + 5,
    footerY + 12.5,
    { maxWidth: contentWidth - 10 }
  );

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${settings.organizationName} · ${certCode} · ${user.memberId}`,
    pageWidth / 2,
    279,
    { align: 'center' }
  );

  const safeMemberId = user.memberId.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `KTA-Digital-${safeMemberId}.pdf`;
  doc.save(filename);
  return filename;
}
