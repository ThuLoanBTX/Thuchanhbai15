/**
 * Thành phần HTML5 Canvas mô phỏng toàn bộ bộ thí nghiệm Bài 15 (Vật lí 11 – KNTT)
 * Vẽ 100% bằng đồ họa vector Canvas sắc nét (không dùng ảnh ngoài):
 * - Bàn thí nghiệm, giá đỡ thẳng đứng chắc chắn có 2 ngàm kẹp ống trụ
 * - Ống trụ thủy tinh hữu cơ trong suốt dài 670 mm có vạch chia độ sắc nét 0 – 660 mm
 * - Pít-tông có vạch dấu đỏ, 2 vòng đệm kín khí, hỗ trợ kéo thả chuột/cảm ứng trực tiếp
 * - Hệ thống ròng rọc đỉnh ống xoay đồng bộ với dây kéo và quả đối trọng tay cầm
 * - Sóng dừng bên trong cột khí: hạt không khí dao động dọc trục + đường bao biên độ xanh/đỏ + nhãn Nút/Bụng
 * - Loa nhỏ đặt sát miệng dưới ống kèm sóng âm lan tỏa và màng loa rung động
 * - Máy phát tần số dạng sin có màn hình LED, núm xoay tần số và nút nguồn/chỉnh f tương tác trực tiếp
 * - Kính lúp quang học phóng to 4 lần vùng vạch chia tại vị trí pít-tông để đọc chính xác từng 1 mm
 */

import React, { useEffect, useRef, useState } from 'react';
import type { AcousticResponse, WaveVisualMode } from '../types/lab';
import {
  END_CORRECTION_MM,
  FREQ_MAX,
  FREQ_MIN,
  TUBE_MAX_SCALE_MM,
  calcResonancePositions,
  calcWavelengthMm,
  formatViNumber,
} from '../utils/physics';

interface ApparatusCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  pistonMm: number;
  onPistonChange: (nextMm: number) => void;
  frequency: number;
  onFrequencyStep?: (deltaHz: number) => void;
  temperature: number;
  effectiveSpeed: number;
  isPowerOn: boolean;
  onTogglePower: () => void;
  response: AcousticResponse;
  showHints: boolean;
  visualMode: WaveVisualMode;
}

// Kích thước logic cố định (tự động nhân với devicePixelRatio để hiển thị siêu nét trên mọi màn hình)
const LOGICAL_W = 780;
const LOGICAL_H = 710;

// Hình học ống trụ thủy tinh hữu cơ 670 mm (thước 0 – 660 mm)
const TUBE_CENTER_X = 276;
const TUBE_INNER_W = 74;
const TUBE_LEFT = TUBE_CENTER_X - TUBE_INNER_W / 2;
const TUBE_RIGHT = TUBE_CENTER_X + TUBE_INNER_W / 2;
const TUBE_BOTTOM_Y = 568; // Miệng dưới ống = vạch 0 mm
const SCALE_TOP_Y = 86; // Vạch 660 mm
const TUBE_TOP_Y = 76; // Đỉnh ống 670 mm
const PX_PER_MM = (TUBE_BOTTOM_Y - SCALE_TOP_Y) / TUBE_MAX_SCALE_MM;
const BENCH_Y = 634;

// Hình học máy phát tần số dạng sin đặt trên bàn thí nghiệm
const GEN_X = 472;
const GEN_Y = 468;
const GEN_W = 276;
const GEN_H = 166;
const GEN_POWER_BTN = { x: GEN_X + 216, y: GEN_Y + 114, w: 44, h: 34 };
const GEN_FREQ_MINUS = { x: GEN_X + 104, y: GEN_Y + 120, w: 24, h: 24 };
const GEN_FREQ_PLUS = { x: GEN_X + 178, y: GEN_Y + 120, w: 24, h: 24 };

function mmToY(mm: number): number {
  return TUBE_BOTTOM_Y - mm * PX_PER_MM;
}

function yToMm(y: number): number {
  const raw = (TUBE_BOTTOM_Y - y) / PX_PER_MM;
  return Math.max(0, Math.min(TUBE_MAX_SCALE_MM, Math.round(raw)));
}

