import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../lib/api';

type VerificationResponse = Awaited<ReturnType<typeof api.verifyKtaQr>>;

interface ScanHistoryEntry extends VerificationResponse {
  id: string;
  rawInput: string;
}

export const KtaQrScannerPanel: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const verifyingRef = useRef(false);
  const lastScannedRef = useRef<{ payload: string; ts: number }>({ payload: '', ts: 0 });

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [result, setResult] = useState<VerificationResponse | null>(null);
  const [history, setHistory] = useState<ScanHistoryEntry[]>([]);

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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const verifyPayload = useCallback(async (rawPayload: string) => {
    const trimmed = rawPayload.trim();
    if (!trimmed || verifyingRef.current) return;
    verifyingRef.current = true;
    setVerifying(true);
    setCameraError('');
    try {
      const res = await api.verifyKtaQr(trimmed);
      if (!mountedRef.current) return;
      setResult(res);
      setHistory((prev) => [
        { ...res, id: `scan-${Date.now()}`, rawInput: trimmed },
        ...prev.slice(0, 7),
      ]);
    } catch (err) {
      if (mountedRef.current) {
        setCameraError(err instanceof Error ? err.message : 'Gagal memverifikasi KTA.');
      }
    } finally {
      verifyingRef.current = false;
      if (mountedRef.current) {
        setVerifying(false);
      }
    }
  }, []);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!mountedRef.current || !video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0 && !verifyingRef.current) {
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
            verifyPayload(decoded.data);
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrame);
  }, [verifyPayload]);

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
      rafRef.current = requestAnimationFrame(scanFrame);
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
          verifyPayload(decoded.data);
        } else {
          setCameraError('QR Code tidak terbaca pada gambar tersebut. Pastikan gambar tajam dan tidak terpotong.');
        }
      }
      URL.revokeObjectURL(objectUrl);
    };
    img.onerror = () => {
      setCameraError('Gagal membaca file gambar.');
      URL.revokeObjectURL(objectUrl);
    };
    img.src = objectUrl;
    e.target.value = '';
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    verifyPayload(manualInput);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Camera Viewport + Upload/Manual Fallback */}
      <div className="lg:col-span-6 space-y-4">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ScanLine className="h-4 w-4 text-blue-900" />
              <h2 className="text-sm font-bold text-slate-900">Pemindai Kamera Real-Time</h2>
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
                  {verifying ? 'MEMVERIFIKASI KARTU...' : 'PEMINDAIAN QR AKTIF'}
                </div>
                <div className="relative h-52 w-52 rounded-xl border-2 border-emerald-400 bg-emerald-500/10 shadow-[0_0_0_9999px_rgba(2,6,23,0.52)]">
                  <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-emerald-400" />
                  <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-emerald-400" />
                  <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-emerald-400" />
                  <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_10px_rgba(52,211,153,0.9)] animate-pulse" />
                </div>
                <p className="mt-3 rounded-md border border-emerald-500/30 bg-slate-950/85 px-3 py-1 text-xs font-medium text-emerald-200">
                  {verifying ? 'Memverifikasi ke server...' : 'Posisikan QR Code KTA anggota di dalam bingkai hijau'}
                </p>
              </div>
            ) : (
              <div className="p-6 text-center text-slate-300">
                <Camera className="mx-auto h-10 w-10 text-slate-500" />
                <p className="mt-3 text-sm font-semibold text-white">Kamera Pemindai Siap Diaktifkan</p>
                <p className="mt-1 max-w-xs mx-auto text-xs text-slate-400">
                  Klik &ldquo;Aktifkan Kamera&rdquo; untuk memindai QR Code pada KTA Digital maupun PDF cetak secara real-time.
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="border-t border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {cameraError}
            </div>
          )}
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

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Masukkan No. KTA (mis. SPM-FRM-0001) atau payload QR..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
            />
            <button
              type="submit"
              disabled={verifying || !manualInput.trim()}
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
          <h2 className="text-sm font-bold text-slate-900">Hasil Verifikasi Keaslian KTA</h2>

          {!result ? (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
              <ShieldCheck className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-xs font-semibold text-slate-700">Belum Ada KTA yang Dipindai</p>
              <p className="mt-1 text-xs text-slate-500">
                Data keanggotaan, departemen, status iuran, dan validitas kode sertifikat akan tampil otomatis di sini.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div
                className={`flex items-start gap-3 rounded-lg border p-4 ${
                  result.valid
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {result.valid ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                )}
                <div>
                  <p className="text-xs font-bold tracking-wide">{result.statusLabel}</p>
                  <p className="mt-0.5 text-xs leading-relaxed">{result.reason}</p>
                  <p className="mt-1 font-mono text-[11px] opacity-80">
                    Waktu cek: {result.verifiedAt} · Kode: {result.certificateCode}
                  </p>
                </div>
              </div>

              {result.member && (
                <dl className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-xs">
                  <div>
                    <dt className="text-slate-500">Nama Anggota</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">{result.member.name}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Nomor KTA</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-blue-900">{result.member.memberId}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">NIK Karyawan</dt>
                    <dd className="mt-0.5 font-mono text-slate-800">{result.member.nik}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Departemen</dt>
                    <dd className="mt-0.5 font-semibold text-slate-800">{result.member.departmentName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Jabatan & Shift</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {result.member.positionTitle} · {result.member.shift}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Status Iuran & Bergabung</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {result.member.latestDuesStatus} · {result.member.joinDate}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          )}
        </div>

        {/* Session Scan History */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Riwayat Pemindaian Sesi Ini</h3>
          {history.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">Belum ada riwayat verifikasi pada sesi ini.</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {history.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item.member ? `${item.member.name} (${item.member.memberId})` : item.rawInput}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">{item.verifiedAt}</p>
                  </div>
                  <span
                    className={`font-semibold ${
                      item.valid ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {item.statusLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
