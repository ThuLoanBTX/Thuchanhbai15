/**
 * Đồng hồ đo mức cường độ âm (Decibel Meter) thời gian thực có vạch giữ đỉnh (Peak Hold)
 * và Dao động kí hiển thị đồng thời sóng nguồn tham chiếu + sóng âm tổng hợp thu tại miệng ống.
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
      const H = 122;

      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Nền tối chuẩn màn hình dao động kí
      ctx.fillStyle = '#09111E';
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
      for (let gy = 0; gy <= H; gy += 30.5) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      const midY = H / 2;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(W, midY);
      ctx.stroke();

      const cycles = 2.4 + ((s.frequency - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * 7.2;
      if (s.isPowerOn) {
        phase += dt * (5.5 + cycles * 1.1);
      }

      // Sóng nguồn tham chiếu biên độ nhỏ (nét đứt mờ) giúp học sinh thấy rõ độ khuếch đại cộng hưởng
      if (s.isPowerOn) {
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 3) {
          const y = midY - Math.sin((x / W) * Math.PI * 2 * cycles - phase) * 9;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Sóng sin thu được tại miệng dưới ống (tăng biên độ cực đại khi cộng hưởng)
      const ampPx = s.isPowerOn ? 9 + 42 * Math.pow(s.response.gain, 0.88) : 0.8;
      const noiseScale = s.realisticError ? 0.9 : 0;
      const strokeColor = !s.isPowerOn
        ? '#475569'
        : s.response.isResonant
          ? '#FBBF24'
          : '#38BDF8';

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = s.response.isResonant && s.isPowerOn ? 2.5 : 2.0;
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

      // Thông số trên màn hình dao động kí
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`f = ${s.isPowerOn ? s.frequency : 0} Hz`, 8, 15);
      ctx.textAlign = 'right';
      ctx.fillStyle = s.response.isResonant && s.isPowerOn ? '#FBBF24' : '#94A3B8';
      ctx.fillText(
        s.isPowerOn
          ? `Biên độ thu: ${Math.round(s.response.gain * 100)}%`
          : 'Tín hiệu: Tắt',
        W - 8,
        15
      );
      ctx.textAlign = 'left';

      animId = requestAnimationFrame(drawScope);
    };

    animId = requestAnimationFrame(drawScope);
    return () => cancelAnimationFrame(animId);
  }, []);

  const meterPercent = Math.max(0, Math.min(100, ((response.db - 35) / (92 - 35)) * 100));
  const peakPercent = Math.max(0, Math.min(100, ((peakDb - 35) / (92 - 35)) * 100));

  const statusInfo = !isPowerOn
    ? { label: '○ Tắt nguồn', textClass: 'text-slate-500' }
    : response.isResonant
      ? { label: '▲ Cộng hưởng cực đại — Bấm Ghi nhận l₁ / l₂', textClass: 'text-amber-700 font-semibold' }
      : response.gain >= 0.55
        ? { label: '◈ Gần vị trí cộng hưởng — Tinh chỉnh ±1 mm', textClass: 'text-sky-700 font-medium' }
        : { label: '● Đang dò vị trí âm to nhất', textClass: 'text-slate-600' };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">
            Đồng hồ mức cường độ âm &amp; Dao động kí tại miệng ống
          </h2>
          <p className={`text-xs mt-0.5 truncate ${statusInfo.textClass}`}>{statusInfo.label}</p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-2xl font-mono font-bold tabular-nums text-slate-900">
            {formatViNumber(response.db, 1)}
          </span>
          <span className="text-xs font-mono text-slate-500 ml-1">dB</span>
        </div>
      </div>

      {/* Thanh đo mức cường độ âm có vạch giữ đỉnh (Peak Hold) */}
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

      {/* Màn hình dao động kí */}
      <div className="rounded-lg overflow-hidden border border-slate-800">
        <canvas
          ref={scopeRef}
          className="w-full h-auto block"
          style={{ aspectRatio: '440 / 122' }}
          aria-label="Đồ thị dạng sóng âm hình sin thu được tại miệng ống"
        />
      </div>
    </section>
  );
};
