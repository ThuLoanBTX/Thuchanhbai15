/**
 * Bảng 15.1 ghi nhận số liệu thực hành (tối đa 3 lần đo),
 * công cụ tự tính & đối chiếu tốc độ truyền âm v = 2·d·f,
 * giải thích nguyên nhân sai số và nút xuất kết quả PNG / CSV nộp lên Padlet.
 */

import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { TrialRecord, VerificationResult } from '../types/lab';
import {
  calcTrialDistanceMm,
  calcTrialSpeedMs,
  formatViNumber,
} from '../utils/physics';

interface DataTablePanelProps {
  trials: TrialRecord[];
  activeTrialIndex: number;
  onSelectTrial: (idx: number) => void;
  onRecordL1: () => void;
  onRecordL2: () => void;
  onClearTrial: (idx: number) => void;
  pistonMm: number;
  frequency: number;
  studentVInput: string;
  onStudentVInputChange: (val: string) => void;
  studentName: string;
  onStudentNameChange: (val: string) => void;
  studentClass: string;
  onStudentClassChange: (val: string) => void;
  verification: VerificationResult | null;
  verificationError: string | null;
  onVerify: () => void;
  onResetAll: () => void;
  onExportPng: () => void;
  onExportCsv: () => void;
  onDownloadHtml: () => void;
}

