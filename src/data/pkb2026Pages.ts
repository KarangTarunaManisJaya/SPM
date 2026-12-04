import type { PkbClause, PkbDocumentPage } from '../types/spm.js';

export const PKB_2026_PDF_URL = '/api/portal/pkb-periods/pkb-2026-2028/download';
export const PKB_2026_PDF_NAME = 'PKB-2026-2028-PT-Nulab-Pharmaceutical-Indonesia.pdf';
export const PKB_2026_REGISTRATION_NUMBER = 'KEP. 4/HI.00.01/00.0000.260701024/P-1/VII/2026';
export const PKB_2026_EFFECTIVE_DATE = '2026-07-18';
export const PKB_2026_TITLE = 'Perjanjian Kerja Bersama Tahun 2026–2028';
export const PKB_2026_SUMMARY =
  'Naskah resmi Perjanjian Kerja Bersama (PKB) Tahun 2026–2028 antara PT. Nulab Pharmaceutical Indonesia dengan Serikat Pekerja Mandiri PT. Nulab Pharmaceutical Indonesia (14 Bab, 62 Pasal), ditandatangani pada 27 Mei 2026 dan terdaftar di Kementerian Ketenagakerjaan RI Nomor KEP. 4/HI.00.01/00.0000.260701024/P-1/VII/2026, berlaku 18 Juli 2026 sampai dengan 17 Juli 2028.';

export const PKB_2026_HIGHLIGHTS: string[] = [
  'Pengakuan resmi Serikat Pekerja Mandiri (SPM) PT. Nulab Pharmaceutical Indonesia dan forum LKS Bipartit, termasuk izin kegiatan serikat 2x/bulan maksimal 5 pekerja (Pasal 8–10).',
  'Waktu kerja standar 8 jam/hari dan 40 jam/minggu (Senin–Jumat, 08.00–17.00 WIB, istirahat 1 jam) serta pengupahan Semi Gross dimana PPh ditanggung Perusahaan (Pasal 16 & Pasal 20).',
  'Jaminan sosial & kesejahteraan: BPJS Kesehatan, BPJS Ketenagakerjaan, THR minimal 1 bulan upah paling lambat H-7 Idul Fitri, tunjangan transport shift 2 & 3 (Operator, Leader, Supervisor), serta upah selama sakit berjenjang hingga 100%/75%/50%/25% (Pasal 27–33).',
  'Hak cuti tahunan 12 hari kerja (masa guna 15 bulan), cuti haid hari ke-1 & ke-2, istirahat melahirkan 1,5 bulan sebelum dan 1,5 bulan sesudah dengan upah penuh, serta cuti ibadah Haji maksimal 45 hari kerja (Pasal 39–43).',
];

export const PKB_2026_CLAUSES: PkbClause[] = [
  {
    id: 'cl-2628-1',
    code: 'BAB IV & V · Pasal 16–24',
    topic: 'Upah & Lembur',
    title: 'Hari Kerja, Kerja Lembur, Sistem Pengupahan Semi Gross & Peninjauan Upah',
    summary:
      'Hari kerja pada dasarnya Senin–Jumat (8 jam/hari, 40 jam/minggu, 08.00–17.00 WIB dengan istirahat 1 jam). Sistem pengupahan menggunakan Upah Semi Gross dimana pajak penghasilan ditanggung Perusahaan, dan peninjauan upah dilakukan setiap tahun.',
    points: [
      'Pekerja yang berhak atas upah kerja lembur adalah golongan Operator dan Leader (kecuali tim promosi marketing) dengan Surat Perintah Lembur dari kepala bagian.',
      'Lembur lebih dari 2,5 jam terus-menerus berhak atas uang makan lembur yang besarnya ditetapkan Perusahaan.',
      'Pembayaran upah Pekerja tetap dan PKWT dibayarkan tiap bulan pada minggu terakhir beserta bukti potong pajak.',
    ],
    changeType: 'Diperbarui',
    changeNote: 'Penetapan resmi naskah PKB 2026–2028 terdaftar Kemnaker No. 260701024 berlaku mulai 18 Juli 2026.',
  },
  {
    id: 'cl-2628-2',
    code: 'BAB VI & VII · Pasal 29–35',
    topic: 'Kesejahteraan & Shift',
    title: 'THR Keagamaan, Tunjangan Transport Shift 2 & 3, BPJS & Tunjangan Kematian',
    summary:
      'Perusahaan menyelenggarakan BPJS Kesehatan, BPJS Ketenagakerjaan, Tunjangan Hari Raya (THR) minimal 1 bulan upah selambat-lambatnya 7 hari sebelum Idul Fitri, serta tunjangan transport bagi Pekerja shift 2 dan shift 3 (golongan Operator, Leader, Supervisor).',
    points: [
      'Pekerja PKWTT maupun PKWT yang putus hubungan kerja sejak 30 hari sebelum hari raya tetap berhak atas THR sesuai ketentuan.',
      'Perusahaan menyediakan tempat serta waktu ibadah dan menanggung biaya kursus/training untuk pengembangan Pekerja.',
      'Tunjangan kematian/musibah diberikan kepada ahli waris apabila Pekerja meninggal dunia bukan karena kecelakaan kerja.',
    ],
    changeType: 'Diperbarui',
    changeNote: 'Penegasan cakupan tunjangan transport shift 2 & shift 3 dan perlindungan THR bagi pekerja PKWT/PKWTT.',
  },
  {
    id: 'cl-2628-3',
    code: 'BAB VIII & XII · Pasal 36–38 & 51–54',
    topic: 'K3 & CPOB',
    title: 'Pakaian Kerja, Peralatan Keselamatan Kerja & Kepatuhan CPOB / Protap',
    summary:
      'Perusahaan wajib menyediakan pakaian kerja pabrik setiap tahun, alat-alat kerja, dan peralatan keselamatan kerja. Pekerja wajib memakai perlengkapan keselamatan kerja dan mematuhi CPOB, Protap, serta regulasi keselamatan di area perusahaan.',
    points: [
      'Dilarang merokok di area perusahaan, membawa keluar barang milik perusahaan tanpa izin, atau melanggar CPOB/Protap (Pasal 53).',
      'Pekerja berhak atas lingkungan kerja dan pekerjaan yang sehat dan aman serta bebas dari diskriminasi (Pasal 7).',
      'Kewajiban pemeriksaan barang bawaan oleh security saat masuk/keluar area kerja dan melapor kehilangan/kerusakan inventaris maks. 24 jam.',
    ],
    changeType: 'Tetap',
  },
  {
    id: 'cl-2628-4',
    code: 'BAB IX & V · Pasal 25–27 & 39–43',
    topic: 'Cuti & Hak Normatif',
    title: 'Cuti Tahunan, Sakit, Cuti Haid, Melahirkan, Cuti Haji & Ijin Dibayar',
    summary:
      'Pekerja dengan masa kerja 12 bulan berturut-turut berhak atas cuti tahunan 12 hari kerja (masa guna 15 bulan). Pekerja perempuan berhak atas istirahat haid hari ke-1 & ke-2 dan cuti melahirkan 1,5 bulan sebelum + 1,5 bulan sesudah dengan upah penuh.',
    points: [
      'Ijin tidak masuk dengan upah: pernikahan sendiri (3 hari), pernikahan anak / kelahiran atau keguguran isteri / pembaptisan / khitanan / kematian keluarga inti (2 hari), kematian serumah (1 hari).',
      'Upah selama sakit berkepanjangan: 4 bulan I (100%), 4 bulan II (75%), 4 bulan III (50%), bulan selanjutnya sebelum PHK (25%).',
      'Cuti ibadah Haji bagi Pekerja beragama Islam maksimal 45 hari kerja dengan upah penuh (1 kali selama bekerja).',
    ],
    changeType: 'Tetap',
  },
  {
    id: 'cl-2628-5',
    code: 'BAB II, XIII & XIV · Pasal 8–10 & 56–62',
    topic: 'Bipartit & Advokasi',
    title: 'Serikat Pekerja, LKS Bipartit, Tata Tertib, PHK, Pesangon & Pengesahan',
    summary:
      'Serikat Pekerja berfungsi mewakili anggotanya secara perseorangan maupun kolektif, dengan LKS Bipartit sebagai sarana komunikasi dan penyampaian keluh kesah. Tata cara sanksi SP 1–3 berlaku masing-masing 90 hari kerja serta rincian Uang Pesangon, UPMK, UPH, dan Uang Pisah diatur tegas pada Pasal 56–60.',
    points: [
      'Kegiatan Serikat Pekerja dalam jam kerja diberikan maksimal 2 kali per bulan untuk maksimal 5 pekerja dengan pemberitahuan tertulis paling lambat 2 hari sebelumnya.',
      'LKS Bipartit atau atasan Pekerja wajib menanggapi saran, kritik, dan keluh kesah yang disampaikan Pekerja secara lisan, tertulis, maupun elektronik.',
      'PKB berlaku 2 tahun (18 Juli 2026 s.d. 17 Juli 2028) dan apabila terdapat ketentuan bertentangan dengan UU maka batal demi hukum (Diktum Kelima SK Dirjen PHI & Jamsos).',
    ],
    changeType: 'Baru',
    changeNote: 'Pencatatan resmi Kementerian Ketenagakerjaan RI Nomor KEP. 4/HI.00.01/00.0000.260701024/P-1/VII/2026 tanggal 19 Juli 2026.',
  },
];

