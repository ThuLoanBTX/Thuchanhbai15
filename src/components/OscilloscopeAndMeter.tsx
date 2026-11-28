/**
 * Đồng hồ đo mức cường độ âm (Decibel Meter) thời gian thực
 * và Dao động kí hiển thị đồ thị sóng sin thu được tại miệng dưới ống.
 */

import React, { useEffect, useRef } from 'react';
import type { AcousticResponse } from '../types/lab';
import { FREQ_MAX, FREQ_MIN, formatViNumber } from '../utils/physics';

interface OscilloscopeAndMeterProps {
  isPowerOn: boolean;
  frequency: number;
  response: AcousticResponse;
  realisticError: boolean;
  peakDb: number;
  onResetPeak: () => void;
}

export const OscilloscopeAndMeter: React.FC<OscilloscopeAndMeterProps> = ({
  isPowerOn,
  frequency,
  response,
  realisticError,
  peakDb,
  onResetPeak,
}) => {
  const scopeRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ isPowerOn, frequency, response, realisticError });
  stateRef.current = { isPowerOn, frequency, response, realisticError };

  // Vẽ đồ thị sóng sin thời gian thực trên Canvas dao động kí
  useEffect(() => {
    const canvas = scopeRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let phase = 0;
    let lastTime = performance.now();

    const drawScope = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = 440;
      const H = 112;

      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Nền tối chuẩn màn hình dao động kí phòng thí nghiệm
      ctx.fillStyle = '#0B1320';
      ctx.fillRect(0, 0, W, H);

      // Lưới tọa độ đo biên độ và thời gian
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= W; gx += 44) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= H; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Trục hoành cân bằng
      const midY = H / 2;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(W, midY);
      ctx.stroke();

      // Số chu kì hiển thị tăng theo tần số f (200 Hz -> ~2,5 chu kì; 1000 Hz -> ~9,5 chu kì)
      const cycles = 2.4 + ((s.frequency - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * 7.2;
      if (s.isPowerOn) {
        phase += dt * (5.5 + cycles * 1.1);
      }

      // Biên độ sóng sin tăng mạnh khi l tiến gần cộng hưởng
      const ampPx = s.isPowerOn ? 7 + 39 * Math.pow(s.response.gain, 0.9) : 0.8;
      const noiseScale = s.realisticError ? 0.9 : 0;

      // Đường sóng sin thu được tại miệng ống
      const strokeColor = !s.isPowerOn
        ? '#475569'
        : s.response.isResonant
          ? '#FBBF24'
          : '#38BDF8';

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = s.response.isResonant && s.isPowerOn ? 2.4 : 1.9;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 2) {
        const normX = x / W;
        const jitter =
          noiseScale > 0 ? Math.sin(x * 0.7 + phase * 3.1) * noiseScale : 0;
        const y = midY - Math.sin(normX * Math.PI * 2 * cycles - phase) * ampPx + jitter;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Chú thích trục nhỏ
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`f = ${s.isPowerOn ? s.frequency : 0} Hz`, 8, 15);
      ctx.textAlign = 'right';
      ctx.fillText(
        s.isPowerOn ? `Biên độ: ${Math.round(s.response.gain * 100)}%` : 'Tín hiệu: Tắt',
        W - 8,
        15
      );
      ctx.textAlign = 'left';

      animId = requestAnimationFrame(drawScope);
    };

    animId = requestAnimationFrame(drawScope);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Tính % thanh mức cường độ âm trong dải 35 dB – 92 dB
  const meterPercent = Math.max(0, Math.min(100, ((response.db - 35) / (92 - 35)) * 100));
  const peakPercent = Math.max(0, Math.min(100, ((peakDb - 35) / (92 - 35)) * 100));

  // Nhãn trạng thái rõ ràng bằng chữ + ký hiệu (không chỉ phụ thuộc màu sắc)
  const statusInfo = !isPowerOn
    ? { label: '○ Tắt nguồn', textClass: 'text-slate-500' }
    : response.isResonant
      ? { label: '▲ Cộng hưởng cực đại', textClass: 'text-amber-700 font-semibold' }
      : response.gain >= 0.55
        ? { label: '◈ Gần vị trí cộng hưởng', textClass: 'text-sky-700 font-medium' }
        : { label: '● Đang dò vị trí âm to nhất', textClass: 'text-slate-600' };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      {/* Header đồng hồ dB */}
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Đồng hồ mức cường độ âm & Dạng sóng tại miệng ống
          </h2>
          <p className={`text-xs mt-0.5 ${statusInfo.textClass}`}>{statusInfo.label}</p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-2xl font-mono font-bold tabular-nums text-slate-900">
            {formatViNumber(response.db, 1)}
          </span>
          <span className="text-xs font-mono text-slate-500 ml-1">dB</span>
        </div>
      </div>

      {/* Thanh đo dB có vạch giữ đỉnh (Peak Hold) */}
      <div className="space-y-1.5">
        <div className="relative h-3.5 w-full bg-slate-100 rounded-md overflow-hidden border border-slate-200">
          <div
            className={`h-full transition-[width] duration-75 ${
              !isPowerOn
                ? 'bg-slate-300'
                : response.isResonant
                  ? 'bg-amber-500'
                  : 'bg-sky-600'
            }`}
            style={{ width: `${meterPercent}%` }}
          />
          {/* Vạch đánh dấu giá trị đỉnh cao nhất vừa đo được */}
          {isPowerOn && peakDb > 40 && (
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-red-600"
              style={{ left: `${peakPercent}%` }}
              title={`Đỉnh cao nhất: ${formatViNumber(peakDb, 1)} dB`}
            />
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
          <span>35 dB</span>
          <span>60 dB</span>
          <div className="flex items-center gap-2">
            <span>Đỉnh: {formatViNumber(peakDb, 1)} dB</span>
            <button
              type="button"
              onClick={onResetPeak}
              className="text-sky-700 hover:text-sky-900 underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              Xóa đỉnh
            </button>
          </div>
          <span>92 dB</span>
        </div>
      </div>

      {/* Màn hình dao động kí dạng sóng sin */}
      <div className="rounded-lg overflow-hidden border border-slate-800">
        <canvas
          ref={scopeRef}
          className="w-full h-auto block"
          style={{ aspectRatio: '440 / 112' }}
          aria-label="Đồ thị dạng sóng âm hình sin thu được tại miệng ống"
        />
      </div>
    </section>
  );
};
