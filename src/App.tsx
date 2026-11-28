/**
 * Ứng dụng mô phỏng thí nghiệm ảo Vật lí 11 (Kết nối tri thức với cuộc sống)
 * Bài 15: Thực hành đo tốc độ truyền âm trong không khí
 *
 * Bố cục 2 cột đáp ứng mượt trên máy tính và điện thoại:
 * - Cột trái (~60%): Khu vực mô phỏng trực quan bộ thí nghiệm HTML5 Canvas + Kính lúp đọc vạch chia
 * - Cột phải (~40%): Đồng hồ dB & Dao động kí + Bảng điều khiển + Bảng 15.1 đối chiếu kết quả
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, X, Download, Copy, Check, Share2, FileSpreadsheet } from 'lucide-react';
import { ApparatusCanvas } from './components/ApparatusCanvas';
import { ControlPanel } from './components/ControlPanel';
import { DataTablePanel } from './components/DataTablePanel';
import { OscilloscopeAndMeter } from './components/OscilloscopeAndMeter';
import { PracticeGuidePanel } from './components/PracticeGuidePanel';
import type { TrialRecord, VerificationResult, WaveVisualMode } from './types/lab';
import { AcousticAudioEngine } from './utils/audioEngine';
import { downloadStandaloneHtml, exportReportCsv, exportReportPng } from './utils/exportLab';
import {
  FREQ_DEFAULT,
  TEMP_DEFAULT,
  TUBE_MAX_SCALE_MM,
  calcAcousticResponse,
  calcEffectiveSpeed,
  calcResonancePositions,
  calcWavelengthMm,
  formatViNumber,
  verifyStudentResult,
} from './utils/physics';

function createInitialTrials(): TrialRecord[] {
  return [
    { index: 1, frequency: FREQ_DEFAULT, temperature: TEMP_DEFAULT, l1: null, l2: null },
    { index: 2, frequency: FREQ_DEFAULT, temperature: TEMP_DEFAULT, l1: null, l2: null },
    { index: 3, frequency: FREQ_DEFAULT, temperature: TEMP_DEFAULT, l1: null, l2: null },
  ];
}

export default function App() {
  // Trạng thái nguồn âm và thông số môi trường (mặc định bật sẵn nguồn để quan sát sóng dừng ngay, tắt tiếng để tránh ồn)
  const [isPowerOn, setIsPowerOn] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [frequency, setFrequency] = useState<number>(FREQ_DEFAULT);
  const [temperature, setTemperature] = useState<number>(TEMP_DEFAULT);
  const [pistonMm, setPistonMm] = useState<number>(110);

  // Chế độ mô phỏng & hiển thị
  const [realisticError, setRealisticError] = useState<boolean>(false);
  const [errorFactor, setErrorFactor] = useState<number>(0);
  const [dbJitter, setDbJitter] = useState<number>(0);
  const [showHints, setShowHints] = useState<boolean>(false);
  const [visualMode, setVisualMode] = useState<WaveVisualMode>('both');
  const [isGuideExpanded, setIsGuideExpanded] = useState<boolean>(true);
  const [hasExported, setHasExported] = useState<boolean>(false);
  const [showShareModal, setShowShareModal] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [htmlDownloadStatus, setHtmlDownloadStatus] = useState<string | null>(null);

  // Giữ đỉnh dB cao nhất giúp học sinh tìm chính xác vị trí cộng hưởng
  const [peakDb, setPeakDb] = useState<number>(36.0);

  // Dữ liệu Bảng 15.1 & Đối chiếu kết quả học sinh
  const [trials, setTrials] = useState<TrialRecord[]>(createInitialTrials);
  const [activeTrialIndex, setActiveTrialIndex] = useState<number>(0);
  const [studentVInput, setStudentVInput] = useState<string>('');
  const [studentName, setStudentName] = useState<string>('');
  const [studentClass, setStudentClass] = useState<string>('');
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const apparatusCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioEngineRef = useRef<AcousticAudioEngine | null>(null);

  // Tính tốc độ truyền âm hiệu dụng (có thể kèm nhiễu ngẫu nhiên ±0,5%)
  const effectiveSpeed = useMemo(
    () => calcEffectiveSpeed(temperature, realisticError, errorFactor),
    [temperature, realisticError, errorFactor]
  );

  // Tính đáp ứng cộng hưởng tại chiều dài cột khí hiện tại
  const baseResponse = useMemo(
    () => calcAcousticResponse(pistonMm, effectiveSpeed, frequency, isPowerOn),
    [pistonMm, effectiveSpeed, frequency, isPowerOn]
  );

  const liveResponse = useMemo(
    () => ({
      ...baseResponse,
      db: Math.max(35, baseResponse.db + (realisticError ? dbJitter : 0)),
    }),
    [baseResponse, realisticError, dbJitter]
  );

  // Tạo dao động nhiễu nhẹ trên đồng hồ dB khi bật chế độ "Mô phỏng sai số thực tế"
  useEffect(() => {
    if (!realisticError) {
      setDbJitter(0);
      return;
    }
    const timer = window.setInterval(() => {
      setDbJitter((Math.random() - 0.5) * 0.45);
    }, 240);
    return () => window.clearInterval(timer);
  }, [realisticError]);

  // Cập nhật đỉnh dB
  useEffect(() => {
    if (!isPowerOn) {
      setPeakDb(36.0);
      return;
    }
    setPeakDb((prev) => (liveResponse.db > prev ? liveResponse.db : prev));
  }, [isPowerOn, liveResponse.db]);

  // Đồng bộ bộ phát âm thanh Web Audio API
  useEffect(() => {
    if (!audioEngineRef.current) {
      audioEngineRef.current = new AcousticAudioEngine();
    }
    audioEngineRef.current.update({
      isPowerOn,
      isMuted,
      frequency,
      resonanceGain: baseResponse.gain,
    });
  }, [isPowerOn, isMuted, frequency, baseResponse.gain]);

  // Dọn dẹp Web Audio API khi thoát ứng dụng
  useEffect(() => {
    return () => {
      audioEngineRef.current?.dispose();
    };
  }, []);

  // Hỗ trợ phím mũi tên Lên/Xuống để tinh chỉnh pít-tông từng 1 mm (Shift để bước 10 mm)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        setPistonMm((prev) =>
          Math.max(0, Math.min(TUBE_MAX_SCALE_MM, prev + (e.key === 'ArrowUp' ? step : -step)))
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleRealisticError = () => {
    setRealisticError((prev) => {
      const next = !prev;
      if (next) {
        // Nhiễu ngẫu nhiên trong khoảng [-0,5%, +0,5%]
        setErrorFactor((Math.random() * 2 - 1) * 0.005);
      } else {
        setErrorFactor(0);
      }
      return next;
    });
  };

  const handleFrequencyChange = (nextF: number) => {
    setFrequency(nextF);
    setPeakDb(36.0);
  };

  const handleTemperatureChange = (nextT: number) => {
    setTemperature(nextT);
    setPeakDb(36.0);
  };

  // Ghi nhận l1 vào dòng đang chọn trong Bảng 15.1
  const handleRecordL1 = () => {
    setTrials((prev) =>
      prev.map((row, idx) =>
        idx === activeTrialIndex
          ? { ...row, frequency, temperature, l1: pistonMm }
          : row
      )
    );
    setVerification(null);
    setVerificationError(null);
  };

  // Ghi nhận l2 vào dòng đang chọn trong Bảng 15.1
  const handleRecordL2 = () => {
    setTrials((prev) =>
      prev.map((row, idx) =>
        idx === activeTrialIndex
          ? { ...row, frequency, temperature, l2: pistonMm }
          : row
      )
    );
    setVerification(null);
    setVerificationError(null);
  };

  const handleClearTrial = (idx: number) => {
    setTrials((prev) =>
      prev.map((row, i) =>
        i === idx
          ? { ...row, frequency, temperature, l1: null, l2: null }
          : row
      )
    );
    setVerification(null);
    setVerificationError(null);
  };

  // Kiểm tra & đối chiếu kết quả v học sinh tự tính
  const handleVerify = () => {
    const res = verifyStudentResult(
      studentVInput,
      trials,
      temperature,
      effectiveSpeed,
      realisticError
    );
    if (res.error) {
      setVerification(null);
      setVerificationError(res.error);
    } else if (res.result) {
      setVerificationError(null);
      setVerification(res.result);
    }
  };

  // Đặt lại toàn bộ thí nghiệm về trạng thái ban đầu
  const handleResetAll = () => {
    setIsPowerOn(true);
    setFrequency(FREQ_DEFAULT);
    setTemperature(TEMP_DEFAULT);
    setPistonMm(110);
    setPeakDb(36.0);
    setTrials(createInitialTrials());
    setActiveTrialIndex(0);
    setStudentVInput('');
    setVerification(null);
    setVerificationError(null);
    setHasExported(false);
  };

  const exportPayload = {
    studentName,
    studentClass,
    frequency,
    temperature,
    pistonMm,
    trials,
    studentVInput,
    verification,
    realisticError,
  };

  const handleExportPng = () => {
    exportReportPng(apparatusCanvasRef.current, exportPayload);
    setHasExported(true);
  };

  const handleExportCsv = () => {
    exportReportCsv(exportPayload);
    setHasExported(true);
  };

  const handleJumpToGuide = () => {
    setIsGuideExpanded(true);
    window.setTimeout(() => {
      document.getElementById('huong-dan-thuc-hanh')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 30);
  };

  const handleDownloadHtml = async () => {
    try {
      setHtmlDownloadStatus(null);
      await downloadStandaloneHtml();
      setHtmlDownloadStatus('Đã tải xuống file Bai15_DoTocDoTruyenAm.html!');
    } catch {
      setHtmlDownloadStatus('Không thể tải file HTML. Vui lòng thử lại.');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const lambdaMm = calcWavelengthMm(effectiveSpeed, frequency);
  const resonanceList = calcResonancePositions(effectiveSpeed, frequency);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Thanh điều hướng trên cùng: 3 vùng gọn gàng, 1 dòng duy nhất */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#mo-phong"
            className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Vật lí 11 · Bài 15: Đo tốc độ truyền âm
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#mo-phong"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Mô phỏng
            </a>
            <a
              href="#dieu-khien"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Điều khiển
            </a>
            <a
              href="#bang-so-lieu"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Bảng 15.1
            </a>
            <button
              type="button"
              onClick={handleJumpToGuide}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Hướng dẫn
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              Tải về &amp; Chia sẻ
            </button>
          </div>
        </div>
      </header>

      {/* Nội dung chính 2 cột: Trái ~60% (7/12) bộ thí nghiệm, Phải ~40% (5/12) điều khiển & Bảng 15.1 */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 sm:py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* CỘT TRÁI (60%): Khu vực mô phỏng trực quan bộ thí nghiệm & Bảng hướng dẫn */}
          <div id="mo-phong" className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-3">
              {/* Thanh công cụ chế độ hiển thị sóng dừng & nút tắt tiếng nhanh */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    Bộ thí nghiệm ống cộng hưởng cột khí
                  </h1>
                  <p className="text-xs text-slate-500">
                    Kết nối tri thức với cuộc sống · Ống thủy tinh hữu cơ 670 mm (thước 0 – 660 mm)
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Chuyển kiểu biểu diễn sóng dừng */}
                  <div
                    className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
                    role="group"
                    aria-label="Chế độ hiển thị sóng dừng"
                  >
                    {(
                      [
                        { id: 'both', label: 'Cả hai' },
                        { id: 'envelope', label: 'Đường bao' },
                        { id: 'particles', label: 'Hạt khí' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVisualMode(opt.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          visualMode === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Nút tắt tiếng nhanh ngay cạnh mô phỏng */}
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                      isMuted
                        ? 'border-amber-300 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                    }`}
                    title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh nhanh'}
                    aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh nhanh'}
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-sky-600" />
                    )}
                  </button>
                </div>
              </div>

              {/* Canvas HTML5 vẽ toàn bộ thiết bị & kính lúp */}
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                <ApparatusCanvas
                  canvasRef={apparatusCanvasRef}
                  pistonMm={pistonMm}
                  onPistonChange={setPistonMm}
                  frequency={frequency}
                  onFrequencyStep={(delta) =>
                    handleFrequencyChange(Math.max(200, Math.min(1000, frequency + delta)))
                  }
                  temperature={temperature}
                  effectiveSpeed={effectiveSpeed}
                  isPowerOn={isPowerOn}
                  onTogglePower={() => setIsPowerOn((p) => !p)}
                  response={liveResponse}
                  showHints={showHints}
                  visualMode={visualMode}
                />
              </div>

              {/* Thông số tóm tắt gọn gàng dạng văn bản không đóng khung pill */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span>l = {pistonMm} mm</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>f = {frequency} Hz</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>T = {formatViNumber(temperature, 1)} °C</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>λ ≈ {Math.round(lambdaMm)} mm</span>
                </div>
                <div className="font-sans text-slate-500">
                  {showHints
                    ? `Gợi ý cộng hưởng: ${resonanceList.map((r, i) => `l${i + 1}≈${Math.round(r)}mm`).join(', ')}`
                    : 'Dùng phím ↑/↓ để chỉnh ±1 mm (Shift + ↑/↓ để chỉnh ±10 mm)'}
                </div>
              </div>
            </div>

            {/* Bảng hướng dẫn học sinh thực hiện các bước thực hành ngay dưới bộ thí nghiệm */}
            <PracticeGuidePanel
              isPowerOn={isPowerOn}
              trials={trials}
              verification={verification}
              hasExported={hasExported}
              isExpanded={isGuideExpanded}
              onToggleExpand={() => setIsGuideExpanded((v) => !v)}
            />
          </div>

          {/* CỘT PHẢI (40%): Đồng hồ dB, Bảng điều khiển & Bảng 15.1 */}
          <div className="lg:col-span-5 space-y-4">
            <OscilloscopeAndMeter
              isPowerOn={isPowerOn}
              frequency={frequency}
              response={liveResponse}
              realisticError={realisticError}
              peakDb={peakDb}
              onResetPeak={() => setPeakDb(liveResponse.db)}
            />

            <ControlPanel
              isPowerOn={isPowerOn}
              onTogglePower={() => setIsPowerOn((p) => !p)}
              isMuted={isMuted}
              onToggleMute={() => setIsMuted((m) => !m)}
              frequency={frequency}
              onFrequencyChange={handleFrequencyChange}
              pistonMm={pistonMm}
              onPistonChange={setPistonMm}
              temperature={temperature}
              onTemperatureChange={handleTemperatureChange}
              realisticError={realisticError}
              onToggleRealisticError={handleToggleRealisticError}
              showHints={showHints}
              onToggleShowHints={() => setShowHints((h) => !h)}
              effectiveSpeed={effectiveSpeed}
            />

            <DataTablePanel
              trials={trials}
              activeTrialIndex={activeTrialIndex}
              onSelectTrial={setActiveTrialIndex}
              onRecordL1={handleRecordL1}
              onRecordL2={handleRecordL2}
              onClearTrial={handleClearTrial}
              pistonMm={pistonMm}
              frequency={frequency}
              studentVInput={studentVInput}
              onStudentVInputChange={setStudentVInput}
              studentName={studentName}
              onStudentNameChange={setStudentName}
              studentClass={studentClass}
              onStudentClassChange={setStudentClass}
              verification={verification}
              verificationError={verificationError}
              onVerify={handleVerify}
              onResetAll={handleResetAll}
              onExportPng={handleExportPng}
              onExportCsv={handleExportCsv}
              onDownloadHtml={handleDownloadHtml}
            />
          </div>
        </div>
      </main>

      {/* Chân trang gọn gàng */}
      <footer className="border-t border-slate-200 bg-white mt-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Mô phỏng Thực hành Vật lí 11 (Kết nối tri thức) · Bài 15: Đo tốc độ truyền âm trong
            không khí
          </span>
          <button
            type="button"
            onClick={handleJumpToGuide}
            className="text-sky-700 hover:text-sky-900 font-medium cursor-pointer"
          >
            Xem bảng hướng dẫn thực hành
          </button>
        </div>
      </footer>

      {/* Cửa sổ Tải file Web (.html) & Chia sẻ link cho giáo viên/học sinh */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-title"
          onClick={() => setShowShareModal(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-5 space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="share-title" className="text-base font-bold text-slate-900">
                  Tải về &amp; Chia sẻ thí nghiệm ảo
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tải 1 file HTML duy nhất để chạy trên mọi thiết bị hoặc sao chép link chia sẻ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Đóng cửa sổ tải về"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cách 1: Tải file HTML độc lập */}
            <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3.5 space-y-2.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  1. Tải về 1 file Web HTML duy nhất (.html)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Gồm trọn bộ giao diện, Canvas sóng dừng, Web Audio API và Bảng 15.1. Giáo viên có
                  thể mở trực tiếp bằng Chrome/Edge/Safari (kể cả khi mất mạng) hoặc gửi qua Zalo,
                  Google Drive, LMS cho học sinh.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Tải file Bai15_DoTocDoTruyenAm.html
              </button>
              {htmlDownloadStatus && (
                <p className="text-xs font-medium text-emerald-700">{htmlDownloadStatus}</p>
              )}
            </div>

            {/* Cách 2: Sao chép link web */}
            <div className="rounded-lg border border-slate-200 p-3.5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">
                2. Sao chép đường dẫn trang web hiện tại
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={typeof window !== 'undefined' ? window.location.href : ''}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-mono text-slate-700"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Đã chép
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Sao chép
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11.5px] text-slate-500 leading-relaxed">
                Gửi đường dẫn này lên Padlet, Zalo hoặc hệ thống học tập của lớp để học sinh mở
                trực tiếp trên máy tính và điện thoại, hoặc tải file{' '}
                <span className="font-mono">.html</span> ở mục 1 để sử dụng ngoại tuyến.
              </p>
            </div>

            {/* Cách 3: Xuất báo cáo thực hành */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-600 font-medium">Xuất phiếu kết quả Bảng 15.1:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600" />
                  Ảnh PNG
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  File CSV
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