export const PKB_2026_PAGES: PkbDocumentPage[] = [
  {
    pageNumber: 1,
    bookPageRange: 'Sampul Depan',
    title: 'Sampul Resmi Perjanjian Kerja Bersama Tahun 2026 – 2028',
    sectionLabel: 'Sampul PKB 2026–2028',
    content: `PERJANJIAN KERJA BERSAMA
TAHUN 2026 - 2028

PT. NULAB PHARMACEUTICAL INDONESIA

&

SERIKAT PEKERJA MANDIRI
PT. NULAB PHARMACEUTICAL INDONESIA`,
  },
  {
    pageNumber: 2,
    bookPageRange: 'Hal. i – ii',
    title: 'Mukadimah & Daftar Isi (Bab I s.d. Bab VII)',
    sectionLabel: 'Mukadimah & Daftar Isi',
    content: `MUKADIMAH (Halaman i)

Atas berkat rahmat Tuhan Yang Maha Kuasa, dengan disertai keinginan yang luhur berdasarkan Pancasila dan UUD 1945, serta atas dasar saling menghormati demi terciptanya ketenangan bekerja bagi Pekerja dan peningkatan produktivitas dan stabilitas Perusahaan, yang pada akhirnya akan menciptakan tingkat produksi dan produktivitas, kedua belah pihak bersepakat untuk membuat Perjanjian Kerja Bersama (PKB).

Bahwa Perjanjian Kerja Bersama ini mengatur syarat-syarat kerja antara Pekerja dengan Pengusaha dan Hubungan Ketenagakerjaan secara luas. Perjanjian Kerja Bersama ini dibuat atas dasar kesepahaman guna:
a. Mengatur jalannya Perusahaan adalah tanggung jawab Pengusaha dan Pekerja dengan memperhatikan norma-norma yang berlaku;
b. Fungsi dan kewajiban Serikat Pekerja adalah mewakili segenap anggota serta Pekerja lainnya yang bekerja pada Perusahaan dan sebaik mungkin berpartisipasi serta berusaha untuk meningkatkan produktivitas Perusahaan dan menjaga hubungan industrial yang harmonis; dan
c. Pengusaha dan Pekerja berkewajiban menjunjung tinggi isi Perjanjian Kerja Bersama ini dan melaksanakannya secara konsekuen.

Berdasarkan pokok-pokok pikiran tersebut di atas, Pengusaha dan Serikat Pekerja sepakat membuat Perjanjian Kerja Bersama sebagaimana tercantum pada pasal-pasal dalam Perjanjian Kerja Bersama ini beserta lampirannya yang menjadi bagian yang tidak terpisahkan dengan Perjanjian Kerja Bersama ini.

---

DAFTAR ISI (Halaman ii)

• MUKADIMAH ................................................................................................................... i
• DAFTAR ISI .................................................................................................................... ii

BAB I. KETENTUAN UMUM ............................................................................................... 1
• Pasal 1. Pihak-Pihak yang Membuat Perjanjian Kerja Bersama ................................. 1
• Pasal 2. Maksud Dan Tujuan Perjanjian Kerja Bersama ........................................... 1
• Pasal 3. Istilah Dan Pengertian ................................................................................... 2
• Pasal 4. Isi Perjanjian Kerja Bersama .......................................................................... 4
• Pasal 5. Ruang Lingkup Perjanjian Kerja Bersama ..................................................... 5
• Pasal 6. Pelaksanaan Perjanjian Kerja Bersama ........................................................ 5
• Pasal 7. Hak Pekerja, Pengusaha Dan Serikat Pekerja ............................................. 5

BAB II. SERIKAT PEKERJA, LEMBAGA KERJA SAMA BIPARTIT DAN PENYAMPAIAN PENDAPAT ... 6
• Pasal 8. Serikat Pekerja ................................................................................................ 6
• Pasal 9. Lembaga Kerja Sama Bipartit ....................................................................... 6
• Pasal 10. Penyampaian Pendapat ................................................................................ 7

BAB III. HUBUNGAN KERJA .............................................................................................. 7
• Pasal 11. Penerimaan Pekerja ....................................................................................... 7
• Pasal 12. Kompensasi .................................................................................................. 8
• Pasal 13. Berakhirnya Hubungan Kerja ...................................................................... 8
• Pasal 14. Data Pekerja ................................................................................................. 8
• Pasal 15. Usia Pensiun ................................................................................................. 9

BAB IV. WAKTU KERJA DAN HARI LIBUR ........................................................................ 9
• Pasal 16. Hari Dan Jam Kerja ...................................................................................... 9
• Pasal 17. Kerja Lembur ................................................................................................. 9
• Pasal 18. Kartu Identitas Pekerja ................................................................................. 10
• Pasal 19. Hari Libur ...................................................................................................... 10

BAB V. PENGUPAHAN ........................................................................................................ 10
• Pasal 20. Upah Dan Sistem Pengupahan ................................................................... 10
• Pasal 21. Pembayaran Upah ......................................................................................... 11
• Pasal 22. Peninjauan Upah ........................................................................................... 11
• Pasal 23. Upah Dalam Kondisi Tertentu Perusahaan .................................................. 12
• Pasal 24. Upah Kerja Lembur ...................................................................................... 12
• Pasal 25. Ijin Tidak Masuk Kerja Dengan Upah .......................................................... 12
• Pasal 26. Ijin Meninggalkan Pekerjaan Dengan Upah Penuh ..................................... 13
• Pasal 27. Upah Selama Sakit ....................................................................................... 13
• Pasal 28. Perjalanan Dinas Tugas Luar Kota .............................................................. 13

BAB VI. JAMINAN SOSIAL ................................................................................................. 14
• Pasal 29. Jaminan Pemeliharaan Kesehatan ............................................................... 14
• Pasal 30. Tunjangan Hari Raya Keagamaan ................................................................. 14
• Pasal 31. Tunjangan Transport .................................................................................... 14
• Pasal 32. Jaminan Sosial Tenaga Kerja ....................................................................... 14
• Pasal 33. Tunjangan Kematian / Musibah ................................................................... 15

BAB VII. KESEJAHTERAAN PEKERJA ............................................................................... 15
• Pasal 34. Fasilitas Untuk Menjalankan Ibadah ........................................................... 15
• Pasal 35. Pendidikan Pekerja ....................................................................................... 15`,
  },
  {
    pageNumber: 3,
    bookPageRange: 'Hal. iii & Hal. 1',
    title: 'Daftar Isi (Bab VIII–XIV) & Bab I Ketentuan Umum (Pasal 1–2)',
    sectionLabel: 'Daftar Isi Lanjutan & BAB I',
    content: `DAFTAR ISI (Lanjutan — Halaman iii)

BAB VIII. PAKAIAN KERJA, PERLENGKAPAN DAN KESELAMATAN KERJA ...................... 15
• Pasal 36. Pakaian Kerja ............................................................................................... 15
• Pasal 37. Perlengkapan Kerja ...................................................................................... 16
• Pasal 38. Peralatan Keselamatan Kerja ...................................................................... 16

BAB IX. CUTI DAN TIDAK MASUK KERJA ......................................................................... 16
• Pasal 39. Cuti Tahunan ................................................................................................ 16
• Pasal 40. Tidak Masuk Kerja Karena Sakit .................................................................. 17
• Pasal 41. Tidak Masuk Kerja Sakit Karena Haid .......................................................... 17
• Pasal 42. Istirahat Melahirkan Dan Keguguran ........................................................... 17
• Pasal 43. Cuti Ibadah .................................................................................................... 18

BAB X. MUTASI, PROMOSI DAN DEMOSI ......................................................................... 18
• Pasal 44. Mutasi ............................................................................................................ 18
• Pasal 45. Promosi ......................................................................................................... 18
• Pasal 46. Demosi ........................................................................................................... 18

BAB XI. KONFLIK KEPENTINGAN ....................................................................................... 19
• Pasal 47. Kepentingan Umum ....................................................................................... 19
• Pasal 48. Penyebab Timbulnya Konflik Kepentingan .................................................. 19
• Pasal 49. Transaksi Yang Dilarang .............................................................................. 20
• Pasal 50. Pernyataan Konflik Kepentingan .................................................................. 20

BAB XII. TATA TERTIB DAN SANKSI .................................................................................. 21
• Pasal 51. Tata Tertib Kerja .......................................................................................... 21
• Pasal 52. Aturan Kerja ................................................................................................. 21
• Pasal 53. Larangan ....................................................................................................... 22
• Pasal 54. Sanksi ............................................................................................................ 22
• Pasal 55. Tentang Penggantian Kerugian .................................................................... 23

BAB XIII. PEMUTUSAN HUBUNGAN KERJA, PESANGON DAN AKIBAT PEMUTUSAN HUBUNGAN KERJA ... 23
• Pasal 56. Pemutusan Hubungan Kerja ......................................................................... 23
• Pasal 57. Uang Pesangon, Uang Penghargaan Masa Kerja, Uang Penggantian Hak ... 26
• Pasal 58. Uang Pisah .................................................................................................... 28
• Pasal 59. Akibat Pemutusan Hubungan Kerja ............................................................ 28
• Pasal 60. Hutang-Hutang Pekerja ................................................................................ 32

BAB XIV. PENUTUP ........................................................................................................... 32
• Pasal 61. Addendum ..................................................................................................... 32
• Pasal 62. Masa Berlaku Perjanjian Kerja Bersama ...................................................... 33

---

BAB I — KETENTUAN UMUM (Halaman 1)

PASAL 1
PIHAK-PIHAK YANG MEMBUAT PERJANJIAN KERJA BERSAMA

Perjanjian Kerja Bersama ini dibuat bersama-sama antara:

Pengusaha PT. Nulab Pharmaceutical Indonesia, suatu perseroan terbatas yang didirikan berdasarkan perundang-undangan yang berlaku di Indonesia dengan Akta Pendirian Nomor: 4 tanggal 17 Oktober 2008 dibuat oleh Lieke Lianadevi, S.H., M.H., M.Kn Notaris di Jakarta, yang telah mendapatkan pengesahan dari Menteri Kehakiman RI sesuai Keputusan Menteri Kehakiman RI Nomor: AHU-01.01 Tahun 2009 tanggal 24 Juni 2009 sebagaimana telah dirubah untuk terakhir kalinya berdasarkan Akta Pernyataan Keputusan Sirkuler Para Pemegang Saham PT. Nulab Pharmaceutical Indonesia Nomor: 1 tanggal 7 Februari 2024 dibuat oleh Notaris Siti Endaryanti, S.H di Jakarta yang telah terdaftar di Direktorat Jenderal Administrasi Hukum Umum Kementerian Hukum Dan Hak Asasi Manusia Republik Indonesia Nomor: AHU-AH.01.09-0065153 tanggal 16 Februari 2024 berkantor di Komplek Greenville Maisonette Blok FB 5 Jakarta 11510, yang selanjutnya dalam perjanjian ini disebut "PENGUSAHA".

Dengan

Serikat Pekerja Mandiri (SPM) PT. Nulab Pharmaceutical Indonesia, terdaftar pada Dinas Tenaga Kerja Kota Tangerang, Banten dengan Nomor: 568.4/2848-HI/2019 tanggal 16 September 2019 yang mewakili anggotanya yang bekerja pada Perusahaan, yang selanjutnya disebut "SERIKAT PEKERJA".

PASAL 2
MAKSUD DAN TUJUAN PERJANJIAN KERJA BERSAMA

Maksud dan tujuan dibuatnya Perjanjian Kerja Bersama ini adalah untuk mengatur dan menjamin terpeliharanya tata tertib dan kepentingan bersama dalam hubungan kerja dan syarat-syarat kerja dimana hak dan kewajiban masing-masing pihak diatur dan ditetapkan dalam Perjanjian Kerja Bersama ini sesuai dengan peraturan perundang-undangan yang berlaku.`,
  },
  {
    pageNumber: 4,
    bookPageRange: 'Hal. 2 – 3',
    title: 'Bab I Pasal 3 — Istilah dan Pengertian (Poin 1 s.d. 20)',
    sectionLabel: 'BAB I · Pasal 3 (1–20)',
    content: `PASAL 3
ISTILAH DAN PENGERTIAN (Halaman 2–3)

Dalam Perjanjian Kerja Bersama ini yang dimaksud dengan:

1. Pengusaha adalah Direksi PT. Nulab Pharmaceutical Indonesia.
2. Perusahaan adalah PT. Nulab Pharmaceutical Indonesia, suatu perseroan terbatas yang didirikan berdasarkan perundang-undangan yang berlaku di Indonesia dengan Akta Pendirian Nomor: 4 Tanggal 17 Oktober 2008 dibuat oleh Lieke Lianadevi Tukgali, S.H., M.H., M.Kn Notaris di Jakarta, yang telah mendapatkan pengesahan dari Menteri Kehakiman RI sesuai Keputusan Menteri Kehakiman RI Nomor: AHU-28040.AH.01.01 Tahun 2009 tanggal 24 Juni 2009 sebagaimana telah dirubah untuk terakhir kalinya berdasarkan Akta Pernyataan Keputusan Sirkuler Para Pemegang Saham PT. Nulab Pharmaceutical Indonesia Nomor: 1 tanggal 7 Februari 2024 dibuat oleh Notaris Siti Endaryanti, S.H di Jakarta yang telah terdaftar di Direktorat Jenderal Administrasi Hukum Umum Kementerian Hukum Dan Hak Asasi Manusia Republik Indonesia Nomor: AHU-AH.01.09-0065153 tanggal 16 Februari 2024 berkantor di Komplek Greenville Maisonette Blok FB 5 Jakarta 11510.
3. Perjanjian Kerja Bersama ini adalah perjanjian yang merupakan hasil perundingan antara Serikat Pekerja dengan Pengusaha yang tercatat pada instansi yang bertanggungjawab di bidang ketenagakerjaan, yang memuat syarat-syarat kerja, hak, dan kewajiban kedua belah pihak.
4. Hubungan Kerja adalah hubungan antara Pengusaha dengan Pekerja berdasarkan Perjanjian Kerja Waktu Tidak Tertentu dan Perjanjian Kerja Waktu Tertentu, yang mengatur hak dan kewajiban serta ketentuan lain yang tidak bertentangan dengan peraturan yang berlaku.
5. Pekerja dengan Perjanjian Kerja Waktu Tidak Tertentu (PKWTT) adalah Pekerja yang telah diangkat menjadi Pekerja Tetap berdasarkan Surat Keputusan Direksi atau yang diberi Kuasa Khusus untuk itu.
6. Pekerja dengan Perjanjian Kerja Waktu Tertentu (PKWT) adalah pekerja yang memiliki perjanjian kerja dengan Pengusaha berdasarkan jangka waktu atau selesainya suatu pekerjaan tertentu.
7. Pekerja Harian adalah Pekerja yang bekerja selama kurang dari 21 (dua puluh satu) hari dalam satu bulan dan tidak boleh lebih dari 3 (tiga) bulan.
8. Masa kerja adalah waktu sejak Pekerja diangkat menjadi Pekerja Tetap berdasarkan Surat Keputusan Direksi atau yang diberi kuasa untuk itu sampai dengan berakhirnya Perjanjian Kerja Waktu Tidak Tertentu (PKWTT).
9. Masa Percobaan adalah tenggang waktu kerja sebelum pekerja diangkat menjadi pekerja tetap.
10. Pekerja PT. Nulab Pharmaceutical Indonesia terdiri dari 9 (sembilan) golongan jabatan:
   a. Director
   b. Deputy Director
   c. Senior Manager
   d. Manager
   e. Deputy Manager
   f. Junior Manager
   g. Supervisor
   h. Leader
   i. Operator
11. Perjanjian Kerja adalah perjanjian antara Pekerja dengan Pengusaha dan/atau pemberi kerja yang memuat syarat-syarat kerja, hak dan kewajiban para pihak.
12. Pemutusan Hubungan Kerja adalah pengakhiran hubungan kerja karena suatu hal tertentu yang mengakibatkan berakhirnya hubungan kerja antara Pekerja dan Pengusaha.
13. Serikat Pekerja adalah Serikat Pekerja PT. Nulab Pharmaceutical Indonesia yang berkedudukan di Jl. Manis Raya RT 01/01 Jatiuwung, Tangerang yang mewakili anggota-anggotanya dengan mandat penuh.
14. Keluarga Pekerja adalah suami/istri serta anak-anak yang sah menurut hukum dan terdaftar di Perusahaan yang dibuktikan dengan buku nikah/akta nikah dan akta kelahiran.
15. Dalam hal Pekerja memiliki istri sah lebih dari 1 (satu) maka yang diakui adalah istri pertama.
16. Istri/Suami Pekerja adalah istri/suami Pekerja yang sah menurut hukum dan terdaftar di Perusahaan.
17. Anak yang masih dalam tanggungan adalah anak Pekerja yang dilahirkan dalam perkawinan yang sah menurut hukum dan anak tiri atau anak angkat yang sudah diadopsi dan sah menurut hukum serta terdaftar di Perusahaan paling banyak 3 (tiga) orang dengan kriteria sebagai berikut:
   a. Belum pernah menikah atau tidak mempunyai penghasilan sendiri; dan
   b. Belum berusia 21 (dua puluh satu) tahun atau belum berusia 25 (dua puluh lima) tahun bagi yang masih menempuh pendidikan formal.
18. Orang Tua Pekerja adalah Ayah dan/atau Ibu kandung Pekerja yang sah menurut hukum dan terdaftar di Perusahaan.
19. Mertua Pekerja adalah Ayah dan/atau Ibu suami/istri Pekerja yang sah menurut hukum dan terdaftar di Perusahaan.
20. Ahli Waris adalah Ahli Waris yang sah sesuai ketentuan peraturan perundang-undangan yang berlaku.`,
  },
  {
    pageNumber: 5,
    bookPageRange: 'Hal. 4 – 5',
    title: 'Bab I Pasal 3 (Poin 21–32) & Pasal 4 s.d. Pasal 7',
    sectionLabel: 'BAB I · Pasal 3–7',
    content: `PASAL 3 (Lanjutan — Halaman 4)

21. Upah Pokok adalah imbalan dasar yang ditetapkan sesuai dengan peraturan perundang-undangan yang berlaku.
22. Upah kerja lembur adalah Upah yang dibayarkan oleh pengusaha kepada pekerja/buruh yang melaksanakan pekerjaan dalam waktu kerja lembur.
23. Waktu kerja lembur adalah waktu kerja yang melebihi 7 (tujuh) jam sehari dan 40 (empat puluh) jam 1 (satu) minggu untuk 6 (enam) hari kerja dalam 1 (satu) minggu; atau 8 (delapan) jam sehari dan 40 (empat puluh) jam 1 (satu) minggu untuk 5 (lima) hari kerja dalam 1 (satu) minggu; atau waktu kerja pada hari istirahat mingguan dan/atau pada hari libur resmi yang ditetapkan pemerintah.
24. Tunjangan Tetap adalah segala macam bentuk tunjangan yang bersifat tetap yang diberikan kepada Pekerja tanpa memperhatikan kehadiran atau suatu kondisi tertentu.
25. Tunjangan Tidak Tetap adalah segala macam bentuk tunjangan yang bersifat tidak tetap yang diberikan kepada Pekerja dengan memperhatikan kehadiran atau suatu kondisi tertentu.
26. Hari kerja adalah hari yang dipergunakan untuk melakukan pekerjaan dengan berpedoman kepada peraturan perundang-undangan yang berlaku.
27. Jam Kerja adalah Waktu Kerja yang ditetapkan Perusahaan berdasarkan peraturan perundang-undangan yang berlaku.
28. Jam Istirahat adalah waktu dimana Pekerja tidak melakukan kegiatan kerja dengan tetap memperhatikan kewajiban dan tanggung jawab yang diberikan oleh Perusahaan.
29. Kerja Shift adalah pembagian waktu kerja berdasarkan waktu tertentu.
30. HRD adalah divisi di Perusahaan yang menangani Sumber Daya Manusia yang terdiri dari HRD Kantor Pusat dan HRD Pabrik.
31. Tata tertib adalah aturan yang dibuat untuk menjaga tatanan kerja guna tercipta keamanan kerja, kenyamanan kerja, disiplin kerja dan keselamatan kerja di perusahaan.
32. Lembaga Kerja Sama Bipartit PT. Nulab Pharmaceutical Indonesia atau LKS Bipartit adalah forum komunikasi dan konsultasi mengenai hal-hal yang berkaitan dengan hubungan industrial.

PASAL 4
ISI PERJANJIAN KERJA BERSAMA

Perjanjian Kerja Bersama ini memuat ketetapan-ketetapan tentang syarat-syarat dan kondisi kerja antara Pengusaha dengan Serikat Pekerja dalam rangka Hubungan Industrial yang harmonis.

---

Halaman 5

PASAL 5
RUANG LINGKUP PERJANJIAN KERJA BERSAMA

(1) Perjanjian Kerja Bersama ini berlaku bagi Pengusaha dan Pekerja.
(2) Perjanjian Kerja Bersama ini tidak terbatas pada ketetapan-ketetapan yang tercantum di dalamnya, akan tetapi juga meliputi hak dan kewajiban yang diatur dan ditetapkan serta dilindungi dengan peraturan perundang-undangan yang berlaku di wilayah Negara Kesatuan Republik Indonesia.
(3) Dalam hal terjadi perubahan status Perusahaan, perubahan kepemilikan atau lainnya, demikian pula dengan perubahan status Serikat Pekerja, sepanjang tidak bertentangan dengan peraturan perundang-undangan yang berlaku, tidak akan membatalkan Perjanjian Kerja Bersama ini.

PASAL 6
PELAKSANAAN PERJANJIAN KERJA BERSAMA

(1) Pengusaha dan Serikat Pekerja wajib untuk mensosialisasikan Perjanjian Kerja Bersama ini, agar isi yang tercantum di dalam Perjanjian Kerja Bersama, diketahui oleh semua Pekerja serta melaksanakannya dengan penuh tanggung jawab.
(2) Pengusaha, Pekerja dan Serikat Pekerja sepakat untuk mentaati dan melaksanakan isi Perjanjian Kerja Bersama ini.

PASAL 7
HAK PEKERJA, PENGUSAHA DAN SERIKAT PEKERJA

(1) Hak Pekerja:
   a. Hak atas lingkungan kerja dan pekerjaan yang sehat dan aman.
   b. Hak untuk mendapatkan pembayaran Upah tepat waktu.
   c. Hak untuk menjalankan ibadah menurut agama/kepercayaannya.
   d. Hak untuk membentuk dan bergabung dengan Serikat Pekerja sesuai dengan peraturan perundang-undangan yang berlaku.
   e. Hak untuk mendapat perlakuan yang sama, bebas dari diskriminasi jenis kelamin, suku, agama, ras dan antar golongan.
(2) Hak Pengusaha:
   a. Memperoleh target kinerja dan tingkat produktivitas yang harus dicapai yang telah ditentukan serta menetapkan sistem penilaian kinerja.
   b. Menetapkan pekerjaan dan Pekerja yang akan melaksanakan pekerjaan tersebut.
   c. Menetapkan kode etik, ketentuan-ketentuan, dan peraturan yang diperlukan untuk menjalankan fungsi-fungsi pengelolaan dan kesinambungan Perusahaan.`,
  },
  {
    pageNumber: 6,
    bookPageRange: 'Hal. 6 – 7',
    title: 'Bab I Pasal 7 (3), Bab II Serikat Pekerja & LKS Bipartit, Bab III Pasal 11',
    sectionLabel: 'BAB I–III · Pasal 7–11',
    content: `PASAL 7 (Lanjutan — Halaman 6)

(3) Hak Serikat Pekerja:
Serikat Pekerja berfungsi mewakili anggotanya, baik secara perseorangan maupun secara kolektif dalam bidang-bidang ketenagakerjaan atau dalam hal lain yang berhubungan dengan hubungan kerja.

BAB II
SERIKAT PEKERJA, LEMBAGA KERJA SAMA BIPARTIT DAN PENYAMPAIAN PENDAPAT

PASAL 8
SERIKAT PEKERJA

(1) Serikat Pekerja PT. Nulab Pharmaceutical Indonesia dibentuk berdasarkan ketentuan peraturan yang berlaku.
(2) Serikat Pekerja PT. Nulab Pharmaceutical Indonesia bertujuan menciptakan hubungan industrial yang harmonis, dinamis dan berkeadilan berdasarkan peraturan perundang-undangan yang berlaku.
(3) Pengurus Serikat Pekerja berhak untuk mewakili Pekerja yang menjadi anggotanya.
(4) Dalam melaksanakan kegiatan baik di dalam maupun di luar perusahaan maka akan dilakukan berdasarkan peraturan perundang-undangan yang berlaku.
(5) Dengan mempertimbangkan kepentingan dan kelancaran kegiatan itu sendiri maupun kepentingan dan kelancaran kegiatan usaha perusahaan, maka untuk kegiatan Serikat Pekerja dalam jam kerja diberikan maksimal 2 (dua) kali dalam 1 (satu) bulan dengan jumlah pekerja maksimal 5 (lima) Pekerja untuk setiap Serikat Pekerja.
(6) Untuk kepentingan mengatur persiapan kelancaran kegiatan usaha maka pelaksanaan kegiatan Serikat Pekerja sebagaimana ketentuan ayat (5), terlebih dahulu Serikat Pekerja memberitahukan secara tertulis kepada Pengusaha paling lambat 2 (dua) hari sebelum pelaksanaan kegiatan Serikat Pekerja.

PASAL 9
LEMBAGA KERJA SAMA BIPARTIT

(1) Lembaga Kerja Sama Bipartit atau LKS Bipartit dibentuk di perusahaan berdasarkan ketentuan perundang-undangan yang berlaku.
(2) LKS Bipartit adalah dipergunakan untuk sarana komunikasi antara pengusaha, pekerja dan serikat pekerja untuk terciptanya hubungan industrial yang harmonis di perusahaan.

---

Halaman 7

PASAL 10
PENYAMPAIAN PENDAPAT

(1) Setiap pekerja diberi kesempatan untuk mengeluarkan pendapatnya baik berupa saran, kritik maupun keluh kesah yang dinyatakan dengan jujur, beritikad baik dan bersifat membangun secara tertulis disertai dengan identitas lengkap dan/atau secara lisan dan/atau melalui media elektronik.
(2) Penyampaian pendapat dan keluh kesah diajukan melalui sarana forum LKS Bipartit atau melalui atasan dari Pekerja.
(3) Terhadap adanya penyampaian pendapat dan keluh kesah sebagaimana ayat (2) maka LKS Bipartit atau atasan Pekerja wajib menanggapinya.

BAB III
HUBUNGAN KERJA

PASAL 11
PENERIMAAN PEKERJA

(1) Syarat-syarat penerimaan Pekerja:
   a. W.N.I.
   b. Berusia minimal 18 tahun
   c. Sehat jasmani dan rohani.
   d. Berkelakuan baik.
   e. Bersedia mentaati Perjanjian Kerja Bersama dan ketentuan perusahaan yang berlaku maupun yang akan diberlakukan.
   f. Telah divaksinasi Covid-19.
   g. Lulus test yang diadakan perusahaan.
   h. Terhadap penerimaan calon Pekerja dengan status PKWTT, bersedia menjalani masa percobaan selama 3 (tiga) bulan dan apabila selama masa percobaan calon Pekerja tidak lulus maka calon Pekerja tersebut tidak dapat diterima sebagai Pekerja.
   i. Perusahaan berhak dan berwenang menentukan sistem penerimaan Pekerja/mengikatkan hubungan kerja bersama calon pekerja dengan tetap memperhatikan dan mengikuti ketentuan yang berlaku.
   j. Perusahaan memberikan kesempatan yang sama kepada anak/keluarga pekerja yang memenuhi kriteria untuk mengajukan lamaran kepada Perusahaan untuk posisi yang terbuka/tersedia dengan tunduk pada dan mengikuti standar prosedur penerimaan pekerja dan pengikatan hubungan kerja yang berlaku di Perusahaan.
(2) Dalam hal penerimaan pekerja untuk PKWT maka akan dilakukan sebagaimana peraturan yang berlaku.`,
  },
  {
    pageNumber: 7,
    bookPageRange: 'Hal. 8 – 9',
    title: 'Bab III Hubungan Kerja (Pasal 11–15) & Bab IV Waktu Kerja (Pasal 16–17)',
    sectionLabel: 'BAB III–IV · Pasal 11–17',
    content: `PASAL 11 (Lanjutan — Halaman 8)

(3) Dalam hal penerimaan pekerja untuk PKWTT maka akan dilakukan sebagaimana peraturan yang berlaku.

PASAL 12
KOMPENSASI

(1) Pekerja yang hubungan kerjanya berdasarkan PKWT berhak mendapatkan uang kompensasi pada saat berakhirnya PKWT.
(2) Besarnya pemberian uang kompensasi sebagaimana ayat (1) diberikan berdasarkan ketentuan yang berlaku.

PASAL 13
BERAKHIRNYA HUBUNGAN KERJA

Dalam hal salah satu pihak mengakhiri hubungan kerja sebelum berakhirnya jangka waktu yang ditetapkan dalam PKWT maka akan dilakukan berdasarkan ketentuan yang berlaku.

PASAL 14
DATA PEKERJA

(1) Pekerja berkewajiban untuk melengkapi semua syarat-syarat administrasi kepegawaian sepanjang memiliki hubungan kerja dan berkewajiban melengkapi/melaporkan semua perubahan yang terjadi.
(2) Pekerja diwajibkan untuk melaporkan dan melengkapi setiap ada perubahan data-data pribadi maupun keluarga, misalnya: pernikahan, kelahiran anak, perceraian, kematian, perubahan alamat, dan lain-lain sebagaimana ditentukan oleh Perusahaan dengan disertai bukti-bukti yang sah.
(3) Pekerja bertanggung jawab atas kelengkapan dan kebenaran data yang diserahkan kepada Perusahaan.
(4) Semua data Pekerja yang ada di perusahaan menjadi milik perusahaan.
(5) Perusahaan berhak menolak memberikan fasilitas atau jaminan kesejahteraan bagi Pekerja dan/atau anggota keluarganya apabila terjadi ketidaklengkapan dan/atau ketidaksesuaian data-data Pekerja.
(6) Apabila Pekerja dengan sengaja memberikan data yang tidak benar atau data palsu yang merugikan perusahaan maka demi hukum Pekerja yang sengaja memberikan data tidak benar atau palsu adalah pelanggaran dan apabila hal tersebut merupakan perbuatan yang melanggar hukum maka perusahaan akan melakukan proses hukum sesuai ketentuan hukum yang berlaku.

---

Halaman 9

PASAL 15
USIA PENSIUN

(1) Batasan usia pensiun Pekerja perusahaan adalah 55 tahun.
(2) Menyimpang dari ketentuan ayat (1) bagi Pekerja yang telah pensiun namun apabila karena keahliannya dan/atau pengalaman perusahaan masih membutuhkan Pekerja tersebut maka dapat dilakukan penerimaan Pekerja tersebut dengan bentuk PKWT.
(3) Ketentuan ayat (2) dapat diberlakukan untuk penerimaan Pekerja di luar perusahaan.
(4) Untuk pekerja PKWT sebagaimana ayat (2) dan ayat (3) tidak mendapatkan uang kompensasi saat berakhirnya PKWT.

BAB IV
WAKTU KERJA DAN HARI LIBUR

PASAL 16
HARI DAN JAM KERJA

(1) Pada dasarnya hari kerja adalah hari Senin sampai dengan hari Jumat, dengan jumlah jam kerja 8 (delapan) jam sehari dan 40 (empat puluh) jam seminggu dengan selang waktu istirahat 1 jam dan jam kerja 08.00 WIB sampai dengan 17.00 WIB.
(2) Selama waktu istirahat Pekerja dapat menggunakan waktunya namun tidak boleh sampai mengganggu jalannya perusahaan, Pekerja yang ingin meninggalkan lingkungan perusahaan sebelumnya harus mendapat ijin tertulis dari atasan Pekerja.
(3) Bilamana diperlukan, Perusahaan dapat merubah hari dan jam kerja di atas, sesuai dengan kebutuhan operasional Perusahaan dengan tetap berpedoman pada peraturan perundangan yang berlaku.
(4) Khusus untuk Petugas Keamanan, hari kerja, jam kerja dan hari liburnya diatur tersendiri dengan berpedoman pada peraturan perundang-undangan yang berlaku.
(5) Dalam pengaturan pekerjaan, perusahaan dapat menggunakan sistem shift yang akan diatur lebih lanjut dengan berpedoman pada peraturan perundang-undangan yang berlaku.

PASAL 17
KERJA LEMBUR

(1) Dalam keadaan mendesak atau karena adanya tuntutan pekerjaan yang harus segera diselesaikan maka Pekerja dapat diwajibkan untuk kerja lembur sebelum/sesudah jam kerja atau pada hari libur atau hari libur nasional.
(2) Yang dianggap kerja lembur adalah pekerjaan yang dilakukan di luar jam kerja resmi pada hari kerja biasa, bekerja pada hari istirahat mingguan atau pada hari libur nasional.`,
  },
  {
    pageNumber: 8,
    bookPageRange: 'Hal. 10 – 11',
    title: 'Bab IV Pasal 17–19 & Bab V Pengupahan (Pasal 20–22)',
    sectionLabel: 'BAB IV–V · Pasal 17–22',
    content: `PASAL 17 (Lanjutan — Halaman 10)

(3) Penugasan kerja lembur dilakukan oleh kepala bagian dengan surat perintah lembur.
(4) Pekerja yang berhak atas upah kerja lembur adalah pekerja dengan golongan Operator dan Leader.
(5) Dikecualikan dari ketentuan ayat (4) golongan operator dan leader dari tim promosi marketing tidak berhak atas upah kerja lembur.
(6) Pelaksanaan lembur berpedoman pada peraturan yang berlaku.
(7) Waktu istirahat tidak termasuk waktu kerja.

PASAL 18
KARTU IDENTITAS PEKERJA

(1) Perusahaan menyediakan dan memberikan kartu identitas Pekerja kepada setiap Pekerja.
(2) Setiap pekerja wajib menggunakan kartu identitas Pekerja selama berada di area perusahaan.
(3) Setiap Pekerja wajib mengembalikan Kartu Identitas apabila Pekerja tidak lagi bekerja di Perusahaan.

PASAL 19
HARI LIBUR

Hari libur nasional adalah hari libur yang ditetapkan pemerintah yang merupakan hari libur bagi Pekerja dengan tetap mendapat upah kecuali untuk Pekerja harian.

BAB V
PENGUPAHAN

PASAL 20
UPAH DAN SISTEM PENGUPAHAN

(1) Upah adalah suatu penerimaan sebagai imbalan dari Pengusaha kepada Pekerja untuk sesuatu pekerjaan atas jasa yang telah atau akan dilakukan, dinyatakan atau dinilai dalam bentuk uang yang ditetapkan menurut suatu persetujuan, atau peraturan perundang-undangan, dan dibayarkan atas dasar suatu perjanjian kerja antara Pengusaha dengan Pekerja, termasuk tunjangan, baik untuk Pekerja sendiri maupun keluarganya.
(2) Sistem pengupahan adalah dalam bentuk upah yang dibayarkan secara tetap dan berkala.
(3) Sistem pengupahan adalah Upah Semi Gross yang diterima oleh Pekerja dimana pajak yang timbul sebagai akibat sistem pengupahan ini menjadi tanggungan Perusahaan. Untuk iuran BPJS Ketenagakerjaan, iuran BPJS Kesehatan dan iuran BPJS pensiun menjadi tanggungan Pekerja sesuai bagian dari Pekerja yang ditetapkan undang-undang.

---

Halaman 11

(4) Pekerja berhak menerima dari Perusahaan, bukti pembayaran pajak penghasilan yang telah disetorkan oleh Perusahaan kepada Pemerintah atas nama Pekerja yang bersangkutan.
(5) Pemenuhan kewajiban perpajakan Pekerja sebagai orang pribadi, seperti antara lain kewajiban untuk memiliki NPWP, serta sanksi dan tambahan pajak yang dapat timbul sebagai akibat dari kelalaian Pekerja dalam melaksanakan kewajibannya merupakan tanggung jawab Pekerja masing-masing.
(6) Perusahaan wajib menyusun suatu sistem dan struktur pengupahan untuk setiap jabatan/penggolongan jabatan dengan mempertimbangkan faktor-faktor:
   a. Ketentuan Upah yang ditetapkan Pemerintah.
   b. Kebutuhan hidup layak yang ditetapkan Pemerintah. Bobot atau nilai jabatan dengan semua aspeknya.
   c. Posisi perusahaan dalam struktur industri sejenis.
   d. Pertumbuhan ekonomi secara nasional dan pertumbuhan sektor farmasi pada khususnya.

PASAL 21
PEMBAYARAN UPAH

(1) Pembayaran upah untuk Pekerja tetap dan waktu tertentu dibayar pada tiap bulan minggu terakhir.
(2) Pembayaran upah Pekerja harian lepas dilaksanakan pada setiap hari kerja terakhir dalam satu minggu.
(3) Pembayaran upah pada ayat (1) dan ayat (2) akan diperhitungkan dengan Pajak Penghasilan Pekerja sesuai dengan ketentuan Undang-Undang yang berlaku.

PASAL 22
PENINJAUAN UPAH

Peninjauan upah dilakukan setiap tahun berdasarkan:
a. Prestasi pekerja.
b. Tingkat kenaikan biaya hidup.
c. Kemampuan perusahaan.
d. Ketentuan upah yang ditetapkan pemerintah.`,
  },
  {
    pageNumber: 9,
    bookPageRange: 'Hal. 12 – 13',
    title: 'Bab V Pengupahan — Pasal 23 s.d. Pasal 28',
    sectionLabel: 'BAB V · Pasal 23–28',
    content: `PASAL 23
UPAH DALAM KONDISI TERTENTU (Halaman 12)

(1) Perusahaan dengan Pekerja dan/atau Serikat Pekerja sepakat dalam menghadapi masa sulit di bidang keuangan maupun produksi, maka tidak tertutup kemungkinan Perusahaan untuk mengambil langkah merumahkan para Pekerja baik untuk sementara waktu maupun untuk seterusnya, tergantung pada usaha-usaha yang dilakukan untuk mengatasi masalah tersebut. Pengaturan mengenai hal ini mengacu kepada perundang-undangan yang berlaku.
(2) Apabila setelah melewati periode tersebut, kesulitan Perusahaan belum dapat diatasi maka Perusahaan dapat melakukan Pemutusan Hubungan Kerja sesuai dengan peraturan perundang-undangan yang berlaku.

PASAL 24
UPAH KERJA LEMBUR

(1) Perhitungan upah kerja lembur dilakukan sesuai dengan peraturan yang berlaku.
(2) Yang berhak atas upah kerja lembur hanya Pekerja golongan Leader dan Operator sebagaimana dimaksud ketentuan Pasal 17 ayat (4), kecuali:
   a. Pekerja dimaksud melakukan tugas ke luar kota/ke luar negeri.
   b. Pekerja dimaksud mengikuti kursus training yang dibiayai oleh perusahaan.
(3) Upah kerja lembur dibayarkan bersamaan dengan pembayaran upah.
(4) Bagi Pekerja yang bekerja lembur lebih dari 2,5 jam terus-menerus berhak atas uang makan lembur yang besarnya ditetapkan oleh perusahaan.

PASAL 25
IJIN TIDAK MASUK KERJA DENGAN UPAH

(1) Perusahaan memberikan ijin untuk tidak masuk kerja dengan mendapat upah untuk kepentingan-kepentingan sebagai berikut:
   a. Perkawinan Pekerja sendiri : 3 hari
   b. Perkawinan anak Pekerja : 2 hari
   c. Kelahiran/keguguran isteri Pekerja : 2 hari
   d. Pembaptisan anak Pekerja : 2 hari
   e. Khitanan anak Pekerja : 2 hari
   f. Kematian isteri/suami, orang tua/mertua, anak/menantu : 2 hari
   g. Kematian anggota keluarga dalam satu rumah : 1 hari

---

Halaman 13

(2) Ijin tidak masuk kerja tersebut harus diperoleh terlebih dahulu dari perusahaan kecuali dalam keadaan mendesak yang disertai dengan bukti-bukti tersebut maka dapat diajukan kemudian hari.
(3) Ijin tidak masuk kerja harus diambil pada waktu timbulnya kepentingan tersebut dan tidak bisa dialihkan ke waktu yang lain.

PASAL 26
IJIN MENINGGALKAN PEKERJAAN DENGAN UPAH PENUH

Ijin meninggalkan pekerjaan dengan upah penuh dapat diberikan kepada Pekerja apabila:
a. Menderita sakit yang wajib dibuktikan dengan Surat Keterangan Dokter walaupun 1 (satu) hari.
b. Memenuhi kewajiban terhadap negara.
c. Menjalankan Ibadah Agama, yang disetujui oleh Perusahaan.

PASAL 27
UPAH SELAMA SAKIT

Kepada Pekerja yang menderita sakit sehingga tidak dapat melaksanakan pekerjaan, maka perusahaan membayar upah:
a. Untuk 4 bulan pertama dibayar 100 % dari upah.
b. Untuk 4 bulan kedua dibayar 75 % dari upah.
c. Untuk 4 bulan ketiga dibayar 50 % dari upah.
d. Untuk bulan selanjutnya dibayar 25 % dari upah sebelum pemutusan hubungan kerja dilakukan oleh pengusaha.

PASAL 28
PERJALANAN DINAS TUGAS LUAR KOTA

(1) Perjalanan dinas luar kota dilakukan Pekerja tertentu karena tugas dan kepentingan untuk Perusahaan.
(2) Biaya-biaya selama tugas dimaksud akan diganti oleh Perusahaan atas penyerahan bukti-bukti pembayaran yang sah dan resmi.
(3) Penggolongan jenis transportasi, akomodasi dan biaya makan akan diatur lebih lanjut dengan Keputusan Direksi.`,
  },
  {
    pageNumber: 10,
    bookPageRange: 'Hal. 14 – 15',
    title: 'Bab VI Jaminan Sosial, Bab VII Kesejahteraan & Bab VIII Pakaian Kerja',
    sectionLabel: 'BAB VI–VIII · Pasal 29–36',
    content: `BAB VI
JAMINAN SOSIAL (Halaman 14)

PASAL 29
JAMINAN PEMELIHARAAN KESEHATAN

Penyelenggaraan Jaminan Pemeliharaan Kesehatan bagi Pekerja dan keluarganya dilaksanakan melalui BPJS Kesehatan.

PASAL 30
TUNJANGAN HARI RAYA KEAGAMAAN

(1) Perusahaan memberikan Tunjangan Hari Raya Keagamaan (THR) kepada semua Pekerja, sejumlah minimal 1 (satu) bulan upah bagi yang telah bekerja 1 (satu) tahun atau lebih.
(2) Pekerja yang telah bekerja 1 (satu) bulan atau lebih tetapi belum mencapai 1 (satu) tahun pada saat pemberian THR, maka besarnya THR dibayarkan secara proporsional.
(3) Pekerja dengan status PKWTT maupun PKWT yang putus hubungan kerjanya sejak 30 (tiga puluh) hari sebelum hari raya keagamaan berhak atas tunjangan tersebut.
(4) Dengan tidak bermaksud mengabaikan Hari Raya Keagamaan lainnya dan semata-mata hanya mempermudah administrasi maka Tunjangan Hari Raya Keagamaan akan diberikan selambat-lambatnya 7 (tujuh) hari sebelum Hari Raya Idul Fitri tiba.
(5) Pemberian THR diberikan berdasarkan ketentuan peraturan yang berlaku.

PASAL 31
TUNJANGAN TRANSPORT

Perusahaan menyelenggarakan tunjangan transport bagi Pekerja yang melakukan pekerjaan di shift 2 dan shift 3 untuk golongan Operator, Leader, Supervisor sesuai dengan kebijakan Perusahaan.

PASAL 32
JAMINAN SOSIAL TENAGA KERJA

(1) Perusahaan mengikutkan semua Pekerja dalam program BPJS Ketenagakerjaan sesuai peraturan perundang-undangan yang berlaku.
(2) Jika Pekerja mengalami kecelakaan kerja, maka segala biaya pengangkutan, perawatan, pengobatan dan ganti rugi lainnya karena cacat atau karena meninggal dunia ditanggung BPJS Ketenagakerjaan.

---

Halaman 15

PASAL 33
TUNJANGAN KEMATIAN / MUSIBAH

(1) Apabila Pekerja meninggal dunia bukan karena kecelakaan kerja, perusahaan akan memberikan bantuan sumbangan kepada ahli waris sesuai ketentuan.
(2) Bantuan untuk musibah yang dialami Pekerja sendiri akan dipertimbangkan sesuai dengan berat ringannya musibah.

BAB VII
KESEJAHTERAAN PEKERJA

PASAL 34
FASILITAS UNTUK MENJALANKAN IBADAH

Perusahaan menyediakan tempat dan memberikan waktu secukupnya kepada Pekerja untuk melaksanakan ibadah sesuai dengan agamanya.

PASAL 35
PENDIDIKAN PEKERJA

(1) Untuk pembinaan dan pengembangan Pekerja maka perusahaan menyelenggarakan kursus/pendidikan training yang berhubungan dengan kepentingan perusahaan.
(2) Penyelenggaraan pendidikan tersebut di atas disesuaikan menurut kebutuhan perusahaan.
(3) Segala biaya yang timbul atas pelaksanaan kursus/pendidikan training sebagaimana ayat (1) akan ditanggung oleh Perusahaan.

BAB VIII
PAKAIAN KERJA, PERLENGKAPAN DAN KESELAMATAN KERJA

PASAL 36
PAKAIAN KERJA

(1) Perusahaan menyediakan pakaian kerja bagi Pekerja pabrik setiap tahun ditetapkan oleh perusahaan sesuai dengan bidang pekerjaannya.
(2) Pekerja wajib memakai pakaian kerja selama berada di area perusahaan.
(3) Pekerja diwajibkan untuk memelihara pakaian kerja tersebut dengan sebaik-baiknya.`,
  },
  {
    pageNumber: 11,
    bookPageRange: 'Hal. 16 – 17',
    title: 'Bab VIII Pasal 37–38 & Bab IX Cuti dan Tidak Masuk Kerja (Pasal 39–42)',
    sectionLabel: 'BAB VIII–IX · Pasal 37–42',
    content: `PASAL 37
PERLENGKAPAN KERJA (Halaman 16)

(1) Alat-alat dan perlengkapan kerja yang diperlukan oleh Pekerja akan disediakan oleh perusahaan.
(2) Pekerja wajib menjaga perlengkapan kerja yang disediakan oleh perusahaan dengan baik yang apabila merusakkan perlengkapan kerja yang disediakan oleh perusahaan adalah pelanggaran.

PASAL 38
PERALATAN KESELAMATAN KERJA

(1) Untuk keselamatan dan keamanan selama melakukan pekerjaan di tempat kerja, perusahaan wajib menyediakan peralatan keselamatan kerja.
(2) Setiap Pekerja wajib menggunakan peralatan keselamatan kerja yang diberikan perusahaan.
(3) Setiap Pekerja wajib memelihara peralatan keselamatan kerja yang dipergunakan.

BAB IX
CUTI DAN TIDAK MASUK KERJA

PASAL 39
CUTI TAHUNAN

(1) Pekerja yang telah melewati masa kerja 12 (dua belas) bulan berturut-turut, berhak mendapatkan cuti tahunan 12 (dua belas) hari kerja dengan tetap mendapat upah penuh.
(2) Tahun kalender untuk penentuan cuti tahunan adalah dari bulan Januari sampai dengan bulan Desember, untuk Pekerja baru perhitungan hak cuti pada tahun pertama akan dihitung dari bulan Pekerja masuk kerja sampai dengan bulan Desember pada tahun yang sama.
(3) Pekerja wajib menggunakan hak cutinya dalam masa 15 (lima belas) bulan sejak timbulnya hak cuti tahunan tersebut.
(4) Hak cuti tahunan yang tidak dipergunakan dalam tenggang waktu tersebut dalam ayat (3) yang bukan disebabkan oleh penundaan cuti yang dilakukan oleh perusahaan maka hak cutinya menjadi gugur.
(5) Perusahaan berwenang mengatur cuti tahunan Pekerja dengan memperhatikan kepentingan Pekerja.
(6) Pekerja wajib mengajukan secara tertulis permohonan cuti tahunan selambat-lambatnya 1 (satu) minggu sebelumnya.

---

Halaman 17

(7) Khusus untuk cuti bagi Pekerja pabrik akan diatur lebih lanjut dengan Surat Keputusan HRD Pabrik dengan mempertimbangkan kebutuhan kegiatan usaha.

PASAL 40
TIDAK MASUK KERJA KARENA SAKIT

(1) Perusahaan memberikan ijin tidak masuk kerja karena sakit dengan Upah penuh bagi Pekerja.
(2) Pekerja wajib menyampaikan pemberitahuan sedini mungkin kepada atasan langsung, apabila tidak ada pemberitahuan maka ketidakhadiran Pekerja dianggap mangkir.
(3) Perusahaan berhak untuk memeriksa kondisi Pekerja oleh dokter Perusahaan atau dokter yang ditunjuk oleh Perusahaan apabila diperlukan.
(4) Semua biaya yang timbul sebagaimana ayat (3) ditanggung oleh Pengusaha.

PASAL 41
TIDAK MASUK KERJA SAKIT KARENA HAID

(1) Pekerja Perempuan yang dalam masa haid merasakan sakit dapat mengajukan tidak masuk kerja sakit karena haid kepada atasan langsung pada hari pertama dan/atau hari kedua pada waktu haid;
(2) Pekerja Perempuan pada hari kedua tidak masuk kerja sakit karena haid maka Pekerja perempuan wajib memberikan surat keterangan dokter;
(3) Tidak masuk kerja sakit karena haid tersebut tanpa pemberitahuan kepada atasan langsung dianggap absen tanpa upah.

PASAL 42
ISTIRAHAT MELAHIRKAN DAN KEGUGURAN

(1) Bagi Pekerja perempuan yang hamil memperoleh hak istirahat melahirkan 1,5 (satu setengah) bulan sebelum dan 1,5 (satu setengah) bulan sesudah melahirkan.
(2) Untuk permohonan hak istirahat melahirkan tersebut diajukan 2 (dua) minggu sebelumnya dan harus dilengkapi dengan surat Keterangan yang dikeluarkan oleh pihak yang berwenang.
(3) Bagi Pekerja perempuan yang mengalami gugur kandungan berhak mendapatkan cuti 1,5 (satu setengah) bulan terhitung mulai terjadinya keguguran dengan melampirkan Surat Keterangan yang dikeluarkan oleh pihak yang berwenang.
(4) Selama menjalankan istirahat melahirkan/keguguran tersebut di atas Pekerja perempuan berhak mendapat upah.`,
  },
  {
    pageNumber: 12,
    bookPageRange: 'Hal. 18 – 19',
    title: 'Bab IX Pasal 43, Bab X Mutasi/Promosi/Demosi & Bab XI Konflik Kepentingan (Pasal 47–48)',
    sectionLabel: 'BAB IX–XI · Pasal 43–48',
    content: `PASAL 43
CUTI IBADAH (Halaman 18)

Bagi Pekerja yang beragama Islam serta bermaksud menunaikan ibadah Haji maka akan diberikan ijin meninggalkan pekerjaan sesuai dengan waktu yang dibutuhkan yaitu maksimal 45 (empat puluh lima) hari kerja dengan upah penuh dan hanya diberikan satu kali selama Pekerja masih bekerja di Perusahaan.

BAB X
MUTASI, PROMOSI DAN DEMOSI

PASAL 44
MUTASI

(1) Untuk kelancaran kegiatan perusahaan, pihak perusahaan dapat melakukan mutasi setiap Pekerja di lingkungan perusahaan.
(2) Setiap mutasi tidak mengakibatkan berkurangnya upah bagi Pekerja yang bersangkutan.
(3) Untuk setiap mutasi Pekerja maka diberikan surat keputusan atau surat penempatan kepada Pekerja.
(4) Setiap Pekerja yang tidak bersedia melaksanakan mutasi adalah merupakan pelanggaran.

PASAL 45
PROMOSI

(1) Promosi dilaksanakan dengan mengingat:
   a. Ada lowongan dan ada kebutuhan.
   b. Kemampuan calon serta dapat memenuhi persyaratan yang telah ditetapkan oleh Perusahaan.
   c. Pengisian lowongan diutamakan dari Pekerja yang ada.
(2) Bagi Pekerja yang dipromosikan diberikan surat pengangkatan.
(3) Jika Pekerja yang dipromosikan tidak mampu untuk pekerjaan yang baru, maka Pekerja tersebut akan dikembalikan dan ditempatkan pada posisi semula atau ke bagian lain yang setingkat dengan pekerjaan sebelumnya.

PASAL 46
DEMOSI

(1) Tindakan demosi dapat dilakukan jika Pekerja tidak cakap atau kurang mampu melaksanakan pekerjaan yang dijabatnya, tidak disiplin, tidak dapat bekerja sama dengan atasannya atau Pekerja lain atau melakukan pelanggaran.

---

Halaman 19

(2) Bagi Pekerja yang didemosi diberikan surat penempatannya dengan ketentuan tidak mengurangi upah Pekerja kecuali tunjangan jabatan disesuaikan dengan yang baru.
(3) Setiap Pekerja yang tidak bersedia melaksanakan Demosi adalah merupakan pelanggaran.

BAB XI
KONFLIK KEPENTINGAN

PASAL 47
KEPENTINGAN UMUM

(1) Perusahaan secara tegas melarang para Pekerja untuk menciptakan, menerima, atau masuk ke dalam suatu situasi yang memungkinkan timbulnya konflik kepentingan (conflict of interest), hal ini terjadi bila kepentingan pribadi Pekerja mempengaruhi penanganan urusan bisnis Perusahaan.
(2) Meskipun adanya konflik antara kepentingan pribadi dan kepentingan perusahaan belum tentu menimbulkan kerugian bagi perusahaan, namun patut disadari bahwa keberadaan konflik tersebut telah menimbulkan kondisi yang tidak sehat, yang seharusnya dihindari oleh para Pekerja.
(3) Perusahaan akan selalu menganjurkan agar Pekerja mengambil bagian dalam pelayanan kepada masyarakat, namun dengan pengertian bahwa aktivitas-aktivitas pelayanan ini tidak akan mengganggu prestasi kerja dan tidak akan menjadi sarana penyaluran informasi teknologi atau pembocoran rahasia perusahaan.

PASAL 48
PENYEBAB TIMBULNYA KONFLIK KEPENTINGAN

Konflik kepentingan dapat timbul bila seorang Pekerja atau anggota keluarganya mempunyai hubungan kepentingan finansial langsung dengan atau menerima keuntungan secara tidak langsung dari seseorang, asosiasi, kelompok usaha atau perusahaan, sebagai berikut:
a. Yang memasok barang-barang kebutuhan Perusahaan.
b. Yang memasok jasa pelayanan kepada Perusahaan.
c. Yang mengikat kontrak sewa menyewa atau pelaksanaan proyek kepada dan dari Perusahaan.
d. Yang menerima penyaluran barang, fasilitas, dan sebagainya dari Perusahaan.
e. Yang mempunyai hubungan bisnis lainnya dengan Perusahaan.`,
  },
  {
    pageNumber: 13,
    bookPageRange: 'Hal. 20 – 21',
    title: 'Bab XI Konflik Kepentingan (Pasal 49–50) & Bab XII Tata Tertib dan Sanksi (Pasal 51–52)',
    sectionLabel: 'BAB XI–XII · Pasal 49–52',
    content: `PASAL 49
TRANSAKSI YANG DILARANG (Halaman 20)

(1) Perusahaan melarang Pekerja melibatkan diri dalam transaksi-transaksi di bawah ini karena dapat menimbulkan situasi konflik kepentingan sebagai berikut:
   a. Setiap Pekerja dilarang meminjam uang dari pelanggan, pemasok, atau perorangan yang mempunyai hubungan bisnis dengan perusahaan, terkecuali dari Bank, Perusahaan Asuransi dan Institusi Keuangan lainnya yang resmi.
   b. Setiap Pekerja tidak akan mencari atau menerima, langsung atau tidak langsung, hadiah-hadiah atau bantuan-bantuan yang mempengaruhi perilaku mereka di dalam mewakili kepentingan perusahaan. Adalah merupakan kebijaksanaan perusahaan untuk memberikan kontrak bisnis kepada pemasok hanya berdasarkan pada kemampuan dan kompetisi terbuka.
   c. Setiap Pekerja tidak akan menggunakan informasi yang didapatnya karena bekerja pada perusahaan (seperti: data teknis, rencana usaha, aktivitas operasional, rencana investasi dan kondisi keuangan) untuk kepentingan pribadi melainkan hanya untuk meningkatkan kepentingan bisnis yang resmi dari perusahaan.
   d. Setiap Pekerja dilarang melakukan pembayaran-pembayaran yang sifatnya melanggar peraturan yang berlaku, diragukan dan tidak mengikuti prosedur perusahaan yang berlaku atau tanpa wewenang dari perusahaan.
(2) Setiap Pekerja yang melakukan perbuatan sebagaimana ketentuan ayat (1) adalah merupakan pelanggaran kecuali ada alasan yang sah sesuai dengan ketentuan peraturan yang berlaku.

PASAL 50
PERNYATAAN KONFLIK KEPENTINGAN

(1) Apabila seorang Pekerja atau anggota keluarganya mempunyai kepentingan atau hubungan yang dapat menimbulkan konflik kepentingan, maka pegawai harus segera memberitahu atasannya.
(2) Dalam hal sebagaimana ayat (1) maka Pekerja diharuskan menandatangani pernyataan tidak akan mengesampingkan kepentingan perusahaan dalam suatu dokumen resmi "Pernyataan Konflik Kepentingan" yang resmi dikeluarkan oleh perusahaan setiap tahun.
(3) Setiap Pekerja yang tidak melaksanakan sebagaimana ketentuan ayat (2) adalah merupakan pelanggaran kecuali ada alasan yang sah sesuai dengan ketentuan peraturan yang berlaku.

---

Halaman 21

BAB XII
TATA TERTIB DAN SANKSI

PASAL 51
TATA TERTIB KERJA

(1) Guna tercipta keamanan kerja, kenyamanan kerja, disiplin kerja dan keselamatan kerja maka di setiap departemen kerja dibuat tata tertib kerja yang merupakan bagian tak terpisahkan dari Perjanjian Kerja Bersama ini.
(2) Tata tertib kerja terdiri dari Prosedur Tetap Umum dan Prosedur Tetap Khusus;
(3) Prosedur Tetap Umum dan Prosedur Tetap Khusus dibuat oleh Manager yang disetujui oleh Direksi;
(4) Manager berkewajiban mensosialisasikan tata tertib kerja;
(5) Untuk dapat terlaksananya ketentuan ayat (1) setiap Pekerja wajib mempelajari dan melaksanakan tata tertib kerja.
(6) Tidak dilaksanakannya ketentuan ayat (4) dan ayat (5) adalah merupakan pelanggaran.

PASAL 52
ATURAN KERJA

(1) Setiap Pekerja wajib masuk kerja tepat pada waktunya.
(2) Setiap Pekerja wajib mengisi sendiri absensinya pada saat masuk dan pulang kerja secara manual yang diketahui oleh atasan langsung atau melakukan absensi melalui mesin absensi yang disediakan oleh perusahaan.
(3) Setiap Pekerja jika berhalangan atau tidak masuk kerja wajib memberitahukan 1 (satu) hari sebelumnya atau setidak-tidaknya pada hari ketidakhadirannya kepada atasannya atau bagian HRD.
(4) Setiap Pekerja jika tidak masuk kerja karena menderita sakit wajib menunjukkan surat keterangan dokter.
(5) Setiap Pekerja wajib menjalankan pekerjaannya dengan penuh tanggung jawab.
(6) Setiap Pekerja wajib melaksanakan instruksi atasannya sesuai dengan bidang pekerjaannya.
(7) Setiap Pekerja wajib memberitahukan perubahan status, alamat, penambahan atau pengurangan jumlah anggota keluarga Pekerja kepada bagian HRD.
(8) Setiap Pekerja wajib dan tidak keberatan untuk diperiksa barang bawaannya oleh security perusahaan pada waktu masuk atau meninggalkan tempat kerja.
(9) Setiap Pekerja wajib menjaga kebersihan dan kesehatan di lingkungan kerjanya.
(10) Setiap Pekerja wajib menjaga ketertiban dan ketenangan suasana kerja.
(11) Setiap Pekerja wajib memelihara perlengkapan kerja dan alat keselamatan kerja milik perusahaan yang dipergunakan oleh Pekerja.`,
  },
  {
    pageNumber: 14,
    bookPageRange: 'Hal. 22 – 23',
    title: 'Bab XII Tata Tertib & Sanksi (Pasal 52–55) & Bab XIII Pemutusan Hubungan Kerja (Pasal 56)',
    sectionLabel: 'BAB XII–XIII · Pasal 52–56',
    content: `PASAL 52 (Lanjutan — Halaman 22)

(12) Setiap Pekerja wajib melaporkan kehilangan atau kerusakan peralatan/barang/inventaris milik perusahaan, kepada atasannya dalam waktu paling lama 24 (dua puluh empat) jam sejak diketahuinya kehilangan atau kerusakan tersebut.
(13) Setiap Pekerja wajib menggunakan kartu tanda pengenal atau kartu identitas pekerja dan pakaian kerja selama jam kerja.
(14) Setiap Pekerja wajib mematuhi peraturan dan pedoman keselamatan kerja.
(15) Setiap Pekerja wajib menandatangani Surat Peringatan yang diberikan kepadanya.
(16) Setiap Pekerja yang tidak melaksanakan ketentuan ayat (1) sampai dengan ayat (15) adalah pelanggaran kecuali ada alasan yang sah sesuai dengan ketentuan peraturan yang berlaku.

PASAL 53
LARANGAN

Setiap Pekerja dilarang:
(1) Memaksakan pekerjaan yang dibebankan padanya kepada Pekerja lain atau melakukan pekerjaan Pekerja lain tanpa ijin dari atasannya.
(2) Meninggalkan pekerjaan tanpa ijin dari atasan.
(3) Menolak untuk diperiksa oleh dokter perusahaan atau dokter yang ditunjuk oleh perusahaan.
(4) Membawa keluar barang-barang milik Perusahaan tanpa ijin dari Perusahaan.
(5) Merokok di area perusahaan.
(6) Memakai sendal, kaus oblong (T-shirt), dan celana jeans, serta memakai pakaian yang tidak pantas.
(7) Memberitahukan kata sandi (password) kepada Pekerja lain dan/atau menggunakan kata sandi (password) Pekerja lain.
(8) Melanggar CPOB atau Protap atau regulasi yang ditentukan Perusahaan.
(9) Meninggalkan area pabrik pada hari kerja tanpa ada izin tertulis dari atasan.
(10) Setiap Pekerja yang melakukan perbuatan sebagaimana ketentuan ayat (1) sampai dengan ayat (9) adalah pelanggaran kecuali ada alasan yang sah sesuai dengan ketentuan peraturan yang berlaku.

PASAL 54
SANKSI

(1) Terhadap terjadinya pelanggaran yang dilakukan oleh Pekerja maka akan dikenakan sanksi.
(2) Sanksi sebagaimana ayat (1) berupa Peringatan Tertulis dari atasan langsung Pekerja berupa: Surat Peringatan ke-1, Surat Peringatan ke-2 dan Surat Peringatan ke-3.

---

Halaman 23

(3) Setiap pekerja yang melakukan pelanggaran ketentuan Pasal 37 ayat (2), Pasal 51 ayat (6), Pasal 52 ayat (16) dan Pasal 53 ayat (10) akan diberikan sanksi sebagaimana ketentuan ayat (2).
(4) Tenggang waktu berlakunya antara Surat Peringatan ke-1, Surat Peringatan ke-2 dan Surat Peringatan ke-3 sebagaimana ketentuan ayat (2) adalah berlaku selama 90 (sembilan puluh) hari kerja terhitung sejak tanggal Surat Peringatan diterbitkan dan tidak harus terhadap pelanggaran yang sama.
(5) Apabila dalam kurun waktu Surat Peringatan ke-3 masih berlaku dan Pekerja melakukan pelanggaran kembali maka akan dilakukan Pemutusan Hubungan Kerja sesuai dengan ketentuan peraturan yang berlaku.
(6) Format baku Surat Peringatan ke-1, Surat Peringatan ke-2, Surat Peringatan ke-3 dibuat oleh HRD.
(7) Terhadap pelanggaran yang terjadi yang diduga bersifat kriminal atau kejahatan yang melanggar ketentuan hukum yang berlaku maka perusahaan akan melakukan proses hukum sesuai dengan ketentuan hukum yang berlaku.

PASAL 55
TENTANG PENGGANTIAN KERUGIAN

(1) Terhadap terjadinya pelanggaran yang menyebabkan timbulnya kerugian materi maka dapat dikenakan penggantian kerugian.
(2) Besarnya penggantian kerugian dan tata cara penyelesaiannya ditentukan atas dasar kesepakatan pengusaha dengan pekerja.
(3) Penggantian kerugian hanya berlaku bagi pelanggaran yang bersifat kelalaian, berdasarkan hasil investigasi.
(4) Apabila tidak terjadi kesepakatan sebagaimana ketentuan ayat (2) maka sanksi akan diberikan sesuai ketentuan yang berlaku.

BAB XIII
PEMUTUSAN HUBUNGAN KERJA, PESANGON DAN AKIBAT PEMUTUSAN HUBUNGAN KERJA

PASAL 56
PEMUTUSAN HUBUNGAN KERJA

(1) Perusahaan akan berusaha untuk menghindari terjadinya Pemutusan Hubungan Kerja namun apabila Pemutusan Hubungan Kerja tetap harus dilakukan maka akan dilakukan berdasarkan ketentuan peraturan yang berlaku.`,
  },
  {
    pageNumber: 15,
    bookPageRange: 'Hal. 24 – 25',
    title: 'Bab XIII Pasal 56 — Alasan Pemutusan Hubungan Kerja (Ayat 2 s.d. Ayat 4 Huruf j)',
    sectionLabel: 'BAB XIII · Pasal 56 (2–4.j)',
    content: `PASAL 56 (Lanjutan — Halaman 24–25)

(2) Dalam hal pemutusan hubungan kerja tidak dapat dihindari, maksud dan alasan pemutusan hubungan kerja diberitahukan oleh pengusaha kepada pekerja/buruh dan/atau serikat pekerja/serikat buruh berdasarkan peraturan yang berlaku.

(3) Pemutusan Hubungan Kerja dapat terjadi karena alasan:
   a. Perusahaan melakukan penggabungan, peleburan, pengambilalihan, atau pemisahan Perusahaan dan Pekerja/Buruh tidak bersedia melanjutkan Hubungan Kerja atau Pengusaha tidak bersedia menerima Pekerja/Buruh;
   b. Perusahaan melakukan efisiensi diikuti dengan penutupan Perusahaan atau tidak diikuti dengan penutupan Perusahaan yang disebabkan Perusahaan mengalami kerugian;
   c. Perusahaan tutup yang disebabkan karena Perusahaan mengalami kerugian secara terus-menerus selama 2 (dua) tahun;
   d. Perusahaan tutup yang disebabkan keadaan memaksa (force majeure);
   e. Perusahaan dalam keadaan penundaan kewajiban pembayaran utang;
   f. Perusahaan pailit;
   g. Adanya permohonan Pemutusan Hubungan Kerja yang diajukan oleh Pekerja/Buruh dengan alasan Pengusaha melakukan perbuatan sebagai berikut:
      1. menganiaya, menghina secara kasar atau mengancam Pekerja/Buruh;
      2. membujuk dan/atau menyuruh Pekerja/Buruh untuk melakukan perbuatan yang bertentangan dengan peraturan perundang-undangan;
      3. tidak membayar Upah tepat pada waktu yang telah ditentukan selama 3 (tiga) bulan berturut-turut atau lebih, meskipun Pengusaha membayar Upah secara tepat waktu sesudah itu;
      4. tidak melakukan kewajiban yang telah dijanjikan kepada Pekerja/Buruh;
      5. memerintahkan Pekerja/Buruh untuk melaksanakan pekerjaan di luar yang diperjanjikan; atau
      6. memberikan pekerjaan yang membahayakan jiwa, keselamatan, kesehatan, dan kesusilaan Pekerja/Buruh sedangkan pekerjaan tersebut tidak dicantumkan pada Perjanjian Kerja;
   h. adanya putusan lembaga penyelesaian perselisihan hubungan industrial yang menyatakan Pengusaha tidak melakukan perbuatan sebagaimana dimaksud pada huruf g terhadap permohonan yang diajukan oleh Pekerja/Buruh dan Pengusaha memutuskan untuk melakukan Pemutusan Hubungan Kerja;
   i. Pekerja/Buruh mengundurkan diri atas kemauan sendiri dan harus memenuhi syarat:
      1. mengajukan permohonan pengunduran diri secara tertulis selambat-lambatnya 30 (tiga puluh) hari sebelum tanggal mulai pengunduran diri;
      2. tidak terikat dalam ikatan dinas; dan
      3. tetap melaksanakan kewajibannya sampai tanggal mulai pengunduran diri;
   j. Pekerja/Buruh mangkir selama 5 (lima) hari kerja atau lebih berturut-turut tanpa keterangan secara tertulis yang dilengkapi dengan bukti yang sah dan telah dipanggil oleh Pengusaha 2 (dua) kali secara patut dan tertulis;
   k. Pekerja/Buruh melakukan pelanggaran ketentuan yang diatur dalam Perjanjian Kerja atau Perjanjian Kerja Bersama dan sebelumnya telah diberikan surat peringatan pertama, kedua, dan ketiga secara berturut-turut masing-masing berlaku untuk paling lama 90 (sembilan puluh) hari kerja;
   l. Pekerja/Buruh tidak dapat melakukan pekerjaan selama 6 (enam) bulan akibat ditahan pihak yang berwajib karena diduga melakukan tindak pidana;
   m. Pekerja/Buruh mengalami sakit berkepanjangan atau cacat akibat kecelakaan kerja dan tidak dapat melakukan pekerjaannya setelah melampaui batas 12 (dua belas) bulan;
   n. Pekerja/Buruh memasuki usia pensiun; atau
   o. Pekerja/Buruh meninggal dunia.

(4) Selain alasan Pemutusan Hubungan Kerja sebagaimana dimaksud pada ayat (3) maka dapat dilakukan Pemutusan Hubungan Kerja dengan alasan melakukan pelanggaran yang bersifat mendesak sebagai berikut:
   a. Melakukan penipuan, pencurian, atau penggelapan barang dan/atau uang milik perusahaan atau milik Pekerja yang ada di ruang lingkup perusahaan;
   b. Memberikan keterangan palsu atau yang dipalsukan sehingga merugikan Perusahaan;
   c. Mabuk, meminum minuman keras yang memabukkan, memakai dan/atau mengedarkan narkotika, psikotropika, dan zat adiktif lainnya dan/atau memiliki secara tidak sah atas senjata api dan/atau senjata tajam atau senjata mematikan lainnya di dalam lingkungan Perusahaan;
   d. Melakukan perbuatan asusila atau perjudian di lingkungan Perusahaan;
   e. Menyerang, menganiaya, mengancam, atau mengintimidasi teman sekerja atau pengusaha di lingkungan Perusahaan;
   f. Membujuk teman sekerja atau pengusaha untuk melakukan perbuatan yang bertentangan dengan peraturan perundang-undangan;
   g. Dengan ceroboh atau sengaja merusak atau membiarkan dalam keadaan bahaya barang milik perusahaan yang dapat menimbulkan kerugian bagi perusahaan;
   h. Dengan ceroboh atau sengaja membiarkan teman sekerja atau pengusaha dalam keadaan bahaya di lingkungan Perusahaan;
   i. Tidak bersedia melaksanakan Mutasi atau Demosi;
   j. Menyimpan, menjual atau memperdagangkan barang-barang apapun milik perusahaan, mengedarkan daftar untuk meminta dukungan, menempelkan atau mengedarkan poster-poster atau sejenisnya tanpa ijin Perusahaan;`,
  },
  {
    pageNumber: 16,
    bookPageRange: 'Hal. 26 – 27',
    title: 'Bab XIII Pasal 56 (Ayat 4.k–x) & Pasal 57 — Uang Pesangon, UPMK dan Penggantian Hak',
    sectionLabel: 'BAB XIII · Pasal 56–57',
    content: `PASAL 56 (Lanjutan Ayat 4 — Halaman 26)

   k. Memberikan pernyataan atau kesaksian palsu selama dilakukan pemeriksaan/penyelidikan yang dilakukan oleh Perusahaan;
   l. Memberikan keterangan yang tidak benar untuk memperoleh suatu pembayaran atau keuntungan yang tidak menjadi haknya;
   m. Memprakarsai boikot terhadap produk-produk Perusahaan sehingga dapat merugikan Perusahaan;
   n. Dengan itikad buruk menuduh Perusahaan yang menyebabkan atau dapat menyebabkan tercemarnya nama baik dan kedudukan Perusahaan;
   o. Tanpa ijin Perusahaan menggunakan uang atau aset milik Perusahaan untuk kepentingan atau keuntungan pribadi;
   p. Mengajak dan/atau mempengaruhi Pekerja lain untuk melalaikan kewajiban dalam waktu kerja sehingga dapat mengganggu aktivitas operasional Perusahaan;
   q. Menyebarkan berita palsu atau yang dapat menimbulkan keresahan atau kepanikan yang dapat membuat suasana kerja menjadi tidak kondusif;
   r. Merintangi tugas resmi dari bagian keamanan untuk memelihara tata tertib Perusahaan;
   s. Memakai, menjalankan atau mengoperasikan mesin/alat-alat atau merubah settingan program pada mesin tanpa ijin dari atasannya atau meninggalkan mesin/alat-alat yang sedang beroperasi sehingga dapat merugikan Perusahaan;
   t. Dengan sengaja menurunkan mutu barang dan produk Perusahaan;
   u. Menggandakan, mengcopy, memfoto, merekam atau mendistribusikan Sistem Informasi Perusahaan tanpa seijin Perusahaan;
   v. Membongkar atau membocorkan rahasia perusahaan yang seharusnya dirahasiakan kecuali untuk kepentingan negara;
   w. Melakukan perbuatan sebagaimana diatur dalam ketentuan Pasal 49 ayat (1) dan/atau Pasal 50 ayat (2); atau
   x. Melakukan perbuatan lainnya di lingkungan perusahaan yang diancam pidana penjara 5 (lima) tahun atau lebih.

PASAL 57
UANG PESANGON, UANG PENGHARGAAN MASA KERJA, DAN UANG PENGGANTIAN HAK

(1) Dalam hal terjadi Pemutusan Hubungan Kerja, Pengusaha wajib membayar uang pesangon dan/atau uang penghargaan masa kerja, dan/atau uang penggantian hak, dan/atau uang pisah yang seharusnya diterima.
(2) Uang pesangon sebagaimana dimaksud pada ayat (1) diberikan dengan ketentuan sebagai berikut:
   a. masa kerja kurang dari 1 (satu) tahun, 1 (satu) bulan Upah;
   b. masa kerja 1 (satu) tahun atau lebih tetapi kurang dari 2 (dua) tahun, 2 (dua) bulan Upah;
   c. masa kerja 2 (dua) tahun atau lebih tetapi kurang dari 3 (tiga) tahun, 3 (tiga) bulan Upah;
   d. masa kerja 3 (tiga) tahun atau lebih tetapi kurang dari 4 (empat) tahun, 4 (empat) bulan Upah;
   e. masa kerja 4 (empat) tahun atau lebih tetapi kurang dari 5 (lima) tahun, 5 (lima) bulan Upah;
   f. masa kerja 5 (lima) tahun atau lebih, tetapi kurang dari 6 (enam) tahun, 6 (enam) bulan Upah;
   g. masa kerja 6 (enam) tahun atau lebih tetapi kurang dari 7 (tujuh) tahun, 7 (tujuh) bulan Upah;
   h. masa kerja 7 (tujuh) tahun atau lebih tetapi kurang dari 8 (delapan) tahun, 8 (delapan) bulan Upah; dan
   i. Masa kerja 8 (delapan) tahun atau lebih, 9 (Sembilan) bulan upah.

---

Halaman 27

(3) Uang penghargaan masa kerja sebagaimana dimaksud pada ayat (1) diberikan dengan ketentuan sebagai berikut:
   a. masa kerja 3 (tiga) tahun atau lebih tetapi kurang dari 6 (enam) tahun, 2 (dua) bulan Upah;
   b. masa kerja 6 (enam) tahun atau lebih tetapi kurang dari 9 (sembilan) tahun, 3 (tiga) bulan Upah;
   c. masa kerja 9 (sembilan) tahun atau lebih tetapi kurang dari 12 (dua belas) tahun, 4 (empat) bulan Upah;
   d. masa kerja 12 (dua belas) tahun atau lebih tetapi kurang dari 15 (lima belas) tahun, 5 (lima) bulan Upah;
   e. masa kerja 15 (lima belas) tahun atau lebih tetapi kurang dari 18 (delapan belas) tahun, 6 (enam) bulan Upah;
   f. masa kerja 18 (delapan belas) tahun atau lebih tetapi kurang dari 21 (dua puluh satu) tahun, 7 (tujuh) bulan Upah;
   g. masa kerja 21 (dua puluh satu) tahun atau lebih tetapi kurang dari 24 (dua puluh empat) tahun, 8 (delapan) bulan Upah; dan
   h. Masa kerja 24 (dua puluh empat) tahun atau lebih, 10 (sepuluh) bulan Upah.
(4) Uang penggantian hak yang seharusnya diterima sebagaimana dimaksud pada ayat (1) meliputi:
   a. cuti tahunan yang belum diambil dan belum gugur;
   b. biaya atau ongkos pulang untuk Pekerja/Buruh dan keluarganya ke tempat dimana Pekerja/Buruh diterima bekerja; dan`,
  },
  {
    pageNumber: 17,
    bookPageRange: 'Hal. 28 – 29',
    title: 'Bab XIII Pasal 57 (4.c), Pasal 58 Uang Pisah & Pasal 59 Akibat PHK (Ayat 1–5)',
    sectionLabel: 'BAB XIII · Pasal 57–59',
    content: `PASAL 57 (Lanjutan — Halaman 28)

   c. hal-hal lain yang ditetapkan dalam Perjanjian Kerja Bersama.

PASAL 58
UANG PISAH

(1) Uang pisah yang seharusnya diterima sebagaimana dimaksud pada Pasal 57 ayat (1) meliputi:
   a. Masa kerja 3 tahun atau lebih tetapi kurang dari 6 tahun : 2 bulan upah.
   b. Masa kerja 6 tahun atau lebih tetapi kurang dari 9 tahun : 3 bulan upah.
   c. Masa kerja 9 tahun atau lebih tetapi kurang dari 12 tahun : 4 bulan upah.
   d. Masa kerja 12 tahun atau lebih tetapi kurang dari 15 tahun : 5 bulan upah.
   e. Masa kerja 15 tahun atau lebih tetapi kurang dari 18 tahun : 6 bulan upah.
   f. Masa kerja 18 tahun atau lebih tetapi kurang dari 21 tahun : 7 bulan upah.
   g. Masa kerja 21 tahun atau lebih tetapi kurang dari 24 tahun : 8 bulan upah.
   h. Masa kerja 24 tahun atau lebih : 10 bulan upah.
(2) Uang pisah sebagaimana ketentuan ayat (1) hanya berlaku bagi Pekerja golongan Supervisor dan golongan di bawahnya sedangkan golongan Junior Manager dan golongan di atasnya tidak mendapat uang pisah.
(3) Uang pisah sebagaimana ketentuan ayat (1) diberikan Perusahaan sebagai apresiasi dari Perusahaan atas pengabdian dan loyalitas Pekerja dengan prestasi yang baik berdasarkan rekomendasi dari atasan.
(4) Uang pisah tidak diberikan kepada Pekerja yang di PHK karena perbuatannya tercela atau merugikan Perusahaan.

PASAL 59
AKIBAT PEMUTUSAN HUBUNGAN KERJA

(1) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf a berhak atas:
   a. uang pesangon sebesar 1 (satu) kali ketentuan Pasal 57 ayat (2);
   b. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
   c. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
(2) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf b berhak atas:
   1. Perusahaan mengalami kerugian berhak atas:
      a. uang pesangon sebesar 0,5 (nol koma lima) kali ketentuan Pasal 57 ayat (2);
      b. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).

---

Halaman 29

   2. Mencegah terjadinya kerugian perusahaan, berhak atas:
      a. uang pesangon sebesar 1 (satu) kali ketentuan Pasal 57 ayat (2);
      b. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
(3) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf c berhak atas:
   1. Perusahaan tutup mengalami kerugian secara terus-menerus selama 2 tahun atau mengalami kerugian tidak secara terus-menerus selama 2 tahun berhak atas:
      a. Uang pesangon sebesar 0,5 (nol koma lima) kali ketentuan Pasal 57 ayat (2);
      b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
   2. Perusahaan tutup yang disebabkan bukan karena mengalami kerugian, berhak atas:
      a. Uang pesangon sebesar 1 (satu) kali ketentuan Pasal 57 ayat (2);
      b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
(4) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf d berhak atas:
   1. Perusahaan tutup disebabkan keadaan memaksa (force majeure) berhak atas:
      a. Uang pesangon sebesar 0,5 (nol koma lima) kali ketentuan Pasal 57 ayat (2);
      b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
   2. Keadaan memaksa (force majeure) yang tidak mengakibatkan perusahaan tutup berhak atas:
      a. Uang pesangon sebesar 0,75 (nol koma tujuh puluh lima) kali ketentuan Pasal 57 ayat (2);
      b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
(5) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf e berhak atas:
   1. Perusahaan dalam keadaan penundaan kewajiban pembayaran utang yang disebabkan mengalami kerugian berhak atas:
      a. Uang pesangon sebesar 0,5 (nol koma lima) kali ketentuan Pasal 57 ayat (2);
      b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan`,
  },
  {
    pageNumber: 18,
    bookPageRange: 'Hal. 30 – 31',
    title: 'Bab XIII Pasal 59 — Akibat Pemutusan Hubungan Kerja (Ayat 5.1.c s.d. Ayat 13)',
    sectionLabel: 'BAB XIII · Pasal 59 (5–13)',
    content: `PASAL 59 (Lanjutan — Halaman 30–31)

      c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
   2. Perusahaan dalam keadaan penundaan kewajiban pembayaran utang bukan karena mengalami kerugian berhak atas:
      a. Uang pesangon sebesar 1 (satu) kali ketentuan Pasal 57 ayat (2);
      b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
(6) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf f berhak atas:
   a. Uang pesangon sebesar 0,5 (nol koma lima) kali ketentuan Pasal 57 ayat (2);
   b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
   c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
(7) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf g berhak atas:
   a. Uang pesangon sebesar 1 (satu) kali ketentuan Pasal 57 ayat (2);
   b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
   c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).
(8) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf h berhak atas:
   a. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
   b. Uang pisah sesuai ketentuan Pasal 58;
(9) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf i berhak atas:
   a. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
   b. Uang pisah jika memenuhi syarat sebagaimana ketentuan Pasal 58.
(10) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf j berhak atas:
   a. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
   b. Uang pisah jika memenuhi syarat sebagaimana ketentuan Pasal 58;
(11) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf k Pekerja/Buruh melakukan pelanggaran ketentuan yang diatur dalam Perjanjian Kerja dan/atau Perjanjian Kerja Bersama dan sebelumnya diberikan surat peringatan pertama, kedua, ketiga secara berturut-turut berhak atas:
   a. Uang pesangon sebesar 0,5 (nol koma lima) kali ketentuan Pasal 57 ayat (2);
   b. Uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
   c. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4).

---

Halaman 31

(12) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf l:
   1. Apabila Pekerja tidak dapat melakukan pekerjaan selama 6 (enam) bulan akibat ditahan pihak berwajib karena diduga melakukan tindak pidana yang menyebabkan kerugian perusahaan berhak atas:
      a. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4); dan
      b. uang pisah jika memenuhi syarat ketentuan Pasal 58;
   2. Apabila Pekerja tidak dapat melakukan pekerjaan selama 6 (enam) bulan akibat ditahan pihak berwajib karena diduga melakukan tindak pidana yang tidak menyebabkan kerugian perusahaan berhak atas:
      a. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      b. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
   3. Dalam hal pengadilan memutuskan perkara pidana sebelum berakhirnya masa 6 (enam) bulan sebagaimana dimaksud angka-2 dan Pekerja/Buruh dinyatakan tidak bersalah maka Pengusaha mempekerjakan Pekerja/Buruh kembali;
   4. Dalam hal pengadilan memutuskan perkara pidana sebelum berakhirnya masa 6 (enam) bulan sebagaimana dimaksud angka-2 dan Pekerja/Buruh dinyatakan bersalah maka Pengusaha dapat melakukan Pemutusan Hubungan Kerja dan Pekerja/Buruh berhak atas:
      a. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      b. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
   5. Dalam hal pengadilan memutuskan perkara pidana sebelum berakhirnya masa 6 (enam) bulan sebagaimana dimaksud angka-1 dan Pekerja/Buruh dinyatakan bersalah maka Pengusaha dapat melakukan Pemutusan Hubungan Kerja dan Pekerja/Buruh berhak atas:
      a. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4); dan
      b. uang pisah jika memenuhi syarat ketentuan Pasal 58;
(13) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf m:
   1. Jika Pengusaha yang melakukan Pemutusan Hubungan Kerja maka Pekerja berhak atas:
      a. uang pesangon sebesar 2 (dua) kali ketentuan Pasal 57 ayat (2);
      b. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
   2. Jika Pekerja yang mengajukan Pemutusan Hubungan Kerja, maka Pekerja berhak atas:
      a. uang pesangon sebesar 2 (dua) kali ketentuan Pasal 57 ayat (2);`,
  },
  {
    pageNumber: 19,
    bookPageRange: 'Hal. 32 – 33',
    title: 'Bab XIII Pasal 59 (14–16), Pasal 60 & Bab XIV Penutup (Pasal 61–62 & Tanda Tangan)',
    sectionLabel: 'BAB XIII–XIV · Penutup & Pengesahan',
    content: `PASAL 59 (Lanjutan — Halaman 32)

      b. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
      c. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
(14) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf n berhak atas:
   a. uang pesangon sebesar 1,75 (satu koma tujuh puluh lima) kali ketentuan Pasal 57 ayat (2);
   b. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
   c. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
(15) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (3) huruf o maka ahli warisnya diberikan sejumlah uang yang perhitungannya sama sebagai berikut:
   a. uang pesangon sebesar 2 (dua) kali ketentuan Pasal 57 ayat (2);
   b. uang penghargaan masa kerja sebesar 1 (satu) kali ketentuan Pasal 57 ayat (3); dan
   c. uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
(16) Pemutusan Hubungan Kerja terjadi karena alasan ketentuan Pasal 56 ayat (4) maka Pekerja berhak:
   a. Uang penggantian hak sesuai ketentuan Pasal 57 ayat (4);
   b. Uang pisah jika memenuhi syarat sebagaimana ketentuan Pasal 58;
Pemutusan Hubungan Kerja karena alasan ketentuan Pasal 56 ayat (4) dilakukan tanpa pemberitahuan lebih dahulu.

PASAL 60
HUTANG-HUTANG PEKERJA

(1) Dalam hal terjadi Pemutusan Hubungan Kerja atau Pekerja mengundurkan diri, maka hutang-hutang Pekerja akan diperhitungkan dengan hak-haknya atau dari sumber dana lainnya atas nama Pekerja tersebut.
(2) Apabila uang hak-haknya atau sumber dana lainnya dari Pekerja tidak cukup untuk menutupi hutang, maka Pemutusan Hubungan Kerja atau pengunduran diri tidak secara otomatis membebaskan Pekerja dari hutang-hutangnya pada perusahaan.

BAB XIV
PENUTUP

PASAL 61
ADDENDUM

Untuk hal-hal yang belum diatur dan/atau hal-hal yang lain yang perlu penyempurnaan yang sifatnya untuk perbaikan maka akan dilakukan addendum seperlunya.

---

Halaman 33

PASAL 62
MASA BERLAKU PERJANJIAN KERJA BERSAMA

(1) Perjanjian Kerja Bersama ini berlaku untuk jangka waktu 2 (dua) tahun sejak ditandatangani oleh para pihak.
(2) Perjanjian Kerja Bersama ditandatangani bersama oleh para pihak di Jakarta pada hari Senin tanggal 27 bulan Mei tahun 2026.

PIHAK – PIHAK YANG MENGADAKAN PERJANJIAN

Pengusaha,
PT. Nulab Pharmaceutical Indonesia
(Cap Perusahaan & Tanda Tangan)
Engkin Jusuf — Direktur

Serikat Pekerja Mandiri,
PT. Nulab Pharmaceutical Indonesia
(Meterai Temp. Rp 10.000, Cap Serikat Pekerja Mandiri & Tanda Tangan)
Agustiana — Ketua`,
  },
  {
    pageNumber: 20,
    bookPageRange: 'Lampiran SK Hal. 1',
    title: 'Keputusan Dirjen PHI & Jamsos Kemnaker RI (Konsiderans Menimbang & Mengingat)',
    sectionLabel: 'SK Kemenaker RI',
    content: `KEMENTERIAN KETENAGAKERJAAN REPUBLIK INDONESIA
KEPUTUSAN DIREKTUR JENDERAL PEMBINAAN HUBUNGAN INDUSTRIAL DAN JAMINAN SOSIAL TENAGA KERJA
NOMOR KEP. 4/HI.00.01/00.0000.260701024/P-1/VII/2026

TENTANG
PERJANJIAN KERJA BERSAMA
ANTARA PT. NULAB PHARMACEUTICAL INDONESIA
DENGAN SERIKAT PEKERJA MANDIRI PT. NULAB PHARMACEUTICAL INDONESIA

DENGAN RAHMAT TUHAN YANG MAHA ESA
DIREKTUR JENDERAL PEMBINAAN HUBUNGAN INDUSTRIAL DAN JAMINAN SOSIAL TENAGA KERJA,

Menimbang:
a. bahwa pembuatan Perjanjian Kerja Bersama dimaksudkan sebagai upaya mewujudkan adanya kepastian hukum bagi pekerja/buruh dan pengusaha dalam pelaksanaan hubungan kerja di perusahaan;
b. bahwa pengaturan syarat-syarat kerja dimaksudkan untuk memperjelas hak dan kewajiban pekerja/buruh dan pengusaha dengan tujuan untuk meningkatkan kegairahan dan ketenangan bekerja, meningkatkan kesejahteraan pekerja/buruh atau serikat pekerja/serikat buruh di perusahaan;
c. bahwa oleh karena pembuatan Perjanjian Kerja Bersama merupakan hasil perundingan yang disepakati oleh pengusaha dan serikat pekerja/serikat buruh, maka Perjanjian Kerja Bersama perlu mendapat pendaftaran dari Direktur Jenderal Pembinaan Hubungan Industrial Dan Jaminan Sosial Tenaga Kerja;
d. bahwa memperhatikan surat permohonan Pendaftaran Perjanjian Kerja Bersama dari Pimpinan Perusahaan PT. Nulab Pharmaceutical Indonesia Nomor: 260701024 tanggal 01 Juli 2026;
e. bahwa berdasarkan pertimbangan sebagaimana dimaksud dalam huruf a, huruf b, huruf c dan huruf d, perlu menetapkan Keputusan Direktur Jenderal Pembinaan Hubungan Industrial Dan Jaminan Sosial Tenaga Kerja;

Mengingat:
1. Undang-Undang Nomor 13 Tahun 2003 tentang Ketenagakerjaan (Lembaran Negara Republik Indonesia Tahun 2003 Nomor 39; Tambahan Lembaran Negara Republik Indonesia Nomor 4279);
2. Undang-Undang Nomor 6 Tahun 2023 tentang Penetapan Peraturan Pemerintah Pengganti Undang-Undang Nomor 2 Tahun 2022 tentang Cipta Kerja menjadi Undang-Undang (Lembaran Negara Republik Indonesia Tahun 2023 Nomor 41; Tambahan Lembaran Negara Republik Indonesia Nomor 6856).`,
  },
  {
    pageNumber: 21,
    bookPageRange: 'Lampiran SK Hal. 2',
    title: 'Keputusan Dirjen PHI & Jamsos Kemnaker RI (Diktum Memutuskan Kesatu s.d. Ketujuh)',
    sectionLabel: 'SK Kemenaker RI',
    content: `MENGINGAT (Lanjutan):
3. Peraturan Menteri Ketenagakerjaan Nomor 28 Tahun 2014 tentang Tata Cara Pembuatan dan Pengesahan Peraturan Perusahaan serta Pembuatan dan Pendaftaran Perjanjian Kerja Bersama (Berita Negara Republik Indonesia Tahun 2014 Nomor 2099);
4. Peraturan Menteri Ketenagakerjaan Republik Indonesia Nomor 20 Tahun 2024 tentang Organisasi dan Tata Kerja Kementerian Ketenagakerjaan (Berita Negara Republik Indonesia Tahun 2024 Nomor 1038);

MEMUTUSKAN

Menetapkan:
KEPUTUSAN DIREKTUR JENDERAL PEMBINAAN HUBUNGAN INDUSTRIAL DAN JAMINAN SOSIAL TENAGA KERJA NOMOR KEP. 4/HI.00.01/00.0000.260701024/P-1/VII/2026 TENTANG PERJANJIAN KERJA BERSAMA ANTARA PT. NULAB PHARMACEUTICAL INDONESIA DENGAN SERIKAT PEKERJA MANDIRI PT. NULAB PHARMACEUTICAL INDONESIA.

KESATU:
Mendaftarkan Perjanjian Kerja Bersama antara:
PT. Nulab Pharmaceutical Indonesia;
d/a. Green Ville Maisonette Blok Fb 5, Kel. Duri Kepa, Kec. Kebon Jeruk, Jakarta Barat;
dengan
Serikat Pekerja Mandiri PT. Nulab Pharmaceutical Indonesia;
yang tercatat pada Dinas Tenaga Kerja dan Transmigrasi Kota Tangerang dengan Nomor Bukti Pencatatan 568.4/2848-HI/2019 tanggal 26 September 2019, dan telah ditandatangani oleh para pihak pada tanggal 27 Mei 2026.

KEDUA:
Perjanjian Kerja Bersama PT. Nulab Pharmaceutical Indonesia dengan Serikat Pekerja Mandiri PT. Nulab Pharmaceutical Indonesia mulai berlaku tanggal 18 Juli 2026 sampai dengan 17 Juli 2028, terdaftar pada Kementerian Ketenagakerjaan Republik Indonesia cq. Direktur Jenderal Pembinaan Hubungan Industrial Dan Jaminan Sosial Tenaga Kerja Nomor 260701024.

KETIGA:
Pengusaha dan serikat pekerja/serikat buruh wajib memberitahukan, menjelaskan, dan memberikan naskah Perjanjian Kerja Bersama kepada seluruh pekerja/buruh.

KEEMPAT:
Dalam masa berlaku Perjanjian Kerja Bersama dilakukan perubahan dan/atau perpanjangan atas kesepakatan para pihak dan selanjutnya wajib didaftarkan pada Kementerian Ketenagakerjaan Republik Indonesia cq. Direktur Jenderal Pembinaan Hubungan Industrial Dan Jaminan Sosial Tenaga Kerja.

KELIMA:
Apabila terdapat ketentuan dalam Perjanjian Kerja Bersama yang bertentangan dengan peraturan perundang-undangan, maka ketentuan tersebut batal demi hukum.

KEENAM:
Apabila terdapat kekeliruan data dan/atau kesalahan dalam Keputusan ini, maka dapat dilakukan pembatalan dan/atau perbaikan sebagaimana mestinya.

KETUJUH:
Surat Keputusan ini disampaikan kepada:
1. PT. Nulab Pharmaceutical Indonesia;
   d/a. Green Ville Maisonette Blok Fb 5, Kel. Duri Kepa, Kec. Kebon Jeruk, Jakarta Barat;
2. Serikat Pekerja Mandiri PT. Nulab Pharmaceutical Indonesia;
   d/a. Jl. Manis Raya Rt. 001/01, Gandasari, Jatiuwung, Kota Tangerang;`,
  },
  {
    pageNumber: 22,
    bookPageRange: 'Lampiran SK & Surat Pengantar',
    title: 'Penetapan SK (19 Juli 2026) & Surat Pendaftaran PKB Kemnaker RI',
    sectionLabel: 'Penetapan & Surat Resmi',
    content: `PENETAPAN KEPUTUSAN (Bagian Kiri)

pada tanggal: 19 Juli 2026
A.N. DIREKTUR JENDERAL,
DIREKTUR HUBUNGAN KERJA DAN PENGUPAHAN
(Tanda Tangan Elektronik / QR Code Resmi)

Tembusan:
1. Direktur Jenderal PHI dan Jamsos;
2. Direktur Jenderal PPK dan K3;
3. Direktur KPPHI, Ditjen PHI dan Jamsos;
4. Satuan Kerja Perangkat Daerah bidang ketenagakerjaan:
   Provinsi: DKI Jakarta; Banten
   Kabupaten/Kota: Kota Adm. Jakarta Barat; Kota Tangerang

---

SURAT PENDAFTARAN PERJANJIAN KERJA BERSAMA (Bagian Kanan)

Tanggal  : 19 Juli 2026
Nomor    : B. 4/HI.00.01/00.0000.260701024/P-1/VII/2026
Sifat    : Biasa
Lampiran : -
Perihal  : Pendaftaran Perjanjian Kerja Bersama

Kepada Yth,
Pimpinan Perusahaan
PT. Nulab Pharmaceutical Indonesia
d/a. GREEN VILLE MAISONETTE BLOK FB 5, Kel. Duri Kepa, Kec. Kebon Jeruk, Jakarta Barat

Memperhatikan Surat Saudara PT. Nulab Pharmaceutical Indonesia Nomor: 260701024 tanggal 01 Juli 2026 perihal Pendaftaran Perjanjian Kerja Bersama (PKB) dan setelah meneliti kelengkapan persyaratan serta materi Perjanjian Kerja Bersama yang Saudara ajukan, maka sesuai Pasal 132 ayat (2) Undang-Undang Ketenagakerjaan No. 13 Tahun 2003 tentang Ketenagakerjaan dan Peraturan Menteri Ketenagakerjaan Nomor 28 Tahun 2014 tentang Tata Cara Pembuatan dan Pengesahan Peraturan Perusahaan Serta Pembuatan dan Pendaftaran Perjanjian Kerja Bersama, dengan ini terlampir disampaikan Surat Keputusan Direktur Jenderal Pembinaan Hubungan Industrial Dan Jaminan Sosial Tenaga Kerja Nomor: Kep. 4/HI.00.01/00.0000.260701024/P-1/VII/2026 tanggal 19 Juli 2026 tentang Perjanjian Kerja Bersama PT. Nulab Pharmaceutical Indonesia dengan Serikat Pekerja Mandiri PT. Nulab Pharmaceutical Indonesia.

Sehubungan dengan hal tersebut, agar Saudara bersama Serikat Pekerja/Buruh wajib memberitahukan isi Perjanjian Kerja Bersama kepada seluruh pekerja/buruh yang ada di perusahaan.

Demikian disampaikan untuk diketahui. Terima kasih.

A.N. DIREKTUR JENDERAL,
DIREKTUR HUBUNGAN KERJA DAN PENGUPAHAN
(Tanda Tangan Elektronik / QR Code Resmi)

Tembusan:
1. Direktur Jenderal PHI dan Jamsos;
2. Direktur Jenderal PPK dan K3;
3. Direktur KPPHI, Ditjen PHI dan Jamsos;`,
  },
  {
    pageNumber: 23,
    bookPageRange: 'Lampiran Akhir & Sampul Belakang',
    title: 'Tembusan Lanjutan & Sampul Belakang Buku PKB 2026–2028',
    sectionLabel: 'Penutup Dokumen',
    content: `4. Satuan Kerja Perangkat Daerah bidang ketenagakerjaan.
   Provinsi: DKI Jakarta; Banten
   Kabupaten/Kota: Kota Adm. Jakarta Barat; Kota Tangerang

[Sampul Belakang Buku Perjanjian Kerja Bersama Tahun 2026–2028]`,
  },
];