export const DataTablePanel: React.FC<DataTablePanelProps> = ({
  trials,
  activeTrialIndex,
  onSelectTrial,
  onRecordL1,
  onRecordL2,
  onClearTrial,
  pistonMm,
  frequency,
  studentVInput,
  onStudentVInputChange,
  studentName,
  onStudentNameChange,
  studentClass,
  onStudentClassChange,
  verification,
  verificationError,
  onVerify,
  onResetAll,
  onExportPng,
  onExportCsv,
  onDownloadHtml,
}) => {
  const validSpeeds = trials
    .map((t) => calcTrialSpeedMs(t))
    .filter((v): v is number => v !== null);
  const avgSpeed =
    validSpeeds.length > 0
      ? validSpeeds.reduce((acc, v) => acc + v, 0) / validSpeeds.length
      : null;

  return (
    <section
      id="bang-so-lieu"
      className="bg-white border border-slate-200 rounded-xl p-4 space-y-4"
    >
      {/* Tiêu đề & Chọn lần đo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Bảng 15.1 — Ghi nhận & Xử lí số liệu thực hành
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Đang chọn Lần đo {activeTrialIndex + 1} · Vị trí hiện tại: l = {pistonMm} mm (f ={' '}
            {frequency} Hz)
          </p>
        </div>

        {/* Bộ chọn nhanh Lần 1 / Lần 2 / Lần 3 */}
        <div
          className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
          role="tablist"
          aria-label="Chọn lần đo"
        >
          {trials.map((t, idx) => (
            <button
              key={t.index}
              type="button"
              role="tab"
              aria-selected={activeTrialIndex === idx}
              onClick={() => onSelectTrial(idx)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTrialIndex === idx
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lần {t.index}
            </button>
          ))}
        </div>
      </div>

      {/* Nút Ghi nhận l1 và Ghi nhận l2 */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onRecordL1}
          className="py-2.5 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
        >
          Ghi nhận l₁ ({pistonMm} mm)
        </button>
        <button
          type="button"
          onClick={onRecordL2}
          className="py-2.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
        >
          Ghi nhận l₂ ({pistonMm} mm)
        </button>
      </div>

      {/* Bảng 15.1 */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <th className="py-2 px-2.5 whitespace-nowrap">Lần đo</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">f (Hz)</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">l₁ (mm)</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">l₂ (mm)</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">d = l₂−l₁ (mm)</th>
              <th className="py-2 px-2 text-center whitespace-nowrap">Xóa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {trials.map((trial, idx) => {
              const d = calcTrialDistanceMm(trial);
              const isSelected = idx === activeTrialIndex;
              const isInvalidOrder = d !== null && d <= 0;

              return (
                <tr
                  key={trial.index}
                  onClick={() => onSelectTrial(idx)}
                  className={`transition-colors cursor-pointer ${
                    isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2 px-2.5 font-sans font-medium text-slate-800 whitespace-nowrap">
                    Lần {trial.index}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-700">{trial.frequency}</td>
                  <td className="py-2 px-2 text-right text-slate-900 font-medium">
                    {trial.l1 !== null ? trial.l1 : '—'}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-900 font-medium">
                    {trial.l2 !== null ? trial.l2 : '—'}
                  </td>
                  <td
                    className={`py-2 px-2 text-right font-semibold ${
                      isInvalidOrder
                        ? 'text-red-600'
                        : d !== null
                          ? 'text-sky-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {d !== null ? d : '—'}
                  </td>
                  <td className="py-2 px-2 text-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClearTrial(idx);
                      }}
                      disabled={trial.l1 === null && trial.l2 === null}
                      className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title={`Xóa số liệu Lần ${trial.index}`}
                      aria-label={`Xóa số liệu Lần ${trial.index}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Gợi ý công thức đổi đơn vị */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
        <span>
          Công thức: <strong className="font-mono text-slate-900">v = 2 · d · f</strong>{' '}
          <span className="text-slate-500">(đổi d từ mm sang m)</span>
        </span>
        {avgSpeed !== null && (
          <span className="font-mono tabular-nums text-slate-500">
            Số lần đo đủ l₁, l₂: {validSpeeds.length}/3
          </span>
        )}
      </div>

      {/* Ô nhập học sinh tự tính & nút Kiểm tra */}
      <div className="space-y-2.5 pt-1 border-t border-slate-100">
        <label
          htmlFor="student-v-input"
          className="block text-xs font-semibold text-slate-800"
        >
          Tốc độ truyền âm bạn tính được từ Bảng 15.1 (m/s):
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              id="student-v-input"
              type="text"
              inputMode="decimal"
              value={studentVInput}
              onChange={(e) => onStudentVInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onVerify();
              }}
              placeholder="Ví dụ: 346,4"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-12 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
              m/s
            </span>
          </div>
          <button
            type="button"
            onClick={onVerify}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Kiểm tra & Đối chiếu kết quả
          </button>
        </div>

        {/* Thông báo lỗi nhập liệu */}
        {verificationError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {verificationError}
          </p>
        )}

        {/* Kết quả đối chiếu & phân tích sai số */}
        {verification && (
          <div
            className={`rounded-lg border p-3.5 space-y-2.5 text-xs ${
              verification.status === 'excellent'
                ? 'bg-emerald-50/60 border-emerald-200 text-slate-800'
                : verification.status === 'acceptable'
                  ? 'bg-amber-50/70 border-amber-200 text-slate-800'
                  : 'bg-red-50/70 border-red-200 text-slate-800'
            }`}
          >
            <div className="flex items-start gap-2">
              {verification.status === 'excellent' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : verification.status === 'acceptable' ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <div className="font-semibold text-slate-900">{verification.headline}</div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 font-mono tabular-nums">
              <div className="bg-white/80 border border-slate-200/80 rounded-md p-2">
                <div className="text-[10px] font-sans text-slate-500">Bạn tính</div>
                <div className="text-sm font-bold text-slate-900">
                  {formatViNumber(verification.studentV, 1)}{' '}
                  <span className="text-[10px] font-normal text-slate-500">m/s</span>
                </div>
              </div>
              <div className="bg-white/80 border border-slate-200/80 rounded-md p-2">
                <div className="text-[10px] font-sans text-slate-500">Chuẩn mô phỏng</div>
                <div className="text-sm font-bold text-sky-700">
                  {formatViNumber(verification.theoreticalV, 1)}{' '}
                  <span className="text-[10px] font-normal text-slate-500">m/s</span>
                </div>
              </div>
              <div className="bg-white/80 border border-slate-200/80 rounded-md p-2">
                <div className="text-[10px] font-sans text-slate-500">Sai lệch</div>
                <div
                  className={`text-sm font-bold ${
                    verification.deviationPercent <= 1.5
                      ? 'text-emerald-700'
                      : verification.deviationPercent <= 4
                        ? 'text-amber-700'
                        : 'text-red-700'
                  }`}
                >
                  {formatViNumber(verification.deviationPercent, 2)}%
                </div>
              </div>
            </div>

            <div className="space-y-1 text-slate-700 leading-relaxed">
              {verification.diagnostics.map((msg, i) => (
                <p key={i}>• {msg}</p>
              ))}
            </div>

            <details className="pt-1 border-t border-slate-200/70">
              <summary className="cursor-pointer font-semibold text-slate-800 hover:text-sky-700">
                Giải thích nguyên nhân sai số thực nghiệm
              </summary>
              <ul className="mt-1.5 space-y-1 text-slate-600 leading-relaxed">
                {verification.errorSources.map((src, i) => (
                  <li key={i}>— {src}</li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </div>

      {/* Thông tin học sinh (tùy chọn cho phiếu PNG nộp Padlet) & Nút Xuất / Đặt lại */}
      <div className="pt-3 border-t border-slate-100 space-y-2.5">
        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={studentName}
            onChange={(e) => onStudentNameChange(e.target.value)}
            placeholder="Họ tên học sinh (tùy chọn)"
            className="col-span-2 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:border-sky-600 focus:outline-none"
          />
          <input
            type="text"
            value={studentClass}
            onChange={(e) => onStudentClassChange(e.target.value)}
            placeholder="Lớp (VD: 11A1)"
            className="rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:border-sky-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportPng}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-sky-600" />
            Xuất ảnh PNG
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Xuất file CSV
          </button>
          <button
            type="button"
            onClick={onDownloadHtml}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 text-sky-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-sky-700" />
            Tải 1 file HTML
          </button>
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50/60 hover:bg-red-100/70 text-red-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại
          </button>
        </div>
      </div>
    </section>
  );
};