export const ApparatusCanvas: React.FC<ApparatusCanvasProps> = ({
  canvasRef,
  pistonMm,
  onPistonChange,
  frequency,
  onFrequencyStep,
  temperature,
  effectiveSpeed,
  isPowerOn,
  onTogglePower,
  response,
  showHints,
  visualMode,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [hoverZone, setHoverZone] = useState<'none' | 'piston' | 'button'>('none');
  const dragModeRef = useRef<'none' | 'piston' | 'handle'>('none');
  const dragStartRef = useRef<{ y: number; startMm: number }>({ y: 0, startMm: 0 });

  // Đồng bộ trạng thái mới nhất vào ref để vòng lặp animation 60fps không bị khởi tạo lại
  const stateRef = useRef({
    pistonMm,
    frequency,
    temperature,
    effectiveSpeed,
    isPowerOn,
    response,
    showHints,
    visualMode,
    isDragging,
  });

  stateRef.current = {
    pistonMm,
    frequency,
    temperature,
    effectiveSpeed,
    isPowerOn,
    response,
    showHints,
    visualMode,
    isDragging,
  };

  const getLogicalPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  };

  const inRect = (
    x: number,
    y: number,
    r: { x: number; y: number; w: number; h: number },
    pad = 4
  ) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

  const hitTest = (
    x: number,
    y: number
  ): 'piston' | 'handle' | 'power' | 'freq_minus' | 'freq_plus' | 'none' => {
    if (inRect(x, y, GEN_POWER_BTN, 5)) return 'power';
    if (onFrequencyStep && inRect(x, y, GEN_FREQ_MINUS, 4)) return 'freq_minus';
    if (onFrequencyStep && inRect(x, y, GEN_FREQ_PLUS, 4)) return 'freq_plus';

    // Tay nắm dây kéo bên trái giá đỡ
    const handleY = 128 + (pistonMm / TUBE_MAX_SCALE_MM) * 404;
    if (x >= 96 && x <= 148 && y >= handleY - 26 && y <= handleY + 38) {
      return 'handle';
    }

    // Dọc theo ống trụ và pít-tông
    if (
      x >= TUBE_LEFT - 26 &&
      x <= TUBE_RIGHT + 46 &&
      y >= TUBE_TOP_Y - 14 &&
      y <= TUBE_BOTTOM_Y + 14
    ) {
      return 'piston';
    }

    return 'none';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getLogicalPoint(e.clientX, e.clientY);
    const zone = hitTest(pt.x, pt.y);

    if (zone === 'power') {
      onTogglePower();
      return;
    }
    if (zone === 'freq_minus') {
      onFrequencyStep?.(-10);
      return;
    }
    if (zone === 'freq_plus') {
      onFrequencyStep?.(10);
      return;
    }

    if (zone === 'piston') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragModeRef.current = 'piston';
      setIsDragging(true);
      onPistonChange(yToMm(pt.y));
    } else if (zone === 'handle') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragModeRef.current = 'handle';
      dragStartRef.current = { y: pt.y, startMm: pistonMm };
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getLogicalPoint(e.clientX, e.clientY);

    if (dragModeRef.current === 'piston') {
      onPistonChange(yToMm(pt.y));
      return;
    }

    if (dragModeRef.current === 'handle') {
      const dy = pt.y - dragStartRef.current.y;
      const deltaMm = (dy / 404) * TUBE_MAX_SCALE_MM;
      const next = Math.max(
        0,
        Math.min(TUBE_MAX_SCALE_MM, Math.round(dragStartRef.current.startMm + deltaMm))
      );
      onPistonChange(next);
      return;
    }

    const zone = hitTest(pt.x, pt.y);
    if (zone === 'power' || zone === 'freq_minus' || zone === 'freq_plus') {
      setHoverZone('button');
    } else if (zone === 'piston' || zone === 'handle') {
      setHoverZone('piston');
    } else {
      setHoverZone('none');
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragModeRef.current !== 'none') {
      dragModeRef.current = 'none';
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let phase = 0;
    let lastTime = performance.now();

    const syncResolution = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(LOGICAL_W * dpr);
      const targetH = Math.round(LOGICAL_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      const visualOmega = 4.6 + ((s.frequency - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * 8.2;
      if (s.isPowerOn) {
        phase += dt * visualOmega;
      }

      syncResolution();
      drawScene(ctx, s, phase);
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [canvasRef]);

  const cursorClass = isDragging
    ? 'cursor-grabbing'
    : hoverZone === 'piston'
      ? 'cursor-grab'
      : hoverZone === 'button'
        ? 'cursor-pointer'
        : 'cursor-default';

  return (
    <div className="relative w-full select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (!isDragging) setHoverZone('none');
        }}
        className={`w-full h-auto block rounded-lg touch-none ${cursorClass}`}
        style={{ aspectRatio: `${LOGICAL_W} / ${LOGICAL_H}` }}
        aria-label="Khu vực mô phỏng bộ thí nghiệm đo tốc độ truyền âm trong không khí"
      />
    </div>
  );
};

/* ============================================================================
 * CÁC HÀM VẼ ĐỒ HỌA VECTOR HTML5 CANVAS CHO BỘ THÍ NGHIỆM BÀI 15
 * ============================================================================ */

interface DrawState {
  pistonMm: number;
  frequency: number;
  temperature: number;
  effectiveSpeed: number;
  isPowerOn: boolean;
  response: AcousticResponse;
  showHints: boolean;
  visualMode: WaveVisualMode;
  isDragging: boolean;
}

function drawScene(ctx: CanvasRenderingContext2D, s: DrawState, phase: number): void {
  // 1. Nền phòng thí nghiệm sáng, lưới chấm kỹ thuật tinh tế
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  for (let gx = 24; gx < LOGICAL_W; gx += 28) {
    for (let gy = 24; gy < BENCH_Y; gy += 28) {
      ctx.fillRect(gx, gy, 1.4, 1.4);
    }
  }

  // 2. Bàn thí nghiệm
  drawLabBench(ctx);

  // 3. Giá đỡ thẳng đứng & 2 ngàm kẹp ống
  drawStand(ctx);

  // 4. Ròng rọc đỉnh ống, dây kéo và tay nắm đối trọng
  drawPulleyAndCord(ctx, s.pistonMm, s.isDragging);

  // 5. Dây nối tín hiệu âm thanh từ máy phát tới loa
  drawSignalCables(ctx, s.isPowerOn);

  // 6. Loa nhỏ đặt sát miệng dưới ống & hiệu ứng sóng âm
  drawSpeaker(ctx, s.isPowerOn, s.response.gain, phase);

  // 7. Ống trụ thủy tinh hữu cơ 670 mm + Sóng dừng + Pít-tông + Vạch chia 0–660 mm
  drawResonanceTubeAndWave(ctx, s, phase);

  // 8. Máy phát tần số dạng sin đặt trên bàn thí nghiệm
  drawFrequencyGenerator(ctx, s, phase);

  // 9. Kính lúp quang học phóng to ×4 vùng vạch chia tại vị trí pít-tông
  drawMagnifierLoupe(ctx, s);

  // 10. Chú giải tương tác & ký hiệu sóng dừng gọn gàng góc trên
  drawTopLegend(ctx, s);
}

/** Chú giải nhỏ gọn phía trên khung Canvas */
function drawTopLegend(ctx: CanvasRenderingContext2D, s: DrawState): void {
  ctx.fillStyle = '#475569';
  ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Kéo pít-tông hoặc tay cầm dây kéo để thay đổi l', 20, 24);

  // Chú giải ký hiệu sóng dừng góc phải trên
  const lx = 472;
  ctx.font = '500 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(lx, 16, 12, 2.5);
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(lx, 21, 12, 2.5);
  ctx.fillStyle = '#475569';
  ctx.fillText('Đường bao sóng dừng', lx + 17, 23);

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(lx + 150, 19.5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillText('Nút sóng', lx + 158, 23);

  if (s.showHints) {
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(lx + 218, 19.5);
    ctx.lineTo(lx + 232, 19.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#B45309';
    ctx.fillText('Gợi ý', lx + 237, 23);
  }
}

/** Vẽ mặt bàn thí nghiệm với chiều sâu sạch sẽ */
function drawLabBench(ctx: CanvasRenderingContext2D): void {
  const topGrad = ctx.createLinearGradient(0, BENCH_Y, 0, BENCH_Y + 26);
  topGrad.addColorStop(0, '#E2E8F0');
  topGrad.addColorStop(1, '#CBD5E1');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, BENCH_Y, LOGICAL_W, 24);

  // Cạnh bàn trước
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, BENCH_Y + 24, LOGICAL_W, 5);

  // Phần thân dưới bàn
  const bodyGrad = ctx.createLinearGradient(0, BENCH_Y + 29, 0, LOGICAL_H);
  bodyGrad.addColorStop(0, '#E2E8F0');
  bodyGrad.addColorStop(1, '#F1F5F9');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, BENCH_Y + 29, LOGICAL_W, LOGICAL_H - (BENCH_Y + 29));

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, BENCH_Y);
  ctx.lineTo(LOGICAL_W, BENCH_Y);
  ctx.stroke();
}

