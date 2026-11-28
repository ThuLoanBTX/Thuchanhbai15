/**
 * Bảng điều khiển thông số thí nghiệm Bài 15:
 * - Bật/Tắt máy phát tần số dạng sin & nút Tắt tiếng/Bật tiếng nhanh
 * - Điều chỉnh tần số f (200 – 1000 Hz, bước 1 Hz / 10 Hz)
 * - Tinh chỉnh chiều dài cột khí l (0 – 660 mm, bước 1 mm / 10 mm)
 * - Điều chỉnh nhiệt độ không khí T (15 – 40 °C)
 * - Bật/Tắt chế độ "Mô phỏng sai số thực tế (±0,5%)" & "Hiển thị gợi ý vị trí cộng hưởng"
 */

import React from 'react';
import { Power, Volume2, VolumeX, Eye, EyeOff, Activity } from 'lucide-react';
import {
  FREQ_MAX,
  FREQ_MIN,
  TEMP_MAX,
  TEMP_MIN,
  TUBE_MAX_SCALE_MM,
  calcResonancePositions,
  calcTheoreticalSpeed,
  formatViNumber,
} from '../utils/physics';

interface ControlPanelProps {
  isPowerOn: boolean;
  onTogglePower: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  frequency: number;
  onFrequencyChange: (f: number) => void;
  pistonMm: number;
  onPistonChange: (mm: number) => void;
  temperature: number;
  onTemperatureChange: (t: number) => void;
  realisticError: boolean;
  onToggleRealisticError: () => void;
  showHints: boolean;
  onToggleShowHints: () => void;
  effectiveSpeed: number;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  isPowerOn,
  onTogglePower,
  isMuted,
  onToggleMute,
  frequency,
  onFrequencyChange,
  pistonMm,
  onPistonChange,
  temperature,
  onTemperatureChange,
  realisticError,
  onToggleRealisticError,
  showHints,
  onToggleShowHints,
  effectiveSpeed,
}) => {
  const stepFreq = (delta: number) => {
    onFrequencyChange(Math.max(FREQ_MIN, Math.min(FREQ_MAX, frequency + delta)));
  };

  const stepPiston = (delta: number) => {
    onPistonChange(Math.max(0, Math.min(TUBE_MAX_SCALE_MM, pistonMm + delta)));
  };

  const resonances = calcResonancePositions(effectiveSpeed, frequency);
  const vTheory = calcTheoreticalSpeed(temperature);

  return (
    <section
      id="dieu-khien"
      className="bg-white border border-slate-200 rounded-xl p-4 space-y-4"
    >
      {/* Hàng nút nguồn máy phát & Tắt tiếng nhanh */}
      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onTogglePower}
          className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
            isPowerOn
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-slate-900 hover:bg-slate-800 text-white'
          }`}
        >
          <Power className="w-4 h-4 shrink-0" />
          {isPowerOn ? 'Máy phát: Đang bật' : 'Bật máy phát tần số'}
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            isMuted
              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
          title="Tắt tiếng / Bật tiếng nhanh để tránh ồn trong lớp học"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 shrink-0" />
              Đã tắt tiếng
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 shrink-0 text-sky-600" />
              Bật tiếng
            </>
          )}
        </button>
      </div>

      {/* 1. Điều khiển tần số f (200 - 1000 Hz) */}
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="freq-slider" className="text-xs font-semibold text-slate-800">
            Tần số nguồn âm (f)
          </label>
          <div className="font-mono tabular-nums">
            <span className="text-base font-bold text-sky-700">{frequency}</span>
            <span className="text-xs text-slate-500 ml-1">Hz</span>
          </div>
        </div>

        <input
          id="freq-slider"
          type="range"
          min={FREQ_MIN}
          max={FREQ_MAX}
          step={1}
          value={frequency}
          onChange={(e) => onFrequencyChange(Number(e.target.value))}
          className="w-full lab-slider"
        />

        <div className="grid grid-cols-4 gap-1.5">
          {[-10, -1, 1, 10].map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => stepFreq(delta)}
              className="py-1.5 px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-xs font-mono font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              {delta > 0 ? `+${delta} Hz` : `${delta} Hz`}
            </button>
          ))}
        </div>

        {resonances.length < 2 && (
          <p className="text-[11.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
            Lưu ý: Ở tần số f = {frequency} Hz, vị trí cộng hưởng thứ 2 vượt quá chiều dài ống 660
            mm. Hãy tăng f ≥ 410 Hz để đo được cả l₁ và l₂.
          </p>
        )}
      </div>

      {/* 2. Tinh chỉnh chiều dài cột khí l (0 - 660 mm) */}
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="piston-slider" className="text-xs font-semibold text-slate-800">
            Chiều dài cột khí — Vị trí pít-tông (l)
          </label>
          <div className="font-mono tabular-nums">
            <span className="text-base font-bold text-red-600">{pistonMm}</span>
            <span className="text-xs text-slate-500 ml-1">mm</span>
          </div>
        </div>

        <input
          id="piston-slider"
          type="range"
          min={0}
          max={TUBE_MAX_SCALE_MM}
          step={1}
          value={pistonMm}
          onChange={(e) => onPistonChange(Number(e.target.value))}
          className="w-full lab-slider slider-crimson"
        />

        <div className="grid grid-cols-4 gap-1.5">
          {[-10, -1, 1, 10].map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => stepPiston(delta)}
              className="py-1.5 px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-xs font-mono font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              {delta > 0 ? `+${delta} mm` : `${delta} mm`}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Điều chỉnh nhiệt độ không khí T (15 - 40 °C) */}
      <div className="space-y-1.5 pt-2 border-t border-slate-100">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="temp-slider" className="text-xs font-semibold text-slate-800">
            Nhiệt độ không khí (T)
          </label>
          <div className="font-mono tabular-nums">
            <span className="text-base font-bold text-amber-700">
              {formatViNumber(temperature, 1)}
            </span>
            <span className="text-xs text-slate-500 ml-1">°C</span>
          </div>
        </div>

        <input
          id="temp-slider"
          type="range"
          min={TEMP_MIN}
          max={TEMP_MAX}
          step={0.5}
          value={temperature}
          onChange={(e) => onTemperatureChange(Number(e.target.value))}
          className="w-full lab-slider slider-amber"
        />

        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
          <span>15 °C</span>
          <span>
            v = 331,4 + 0,6·T ={' '}
            <strong className="text-slate-700">{formatViNumber(vTheory, 1)} m/s</strong>
          </span>
          <span>40 °C</span>
        </div>
      </div>

      {/* 4. Các chế độ mô phỏng cho giáo viên & học sinh */}
      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onToggleRealisticError}
          aria-pressed={realisticError}
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
            realisticError
              ? 'border-sky-300 bg-sky-50 text-sky-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Activity className="w-3.5 h-3.5 shrink-0 text-sky-600" />
            <span className="truncate">Sai số thực tế (±0,5%)</span>
          </span>
          <span className="font-mono text-[11px] font-semibold shrink-0">
            {realisticError ? 'BẬT' : 'TẮT'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleShowHints}
          aria-pressed={showHints}
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
            showHints
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            {showHints ? (
              <Eye className="w-3.5 h-3.5 shrink-0 text-amber-600" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            )}
            <span className="truncate">Gợi ý cộng hưởng</span>
          </span>
          <span className="font-mono text-[11px] font-semibold shrink-0">
            {showHints ? 'HIỆN' : 'ẨN'}
          </span>
        </button>
      </div>
    </section>
  );
};