/** Vẽ giá đỡ thẳng đứng bằng kim loại & ngàm kẹp ống thủy tinh */
function drawStand(ctx: CanvasRenderingContext2D): void {
  const rodX = 166;

  // Bóng đổ trên mặt bàn
  ctx.fillStyle = 'rgba(15, 23, 42, 0.11)';
  drawRoundedRect(ctx, 108, BENCH_Y + 2, 242, 12, 6);
  ctx.fill();

  // Đế giá đỡ bằng gang
  const baseGrad = ctx.createLinearGradient(112, BENCH_Y - 14, 112, BENCH_Y + 6);
  baseGrad.addColorStop(0, '#334155');
  baseGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = baseGrad;
  drawRoundedRect(ctx, 112, BENCH_Y - 13, 232, 16, 4);
  ctx.fill();

  // Khớp cố định trục đứng
  ctx.fillStyle = '#475569';
  drawRoundedRect(ctx, rodX - 14, BENCH_Y - 27, 28, 16, 3);
  ctx.fill();

  // Trục kim loại thẳng đứng thép không gỉ
  const rodGrad = ctx.createLinearGradient(rodX - 6, 0, rodX + 6, 0);
  rodGrad.addColorStop(0, '#94A3B8');
  rodGrad.addColorStop(0.35, '#F8FAFC');
  rodGrad.addColorStop(0.75, '#94A3B8');
  rodGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = rodGrad;
  ctx.fillRect(rodX - 5.5, 38, 11, BENCH_Y - 62);

  // Thanh ngang đỉnh gắn ròng rọc
  ctx.fillStyle = '#475569';
  drawRoundedRect(ctx, 116, 42, 174, 9, 4);
  ctx.fill();

  // Hai ngàm kẹp giữ ống trụ (trên & dưới)
  [124, 520].forEach((cy) => {
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, rodX - 11, cy - 9, 22, 18, 3);
    ctx.fill();

    // Núm vặn siết khớp
    ctx.fillStyle = '#0F172A';
    drawRoundedRect(ctx, rodX - 18, cy - 4, 8, 8, 2);
    ctx.fill();

    // Thanh nối ngang giữ ống
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(rodX + 11, cy - 3.5, TUBE_LEFT - (rodX + 11) + 4, 7);

    // Vòng kẹp ôm thân ống
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(TUBE_LEFT - 2, cy);
    ctx.lineTo(TUBE_RIGHT + 2, cy);
    ctx.stroke();
  });
}

/** Vẽ hệ ròng rọc ở đỉnh ống, dây kéo và tay cầm trượt */
function drawPulleyAndCord(
  ctx: CanvasRenderingContext2D,
  pistonMm: number,
  isDragging: boolean
): void {
  const pulley1X = TUBE_CENTER_X;
  const pulley2X = 122;
  const pulleyY = 46;
  const pulleyR = 14;

  const pistonTopY = mmToY(pistonMm) - 32;
  const handleY = 128 + (pistonMm / TUBE_MAX_SCALE_MM) * 404;

  // Dây kéo căng
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pulley1X, pistonTopY);
  ctx.lineTo(pulley1X, pulleyY);
  ctx.moveTo(pulley1X, pulleyY - pulleyR + 2);
  ctx.lineTo(pulley2X, pulleyY - pulleyR + 2);
  ctx.moveTo(pulley2X - pulleyR + 2, pulleyY);
  ctx.lineTo(pulley2X - pulleyR + 2, handleY);
  ctx.stroke();

  // Bánh xe ròng rọc xoay đồng bộ theo độ dịch chuyển pít-tông
  const rotAngle = (pistonMm / TUBE_MAX_SCALE_MM) * Math.PI * 10;
  [pulley1X, pulley2X].forEach((px) => {
    ctx.save();
    ctx.translate(px, pulleyY);

    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, pulleyR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(rotAngle);
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (pulleyR - 3), Math.sin(a) * (pulleyR - 3));
      ctx.stroke();
    }

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Tay nắm dây kéo
  const hx = pulley2X - pulleyR + 2;
  ctx.fillStyle = isDragging ? '#0284C7' : '#334155';
  drawRoundedRect(ctx, hx - 12, handleY, 24, 32, 5);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.4;
  for (let gy = handleY + 10; gy <= handleY + 22; gy += 6) {
    ctx.beginPath();
    ctx.moveTo(hx - 6, gy);
    ctx.lineTo(hx + 6, gy);
    ctx.stroke();
  }

  ctx.fillStyle = '#64748B';
  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Dây kéo', hx, handleY + 45);
  ctx.textAlign = 'left';
}

/** Vẽ dây tín hiệu đỏ/đen nối máy phát tần số tới loa */
function drawSignalCables(ctx: CanvasRenderingContext2D, isPowerOn: boolean): void {
  const speakerRightX = TUBE_CENTER_X + 28;
  const speakerWireY = BENCH_Y - 22;
  const termRedX = GEN_X + 24;
  const termBlackX = GEN_X + 52;
  const termY = GEN_Y + 136;

  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;

  ctx.strokeStyle = isPowerOn ? '#DC2626' : '#991B1B';
  ctx.beginPath();
  ctx.moveTo(termRedX, termY);
  ctx.bezierCurveTo(
    termRedX - 18,
    BENCH_Y + 2,
    speakerRightX + 46,
    BENCH_Y + 2,
    speakerRightX,
    speakerWireY - 4
  );
  ctx.stroke();

  ctx.strokeStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(termBlackX, termY);
  ctx.bezierCurveTo(
    termBlackX - 10,
    BENCH_Y + 11,
    speakerRightX + 52,
    BENCH_Y + 9,
    speakerRightX,
    speakerWireY + 4
  );
  ctx.stroke();
}

/** Vẽ loa nhỏ đặt sát miệng dưới ống & vòng sóng âm lan tỏa */
function drawSpeaker(
  ctx: CanvasRenderingContext2D,
  isPowerOn: boolean,
  gain: number,
  phase: number
): void {
  const sx = TUBE_CENTER_X;
  const topY = TUBE_BOTTOM_Y + 14;

  // Hiệu ứng sóng âm lan tỏa tại miệng dưới ống khi phát
  if (isPowerOn) {
    const waveCount = 3;
    const baseColor = gain >= 0.9 ? '217, 119, 6' : '2, 132, 199';
    for (let i = 0; i < waveCount; i++) {
      const progress = (phase * 0.24 + i / waveCount) % 1;
      const radius = 16 + progress * (26 + gain * 34);
      const alpha = (1 - progress) * (0.2 + gain * 0.5);
      ctx.strokeStyle = `rgba(${baseColor}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4 + gain * 1.6;
      ctx.beginPath();
      ctx.arc(sx, TUBE_BOTTOM_Y + 2, radius, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  }

  // Chân đế loa trên đế giá đỡ
  ctx.fillStyle = '#1E293B';
  drawRoundedRect(ctx, sx - 28, topY + 23, 56, 20, 4);
  ctx.fill();

  // Thân hình nón loa hướng lên trên
  const coneGrad = ctx.createLinearGradient(sx - 36, topY, sx + 36, topY);
  coneGrad.addColorStop(0, '#334155');
  coneGrad.addColorStop(0.5, '#64748B');
  coneGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(sx - 36, topY + 4);
  ctx.lineTo(sx + 36, topY + 4);
  ctx.lineTo(sx + 23, topY + 25);
  ctx.lineTo(sx - 23, topY + 25);
  ctx.closePath();
  ctx.fill();

  // Màng loa rung động theo pha sóng âm
  const vibOffset = isPowerOn ? Math.cos(phase) * (1.2 + gain * 2.8) : 0;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(sx, topY + 4, 36, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isPowerOn && gain >= 0.9 ? '#F59E0B' : '#475569';
  ctx.beginPath();
  ctx.ellipse(sx, topY + 3 - vibOffset, 13, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Loa phát âm', sx, BENCH_Y + 19);
  ctx.textAlign = 'left';
}

/** Vẽ ống trụ thủy tinh hữu cơ 670 mm, sóng dừng, gợi ý cộng hưởng, pít-tông và vạch chia mm */
function drawResonanceTubeAndWave(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  phase: number
): void {
  const pistonY = mmToY(s.pistonMm);

  // Nền thủy tinh hữu cơ trong suốt
  const tubeBg = ctx.createLinearGradient(TUBE_LEFT, 0, TUBE_RIGHT, 0);
  tubeBg.addColorStop(0, 'rgba(226, 232, 240, 0.52)');
  tubeBg.addColorStop(0.22, 'rgba(255, 255, 255, 0.88)');
  tubeBg.addColorStop(0.78, 'rgba(248, 250, 252, 0.78)');
  tubeBg.addColorStop(1, 'rgba(203, 213, 225, 0.52)');
  ctx.fillStyle = tubeBg;
  ctx.fillRect(TUBE_LEFT, TUBE_TOP_Y, TUBE_INNER_W, TUBE_BOTTOM_Y - TUBE_TOP_Y);

  // Hiệu ứng phát sáng ấm nhẹ dọc cột khí khi tiến gần / đạt cộng hưởng
  if (s.isPowerOn && s.pistonMm > 4 && s.response.gain > 0.62) {
    const glowIntensity = Math.max(0, (s.response.gain - 0.62) / 0.38);
    const glowGrad = ctx.createLinearGradient(TUBE_LEFT, pistonY, TUBE_RIGHT, TUBE_BOTTOM_Y);
    glowGrad.addColorStop(0, `rgba(2, 132, 199, ${(0.07 + glowIntensity * 0.14).toFixed(3)})`);
    glowGrad.addColorStop(0.5, `rgba(245, 158, 11, ${(glowIntensity * 0.2).toFixed(3)})`);
    glowGrad.addColorStop(1, `rgba(2, 132, 199, ${(0.07 + glowIntensity * 0.14).toFixed(3)})`);
    ctx.fillStyle = glowGrad;
    ctx.fillRect(TUBE_LEFT + 1, pistonY, TUBE_INNER_W - 2, TUBE_BOTTOM_Y - pistonY);
  }

  // Sóng dừng trực quan bên trong cột khí
  if (s.pistonMm > 2) {
    drawStandingWaveInsideColumn(ctx, s, phase, pistonY);
  }

  // Pít-tông & vạch dấu đỏ
  drawPiston(ctx, pistonY, s.isDragging, s.response.isResonant && s.isPowerOn);

  // Thành ống thủy tinh + vệt phản sáng
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TUBE_LEFT, TUBE_TOP_Y);
  ctx.lineTo(TUBE_LEFT, TUBE_BOTTOM_Y);
  ctx.moveTo(TUBE_RIGHT, TUBE_TOP_Y);
  ctx.lineTo(TUBE_RIGHT, TUBE_BOTTOM_Y);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(TUBE_LEFT + 4, TUBE_TOP_Y + 2, 4, TUBE_BOTTOM_Y - TUBE_TOP_Y - 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(TUBE_RIGHT - 9, TUBE_TOP_Y + 2, 3, TUBE_BOTTOM_Y - TUBE_TOP_Y - 4);

  // Miệng trên & miệng dưới dạng elip mảnh tạo cảm giác trụ 3D
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(TUBE_CENTER_X, TUBE_TOP_Y, TUBE_INNER_W / 2, 4, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = s.response.isResonant && s.isPowerOn ? '#D97706' : '#334155';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(TUBE_CENTER_X, TUBE_BOTTOM_Y, TUBE_INNER_W / 2, 4.4, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Thước vạch chia độ 0 – 660 mm dọc theo mép phải ống
  drawTubeRulerScale(ctx, s.pistonMm);

  // Gợi ý vị trí cộng hưởng đặt gọn phía bên phải thước (không bao giờ đè lên nhãn Nút/Bụng bên trái)
  if (s.showHints) {
    const resonances = calcResonancePositions(s.effectiveSpeed, s.frequency, END_CORRECTION_MM);
    resonances.forEach((posMm, idx) => {
      const ry = mmToY(posMm);
      ctx.save();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(TUBE_LEFT + 2, ry);
      ctx.lineTo(TUBE_RIGHT + 54, ry);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#B45309';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillText(`l${idx + 1}≈${Math.round(posMm)}`, TUBE_RIGHT + 58, ry + 3.5);
      ctx.restore();
    });
  }
}

/** Vẽ hạt không khí dao động + đường bao biên độ sóng dừng màu xanh/đỏ + Nút sóng & Bụng sóng */
function drawStandingWaveInsideColumn(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  phase: number,
  pistonY: number
): void {
  const lambdaMm = calcWavelengthMm(s.effectiveSpeed, s.frequency);
  const kMm = (2 * Math.PI) / lambdaMm;

  const activeFactor = s.isPowerOn ? 0.25 + 0.75 * s.response.gain : 0;
  const maxEnvPx = 30 * activeFactor;
  const cosT = Math.cos(phase);

  ctx.save();
  ctx.beginPath();
  ctx.rect(TUBE_LEFT + 1.5, pistonY, TUBE_INNER_W - 3, TUBE_BOTTOM_Y - pistonY);
  ctx.clip();

  // A. Hạt không khí dao động dọc trục ống
  if (s.visualMode === 'particles' || s.visualMode === 'both') {
    const rowStepMm = 17;
    const cols = 5;
    const maxDispMm = 8.2 * activeFactor;

    for (let yMm = 8; yMm < s.pistonMm - 3; yMm += rowStepMm) {
      const spatial = Math.sin(kMm * (s.pistonMm - yMm));
      const dispMm = maxDispMm * spatial * cosT;
      const drawY = mmToY(yMm + dispMm);
      const ampRatio = Math.abs(spatial);

      ctx.fillStyle =
        s.isPowerOn && s.response.isResonant
          ? `rgba(2, 132, 199, ${(0.32 + ampRatio * 0.48).toFixed(2)})`
          : `rgba(71, 85, 105, ${(0.24 + ampRatio * 0.36).toFixed(2)})`;

      for (let c = 0; c < cols; c++) {
        const px = TUBE_LEFT + 12 + (c / (cols - 1)) * (TUBE_INNER_W - 24);
        ctx.beginPath();
        ctx.arc(px, drawY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // B. Đường bao biên độ sóng dừng xanh dương / đỏ thẫm
  if ((s.visualMode === 'envelope' || s.visualMode === 'both') && s.isPowerOn) {
    const steps = Math.max(28, Math.round(s.pistonMm / 2.5));

    // Trục cân bằng giữa ống
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(TUBE_CENTER_X, pistonY);
    ctx.lineTo(TUBE_CENTER_X, TUBE_BOTTOM_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tô mờ vùng giao thoa giữa hai nhánh biên độ
    ctx.fillStyle = s.response.isResonant
      ? 'rgba(2, 132, 199, 0.14)'
      : 'rgba(2, 132, 199, 0.06)';
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const dx = maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm));
      if (i === 0) ctx.moveTo(TUBE_CENTER_X + dx, mmToY(yMm));
      else ctx.lineTo(TUBE_CENTER_X + dx, mmToY(yMm));
    }
    for (let i = steps; i >= 0; i--) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const dx = -maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm));
      ctx.lineTo(TUBE_CENTER_X + dx, mmToY(yMm));
    }
    ctx.closePath();
    ctx.fill();

    // Đường bao biên độ cực đại nét đứt
    const strokeCurve = (
      sign: number,
      mult: number,
      color: string,
      dashed: boolean,
      lineWidth: number
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash(dashed ? [4, 3] : []);
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const yMm = s.pistonMm - (i / steps) * s.pistonMm;
        const dx = sign * maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm)) * mult;
        if (i === 0) ctx.moveTo(TUBE_CENTER_X + dx, mmToY(yMm));
        else ctx.lineTo(TUBE_CENTER_X + dx, mmToY(yMm));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };

    strokeCurve(1, 1, 'rgba(2, 132, 199, 0.55)', true, 1.3);
    strokeCurve(-1, 1, 'rgba(220, 38, 38, 0.55)', true, 1.3);
    strokeCurve(1, cosT, '#0284C7', false, 2.3);
    strokeCurve(-1, cosT, '#DC2626', false, 2.3);
  }

  ctx.restore();

  // Đánh dấu Nút sóng và Bụng sóng gọn bên trái ống
  if (s.isPowerOn && s.pistonMm >= 40) {
    ctx.textAlign = 'right';
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';

    for (let m = 0; m < 8; m++) {
      const nodeMm = s.pistonMm - m * (lambdaMm / 2);
      if (nodeMm < 8) break;
      const ny = mmToY(nodeMm);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(TUBE_CENTER_X, ny, 3.4, 0, Math.PI * 2);
      ctx.fill();

      if (m === 0 || (ny > pistonY + 24 && ny < TUBE_BOTTOM_Y - 18)) {
        ctx.fillText('Nút', TUBE_LEFT - 7, ny + 3.2);
      }
    }

    for (let m = 0; m < 8; m++) {
      const antiMm = s.pistonMm - (m + 0.5) * (lambdaMm / 2);
      if (antiMm < -END_CORRECTION_MM - 4) break;
      if (antiMm <= s.pistonMm - 18 && antiMm >= -6) {
        const clampedY = mmToY(Math.max(4, antiMm));
        ctx.fillStyle = '#DC2626';
        ctx.fillText('Bụng', TUBE_LEFT - 7, clampedY + 3.2);
      }
    }
    ctx.textAlign = 'left';
  }
}

/** Vẽ pít-tông có 2 vòng đệm kín khí, biểu tượng kéo và vạch dấu đỏ đọc thước */
function drawPiston(
  ctx: CanvasRenderingContext2D,
  pistonY: number,
  isDragging: boolean,
  isResonant: boolean
): void {
  const pH = 32;
  const pTop = pistonY - pH;
  const pX = TUBE_LEFT + 2.5;
  const pW = TUBE_INNER_W - 5;

  const pGrad = ctx.createLinearGradient(pX, 0, pX + pW, 0);
  pGrad.addColorStop(0, '#64748B');
  pGrad.addColorStop(0.32, '#F1F5F9');
  pGrad.addColorStop(0.7, '#CBD5E1');
  pGrad.addColorStop(1, '#475569');
  ctx.fillStyle = pGrad;
  drawRoundedRect(ctx, pX, pTop, pW, pH, 3);
  ctx.fill();

  ctx.strokeStyle = isDragging ? '#0284C7' : '#334155';
  ctx.lineWidth = isDragging ? 2 : 1.2;
  ctx.stroke();

  // Hai vòng đệm cao su đen
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(pX - 1, pTop + 5, pW + 2, 4);
  ctx.fillRect(pX - 1, pistonY - 9, pW + 2, 4);

  // Ký hiệu mũi tên kéo lên/xuống tinh tế giữa thân pít-tông
  ctx.fillStyle = isDragging ? '#0284C7' : '#475569';
  ctx.font = '700 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('↕', TUBE_CENTER_X, pTop + 19.5);
  ctx.textAlign = 'left';

  // Móc treo dây kéo trên đỉnh pít-tông
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(TUBE_CENTER_X, pTop - 3, 4.5, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Vạch dấu màu đỏ ngay mặt đáy phản xạ âm của pít-tông
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(TUBE_LEFT - 2, pistonY);
  ctx.lineTo(TUBE_RIGHT + 14, pistonY);
  ctx.stroke();

  ctx.fillStyle = isResonant ? '#D97706' : '#DC2626';
  ctx.beginPath();
  ctx.moveTo(TUBE_RIGHT + 16, pistonY);
  ctx.lineTo(TUBE_RIGHT + 24, pistonY - 4.2);
  ctx.lineTo(TUBE_RIGHT + 24, pistonY + 4.2);
  ctx.closePath();
  ctx.fill();
}

/** Vẽ thước vạch chia độ 0 – 660 mm dọc theo mép phải ống trụ */
function drawTubeRulerScale(ctx: CanvasRenderingContext2D, pistonMm: number): void {
  const rulerX = TUBE_RIGHT + 3;

  ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
  ctx.fillRect(rulerX, SCALE_TOP_Y - 10, 44, TUBE_BOTTOM_Y - SCALE_TOP_Y + 20);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(rulerX, SCALE_TOP_Y - 10, 44, TUBE_BOTTOM_Y - SCALE_TOP_Y + 20);

  ctx.fillStyle = '#475569';
  ctx.font = '700 9.5px "JetBrains Mono", monospace';
  ctx.fillText('mm', rulerX + 18, SCALE_TOP_Y - 14);

  for (let mm = 0; mm <= TUBE_MAX_SCALE_MM; mm += 2) {
    const y = mmToY(mm);
    const isMajor = mm % 50 === 0 || mm === 660;
    const isMedium = mm % 10 === 0;

    if (isMajor) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(rulerX, y);
      ctx.lineTo(rulerX + 13, y);
      ctx.stroke();

      ctx.fillStyle = '#1E293B';
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillText(`${mm}`, rulerX + 16, y + 3.2);
    } else if (isMedium) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(rulerX, y);
      ctx.lineTo(rulerX + 8.5, y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(rulerX, y);
      ctx.lineTo(rulerX + 4.5, y);
      ctx.stroke();
    }
  }

  // Vạch đỏ chỉ thị vị trí hiện tại trên thước
  const curY = mmToY(pistonMm);
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(rulerX, curY - 1, 13, 2);
}

/** Vẽ máy phát tần số dạng sin trên bàn thí nghiệm có màn hình LED & nút tương tác */
function drawFrequencyGenerator(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  phase: number
): void {
  // Bóng đổ trên mặt bàn
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  drawRoundedRect(ctx, GEN_X + 6, BENCH_Y + 1, GEN_W - 8, 12, 5);
  ctx.fill();

  // Chân cao su máy phát
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(GEN_X + 16, BENCH_Y - 5, 24, 6);
  ctx.fillRect(GEN_X + GEN_W - 40, BENCH_Y - 5, 24, 6);

  // Vỏ máy phát tần số
  const bodyGrad = ctx.createLinearGradient(GEN_X, GEN_Y, GEN_X, GEN_Y + GEN_H);
  bodyGrad.addColorStop(0, '#334155');
  bodyGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = bodyGrad;
  drawRoundedRect(ctx, GEN_X, GEN_Y, GEN_W, GEN_H - 4, 10);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Nhãn thiết bị
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MÁY PHÁT TẦN SỐ DẠNG SIN', GEN_X + 14, GEN_Y + 21);

  // Màn hình LED hiển thị thông số
  const scrX = GEN_X + 14;
  const scrY = GEN_Y + 30;
  const scrW = GEN_W - 28;
  const scrH = 66;

  ctx.fillStyle = s.isPowerOn ? '#06151C' : '#0F172A';
  drawRoundedRect(ctx, scrX, scrY, scrW, scrH, 6);
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (s.isPowerOn) {
    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 25px "JetBrains Mono", monospace';
    ctx.fillText(`${s.frequency}`, scrX + 12, scrY + 36);

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('Hz', scrX + 90, scrY + 36);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillText(`T=${formatViNumber(s.temperature, 1)}°C`, scrX + 12, scrY + 55);
    ctx.fillStyle = s.response.isResonant ? '#FBBF24' : '#34D399';
    ctx.fillText(`${formatViNumber(s.response.db, 1)} dB`, scrX + 94, scrY + 55);

    // Dạng sóng sin nhỏ trên màn hình LED
    const waveX0 = scrX + 160;
    const waveW = 76;
    const waveMidY = scrY + 33;
    ctx.strokeStyle = s.response.isResonant ? '#FBBF24' : '#34D399';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let i = 0; i <= waveW; i += 2) {
      const t = i / waveW;
      const cy = waveMidY + Math.sin(t * Math.PI * 4 - phase * 1.4) * (6 + s.response.gain * 11);
      if (i === 0) ctx.moveTo(waveX0 + i, cy);
      else ctx.lineTo(waveX0 + i, cy);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = '#475569';
    ctx.font = '700 21px "JetBrains Mono", monospace';
    ctx.fillText('--- Hz', scrX + 12, scrY + 36);
    ctx.font = '500 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Đang tắt nguồn — Bấm BẬT để phát', scrX + 12, scrY + 55);
  }

  // Hai cọc cắm tín hiệu ra loa (+ / GND)
  const drawTerminal = (cx: number, cy: number, color: string, label: string) => {
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy - 11);
    ctx.textAlign = 'left';
  };
  drawTerminal(GEN_X + 24, GEN_Y + 136, '#DC2626', 'OUT+');
  drawTerminal(GEN_X + 52, GEN_Y + 136, '#0F172A', 'GND');

  // Nút giảm (-10) & tăng (+10) tần số trực tiếp trên máy phát
  const drawMiniBtn = (r: { x: number; y: number; w: number; h: number }, txt: string) => {
    ctx.fillStyle = '#475569';
    drawRoundedRect(ctx, r.x, r.y, r.w, r.h, 4);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(txt, r.x + r.w / 2, r.y + 17);
    ctx.textAlign = 'left';
  };
  drawMiniBtn(GEN_FREQ_MINUS, '−');
  drawMiniBtn(GEN_FREQ_PLUS, '+');

  // Núm xoay điều chỉnh tần số
  const knobX = GEN_X + 153;
  const knobY = GEN_Y + 131;
  const knobAngle =
    -Math.PI * 0.75 + ((s.frequency - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * Math.PI * 1.5;

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(knobX, knobY, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(knobX, knobY);
  ctx.lineTo(knobX + Math.sin(knobAngle) * 12, knobY - Math.cos(knobAngle) * 12);
  ctx.stroke();

  // Nút nguồn BẬT/TẮT tương tác trực tiếp trên máy phát
  ctx.fillStyle = s.isPowerOn ? '#059669' : '#475569';
  drawRoundedRect(ctx, GEN_POWER_BTN.x, GEN_POWER_BTN.y, GEN_POWER_BTN.w, GEN_POWER_BTN.h, 6);
  ctx.fill();
  ctx.strokeStyle = s.isPowerOn ? '#34D399' : '#64748B';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    s.isPowerOn ? 'BẬT' : 'TẮT',
    GEN_POWER_BTN.x + GEN_POWER_BTN.w / 2,
    GEN_POWER_BTN.y + 21
  );
  ctx.textAlign = 'left';
}

/**
 * Vẽ kính lúp quang học phóng to 4,0x vùng vạch chia độ tại vị trí pít-tông
 * giúp học sinh đọc chính xác đến từng 1 mm
 */
function drawMagnifierLoupe(ctx: CanvasRenderingContext2D, s: DrawState): void {
  const pistonY = mmToY(s.pistonMm);

  const boxW = 276;
  const boxH = 216;
  const boxX = 472;
  const targetY = pistonY - boxH / 2;
  const boxY = Math.max(66, Math.min(226, targetY));

  // Đường gióng quang học mảnh nối từ vạch dấu pít-tông tới tâm kính lúp
  ctx.save();
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(TUBE_RIGHT + 26, pistonY);
  ctx.lineTo(boxX - 4, boxY + boxH / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Khung ngoài kính lúp
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = s.response.isResonant && s.isPowerOn ? '#D97706' : '#CBD5E1';
  ctx.lineWidth = s.response.isResonant && s.isPowerOn ? 2 : 1.5;
  ctx.stroke();

  // Thanh tiêu đề kính lúp
  ctx.fillStyle = '#F1F5F9';
  ctx.beginPath();
  ctx.roundRect(boxX + 1, boxY + 1, boxW - 2, 28, [9, 9, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.font = '600 11.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Kính lúp đọc vạch chia (×4,0)', boxX + 12, boxY + 19);

  // Vùng hiển thị quang học phóng đại bên trong
  const viewX = boxX + 10;
  const viewY = boxY + 34;
  const viewW = boxW - 20;
  const viewH = 138;
  const centerY = viewY + viewH / 2;
  const zoomPxPerMm = 6.0; // Mỗi 1 mm rộng 6 px -> đọc sắc nét từng milimét

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(viewX, viewY, viewW, viewH, 6);
  ctx.clip();

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(viewX, viewY, viewW, viewH);

  // Thân ống thủy tinh phóng đại bên trái
  const magTubeRight = viewX + 114;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.fillRect(viewX, viewY, magTubeRight - viewX, viewH);

  // Pít-tông phóng đại phía trên vạch dấu
  const pGrad = ctx.createLinearGradient(viewX + 6, 0, magTubeRight - 4, 0);
  pGrad.addColorStop(0, '#94A3B8');
  pGrad.addColorStop(0.45, '#F1F5F9');
  pGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = pGrad;
  ctx.fillRect(viewX + 6, viewY, magTubeRight - viewX - 10, centerY - viewY);

  // Vòng đệm cao su đáy pít-tông phóng đại
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(viewX + 5, centerY - 20, magTubeRight - viewX - 8, 10);

  // Thành ống phóng đại
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(magTubeRight, viewY);
  ctx.lineTo(magTubeRight, viewY + viewH);
  ctx.stroke();

  // Vạch chia từng 1 mm phóng đại sắc nét
  const rulerStartX = magTubeRight + 4;
  const minVisibleMm = Math.max(0, Math.floor(s.pistonMm - 13));
  const maxVisibleMm = Math.min(TUBE_MAX_SCALE_MM, Math.ceil(s.pistonMm + 13));

  for (let mm = minVisibleMm; mm <= maxVisibleMm; mm++) {
    const ty = centerY - (mm - s.pistonMm) * zoomPxPerMm;
    const is10 = mm % 10 === 0;
    const is5 = mm % 5 === 0 && !is10;

    ctx.strokeStyle = is10 ? '#0F172A' : is5 ? '#334155' : '#64748B';
    ctx.lineWidth = is10 ? 1.8 : is5 ? 1.35 : 0.95;

    const tickLen = is10 ? 30 : is5 ? 20 : 12;
    ctx.beginPath();
    ctx.moveTo(rulerStartX, ty);
    ctx.lineTo(rulerStartX + tickLen, ty);
    ctx.stroke();

    if (is10) {
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(`${mm} mm`, rulerStartX + 36, ty + 4);
    } else if (is5) {
      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`${mm}`, rulerStartX + 25, ty + 3.5);
    }
  }

  // Đường vạch dấu chuẩn màu đỏ ngang tâm kính lúp
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(viewX, centerY);
  ctx.lineTo(rulerStartX + 34, centerY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(220, 38, 38, 0.95)';
  ctx.font = '600 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Vạch dấu', viewX + 10, centerY + 14);

  // Vệt phản chiếu nhẹ tạo cảm giác thấu kính quang học
  const lensSheen = ctx.createLinearGradient(viewX, viewY, viewX + viewW, viewY + viewH);
  lensSheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  lensSheen.addColorStop(0.3, 'rgba(255, 255, 255, 0)');
  lensSheen.addColorStop(1, 'rgba(15, 23, 42, 0.04)');
  ctx.fillStyle = lensSheen;
  ctx.fillRect(viewX, viewY, viewW, viewH);

  ctx.restore();

  // Viền khung vùng kính lúp
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, viewX, viewY, viewW, viewH, 6);
  ctx.stroke();

  // Thanh hiển thị số đọc chính xác & mức cộng hưởng ngay dưới kính lúp
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 14.5px "JetBrains Mono", monospace';
  ctx.fillText(`l = ${s.pistonMm} mm`, boxX + 14, boxY + boxH - 18);

  ctx.textAlign = 'right';
  if (s.isPowerOn && s.response.isResonant) {
    ctx.fillStyle = '#B45309';
    ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('▲ CỘNG HƯỞNG CỰC ĐẠI', boxX + boxW - 12, boxY + boxH - 19);
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText('ĐCNN: 1 mm', boxX + boxW - 12, boxY + boxH - 19);
  }
  ctx.textAlign = 'left';

  // Thanh cường độ cộng hưởng mảnh đáy kính lúp giúp dò đỉnh dễ dàng hơn
  const barX = boxX + 12;
  const barY = boxY + boxH - 9;
  const barW = boxW - 24;
  ctx.fillStyle = '#E2E8F0';
  drawRoundedRect(ctx, barX, barY, barW, 4, 2);
  ctx.fill();
  if (s.isPowerOn && s.response.gain > 0.02) {
    ctx.fillStyle = s.response.isResonant ? '#D97706' : '#0284C7';
    drawRoundedRect(ctx, barX, barY, Math.max(4, barW * s.response.gain), 4, 2);
    ctx.fill();
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
