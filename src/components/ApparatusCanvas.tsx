/**
 * Thành phần Canvas HTML5 vẽ toàn bộ bộ thí nghiệm ảo Bài 15 (không dùng ảnh ngoài):
 * - Bàn thí nghiệm, giá đỡ thẳng đứng, ròng rọc đỉnh ống và dây kéo pít-tông
 * - Ống trụ thủy tinh hữu cơ trong suốt dài 670 mm có vạch chia độ 0 – 660 mm
 * - Pít-tông có vạch dấu đỏ hỗ trợ kéo thả trực tiếp bằng chuột hoặc cảm ứng
 * - Sóng dừng bên trong cột khí (hạt không khí dao động + đường bao biên độ xanh/đỏ + Nút/Bụng)
 * - Loa nhỏ đặt sát miệng dưới ống & Máy phát tần số dạng sin có màn hình LED
 * - Kính lúp quang học phóng to 3,8 lần vùng vạch chia tại vị trí pít-tông đọc chính xác từng 1 mm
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
  temperature: number;
  effectiveSpeed: number;
  isPowerOn: boolean;
  onTogglePower: () => void;
  response: AcousticResponse;
  showHints: boolean;
  visualMode: WaveVisualMode;
}

// Hệ tọa độ chuẩn của Canvas (tự động nhân với devicePixelRatio để siêu sắc nét)
const LOGICAL_W = 760;
const LOGICAL_H = 700;

// Hình học ống cộng hưởng trên Canvas
const TUBE_CENTER_X = 278;
const TUBE_INNER_W = 68;
const TUBE_LEFT = TUBE_CENTER_X - TUBE_INNER_W / 2;
const TUBE_RIGHT = TUBE_CENTER_X + TUBE_INNER_W / 2;
const TUBE_BOTTOM_Y = 564; // Miệng dưới ống = vạch 0 mm
const SCALE_TOP_Y = 86; // Vạch 660 mm
const TUBE_TOP_Y = 76; // Đỉnh ống 670 mm
const PX_PER_MM = (TUBE_BOTTOM_Y - SCALE_TOP_Y) / TUBE_MAX_SCALE_MM;
const BENCH_Y = 626;

// Hình học nút nguồn trên máy phát tần số (hỗ trợ bấm trực tiếp trên Canvas)
const GEN_X = 468;
const GEN_Y = 468;
const GEN_W = 256;
const GEN_H = 158;
const GEN_POWER_BTN = { x: GEN_X + 204, y: GEN_Y + 106, w: 36, h: 32 };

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
  temperature,
  effectiveSpeed,
  isPowerOn,
  onTogglePower,
  response,
  showHints,
  visualMode,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [hoverZone, setHoverZone] = useState<'none' | 'piston' | 'power'>('none');
  const dragModeRef = useRef<'none' | 'piston' | 'handle'>('none');
  const dragStartRef = useRef<{ y: number; startMm: number }>({ y: 0, startMm: 0 });

  // Lưu props mới nhất vào ref để vòng lặp requestAnimationFrame luôn mượt 60fps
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

  // Chuyển tọa độ chuột/cảm ứng sang hệ tọa độ logic của Canvas
  const getLogicalPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  };

  const hitTest = (x: number, y: number): 'piston' | 'handle' | 'power' | 'none' => {
    // Kiểm tra bấm nút nguồn trên máy phát
    if (
      x >= GEN_POWER_BTN.x - 6 &&
      x <= GEN_POWER_BTN.x + GEN_POWER_BTN.w + 6 &&
      y >= GEN_POWER_BTN.y - 6 &&
      y <= GEN_POWER_BTN.y + GEN_POWER_BTN.h + 6
    ) {
      return 'power';
    }

    // Kiểm tra kéo tay nắm dây ròng rọc bên trái giá đỡ
    const handleY = 128 + (pistonMm / TUBE_MAX_SCALE_MM) * 400;
    if (x >= 104 && x <= 156 && y >= handleY - 26 && y <= handleY + 34) {
      return 'handle';
    }

    // Kiểm tra vùng dọc theo ống trụ và pít-tông
    if (x >= TUBE_LEFT - 26 && x <= TUBE_RIGHT + 46 && y >= TUBE_TOP_Y - 12 && y <= TUBE_BOTTOM_Y + 14) {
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
      // Kéo dây xuống => pít-tông đi lên (tăng chiều dài cột khí l)
      const dy = pt.y - dragStartRef.current.y;
      const deltaMm = (dy / 400) * TUBE_MAX_SCALE_MM;
      const next = Math.max(
        0,
        Math.min(TUBE_MAX_SCALE_MM, Math.round(dragStartRef.current.startMm + deltaMm))
      );
      onPistonChange(next);
      return;
    }

    const zone = hitTest(pt.x, pt.y);
    setHoverZone(zone === 'power' ? 'power' : zone === 'none' ? 'none' : 'piston');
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
      // Tốc độ dao động trực quan tỷ lệ thuận với tần số f (giữ tần số hiển thị êm mắt)
      const visualOmega = 4.2 + ((s.frequency - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * 8.5;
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
      : hoverZone === 'power'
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
 * CÁC HÀM VẼ CHI TIẾT BỘ THÍ NGHIỆM TRÊN HTML5 CANVAS (KHÔNG DÙNG ẢNH NGOÀI)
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
  // 1. Nền phòng thí nghiệm sáng, lưới kỹ thuật rất mảnh
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  for (let gx = 24; gx < LOGICAL_W; gx += 28) {
    for (let gy = 24; gy < BENCH_Y; gy += 28) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  // 2. Bàn thí nghiệm
  drawLabBench(ctx);

  // 3. Giá đỡ thẳng đứng & kẹp ống
  drawStand(ctx);

  // 4. Ròng rọc đỉnh ống, dây kéo và tay nắm điều chỉnh pít-tông
  drawPulleyAndCord(ctx, s.pistonMm, s.isDragging);

  // 5. Dây nối tín hiệu từ máy phát tần số tới loa
  drawSignalCables(ctx, s.isPowerOn);

  // 6. Loa nhỏ đặt sát miệng dưới ống
  drawSpeaker(ctx, s.isPowerOn, s.response.gain, phase);

  // 7. Ống trụ thủy tinh hữu cơ + Sóng dừng bên trong + Pít-tông + Vạch chia mm
  drawResonanceTubeAndWave(ctx, s, phase);

  // 8. Máy phát tần số dạng sin có màn hình LED
  drawFrequencyGenerator(ctx, s, phase);

  // 9. Kính lúp quang học phóng to vùng vạch chia tại vị trí pít-tông
  drawMagnifierLoupe(ctx, s);

  // 10. Chú thích tương tác nhỏ gọn góc trên trái
  ctx.fillStyle = '#64748B';
  ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Kéo trực tiếp pít-tông hoặc tay cầm dây kéo để thay đổi l', 24, 28);
}

/** Vẽ mặt bàn thí nghiệm với chiều sâu nhẹ */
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

  // Đường chân tường mặt bàn
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, BENCH_Y);
  ctx.lineTo(LOGICAL_W, BENCH_Y);
  ctx.stroke();
}

/** Vẽ giá đỡ thẳng đứng bằng kim loại & ngàm kẹp ống trụ */
function drawStand(ctx: CanvasRenderingContext2D): void {
  const rodX = 178;

  // Bóng đổ đế giá đỡ trên mặt bàn
  ctx.fillStyle = 'rgba(15, 23, 42, 0.10)';
  drawRoundedRect(ctx, 114, BENCH_Y + 2, 236, 12, 6);
  ctx.fill();

  // Đế giá đỡ bằng gang sơn tĩnh điện
  const baseGrad = ctx.createLinearGradient(118, BENCH_Y - 14, 118, BENCH_Y + 6);
  baseGrad.addColorStop(0, '#334155');
  baseGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = baseGrad;
  drawRoundedRect(ctx, 118, BENCH_Y - 13, 224, 16, 4);
  ctx.fill();

  // Khớp cố định trục đứng trên đế
  ctx.fillStyle = '#475569';
  drawRoundedRect(ctx, rodX - 14, BENCH_Y - 26, 28, 16, 3);
  ctx.fill();

  // Trục kim loại thẳng đứng (thép không gỉ)
  const rodGrad = ctx.createLinearGradient(rodX - 6, 0, rodX + 6, 0);
  rodGrad.addColorStop(0, '#94A3B8');
  rodGrad.addColorStop(0.35, '#F1F5F9');
  rodGrad.addColorStop(0.75, '#94A3B8');
  rodGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = rodGrad;
  ctx.fillRect(rodX - 5.5, 36, 11, BENCH_Y - 58);

  // Thanh ngang đỉnh gắn ròng rọc
  ctx.fillStyle = '#475569';
  drawRoundedRect(ctx, 122, 42, 168, 9, 4);
  ctx.fill();

  // Hai ngàm kẹp giữ ống thủy tinh (trên & dưới)
  const clampYs = [122, 514];
  clampYs.forEach((cy) => {
    // Khớp vặn vào trục đứng
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, rodX - 11, cy - 9, 22, 18, 3);
    ctx.fill();

    // Núm vặn siết
    ctx.fillStyle = '#0F172A';
    drawRoundedRect(ctx, rodX - 18, cy - 4, 8, 8, 2);
    ctx.fill();

    // Thanh nối tới vòng kẹp ống
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(rodX + 11, cy - 3.5, TUBE_LEFT - (rodX + 11) + 4, 7);

    // Vòng ôm ống trụ
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(TUBE_LEFT - 2, cy);
    ctx.lineTo(TUBE_RIGHT + 2, cy);
    ctx.stroke();
  });
}

/** Vẽ hệ ròng rọc ở đỉnh ống, dây kéo và tay nắm trượt */
function drawPulleyAndCord(
  ctx: CanvasRenderingContext2D,
  pistonMm: number,
  isDragging: boolean
): void {
  const pulley1X = TUBE_CENTER_X;
  const pulley2X = 130;
  const pulleyY = 46;
  const pulleyR = 14;

  const pistonTopY = mmToY(pistonMm) - 30;
  const handleY = 128 + (pistonMm / TUBE_MAX_SCALE_MM) * 400;

  // Dây kéo mảnh căng thẳng (màu xám đậm / xanh kỹ thuật)
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.beginPath();
  // Từ đỉnh pít-tông lên ròng rọc trên ống
  ctx.moveTo(pulley1X, pistonTopY);
  ctx.lineTo(pulley1X, pulleyY);
  // Nối ngang sang ròng rọc phụ bên trái
  ctx.moveTo(pulley1X, pulleyY - pulleyR + 2);
  ctx.lineTo(pulley2X, pulleyY - pulleyR + 2);
  // Thả dọc xuống tay nắm kéo
  ctx.moveTo(pulley2X - pulleyR + 2, pulleyY);
  ctx.lineTo(pulley2X - pulleyR + 2, handleY);
  ctx.stroke();

  // Vẽ 2 bánh xe ròng rọc xoay theo chuyển động của pít-tông
  const rotAngle = (pistonMm / TUBE_MAX_SCALE_MM) * Math.PI * 10;
  [pulley1X, pulley2X].forEach((px) => {
    ctx.save();
    ctx.translate(px, pulleyY);

    // Rãnh ngoài bánh xe
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, pulleyR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Nan hoa xoay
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

    // Trục tâm
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Tay nắm dây kéo (quả đối trọng kéo pít-tông)
  const hx = pulley2X - pulleyR + 2;
  ctx.fillStyle = isDragging ? '#0284C7' : '#334155';
  drawRoundedRect(ctx, hx - 12, handleY, 24, 30, 5);
  ctx.fill();

  // Rãnh bám tay trên tay nắm
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.4;
  for (let gy = handleY + 9; gy <= handleY + 21; gy += 6) {
    ctx.beginPath();
    ctx.moveTo(hx - 6, gy);
    ctx.lineTo(hx + 6, gy);
    ctx.stroke();
  }

  ctx.fillStyle = '#64748B';
  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Dây kéo', hx, handleY + 43);
  ctx.textAlign = 'left';
}

/** Vẽ dây tín hiệu từ máy phát tần số nối sang loa nhỏ */
function drawSignalCables(ctx: CanvasRenderingContext2D, isPowerOn: boolean): void {
  const speakerRightX = TUBE_CENTER_X + 26;
  const speakerWireY = BENCH_Y - 22;
  const termRedX = GEN_X + 24;
  const termBlackX = GEN_X + 46;
  const termY = GEN_Y + 132;

  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;

  // Dây đỏ (+)
  ctx.strokeStyle = isPowerOn ? '#DC2626' : '#B91C1C';
  ctx.beginPath();
  ctx.moveTo(termRedX, termY);
  ctx.bezierCurveTo(termRedX - 18, BENCH_Y + 2, speakerRightX + 42, BENCH_Y + 2, speakerRightX, speakerWireY - 4);
  ctx.stroke();

  // Dây đen (-)
  ctx.strokeStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(termBlackX, termY);
  ctx.bezierCurveTo(termBlackX - 10, BENCH_Y + 10, speakerRightX + 48, BENCH_Y + 8, speakerRightX, speakerWireY + 4);
  ctx.stroke();
}

/** Vẽ loa nhỏ đặt sát miệng dưới ống cộng hưởng + sóng âm phát ra */
function drawSpeaker(
  ctx: CanvasRenderingContext2D,
  isPowerOn: boolean,
  gain: number,
  phase: number
): void {
  const sx = TUBE_CENTER_X;
  const topY = TUBE_BOTTOM_Y + 14; // Sát miệng dưới ống

  // Hiệu ứng vòng sóng âm tỏa ra từ miệng ống khi đang phát
  if (isPowerOn) {
    const waveCount = 3;
    const baseColor = gain >= 0.9 ? '220, 38, 38' : '2, 132, 199';
    for (let i = 0; i < waveCount; i++) {
      const progress = ((phase * 0.25 + i / waveCount) % 1);
      const radius = 16 + progress * (26 + gain * 28);
      const alpha = (1 - progress) * (0.22 + gain * 0.45);
      ctx.strokeStyle = `rgba(${baseColor}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4 + gain * 1.4;
      ctx.beginPath();
      ctx.arc(sx, TUBE_BOTTOM_Y + 2, radius, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  }

  // Chân đế loa nằm trên đế giá đỡ
  ctx.fillStyle = '#1E293B';
  drawRoundedRect(ctx, sx - 28, topY + 22, 56, 20, 4);
  ctx.fill();

  // Thân hình nón loa hướng lên trên
  const coneGrad = ctx.createLinearGradient(sx - 34, topY, sx + 34, topY);
  coneGrad.addColorStop(0, '#334155');
  coneGrad.addColorStop(0.5, '#64748B');
  coneGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(sx - 34, topY + 4);
  ctx.lineTo(sx + 34, topY + 4);
  ctx.lineTo(sx + 22, topY + 24);
  ctx.lineTo(sx - 22, topY + 24);
  ctx.closePath();
  ctx.fill();

  // Màng loa dao động theo pha sóng âm
  const vibOffset = isPowerOn ? Math.cos(phase) * (1.2 + gain * 2.6) : 0;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(sx, topY + 4, 34, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isPowerOn && gain >= 0.9 ? '#F59E0B' : '#475569';
  ctx.beginPath();
  ctx.ellipse(sx, topY + 3 - vibOffset, 12, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Nhãn loa
  ctx.fillStyle = '#475569';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Loa phát âm', sx, BENCH_Y + 20);
  ctx.textAlign = 'left';
}

/** Vẽ ống trụ thủy tinh hữu cơ 670 mm, sóng dừng, gợi ý cộng hưởng, pít-tông và vạch chia mm */
function drawResonanceTubeAndWave(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  phase: number
): void {
  const pistonY = mmToY(s.pistonMm);

  // Nền trong suốt của ống trụ
  const tubeBg = ctx.createLinearGradient(TUBE_LEFT, 0, TUBE_RIGHT, 0);
  tubeBg.addColorStop(0, 'rgba(226, 232, 240, 0.55)');
  tubeBg.addColorStop(0.22, 'rgba(255, 255, 255, 0.85)');
  tubeBg.addColorStop(0.78, 'rgba(248, 250, 252, 0.75)');
  tubeBg.addColorStop(1, 'rgba(203, 213, 225, 0.55)');
  ctx.fillStyle = tubeBg;
  ctx.fillRect(TUBE_LEFT, TUBE_TOP_Y, TUBE_INNER_W, TUBE_BOTTOM_Y - TUBE_TOP_Y);

  // Hiệu ứng phát sáng nhẹ trong cột khí khi đạt cộng hưởng
  if (s.isPowerOn && s.pistonMm > 4 && s.response.gain > 0.65) {
    const glowIntensity = Math.max(0, (s.response.gain - 0.65) / 0.35);
    const glowGrad = ctx.createLinearGradient(TUBE_LEFT, pistonY, TUBE_RIGHT, TUBE_BOTTOM_Y);
    glowGrad.addColorStop(0, `rgba(2, 132, 199, ${(0.08 + glowIntensity * 0.16).toFixed(3)})`);
    glowGrad.addColorStop(0.5, `rgba(245, 158, 11, ${(glowIntensity * 0.16).toFixed(3)})`);
    glowGrad.addColorStop(1, `rgba(2, 132, 199, ${(0.08 + glowIntensity * 0.16).toFixed(3)})`);
    ctx.fillStyle = glowGrad;
    ctx.fillRect(TUBE_LEFT + 1, pistonY, TUBE_INNER_W - 2, TUBE_BOTTOM_Y - pistonY);
  }

  // Vẽ sóng dừng bên trong cột khí (từ 0 mm đến pistonMm)
  if (s.pistonMm > 2) {
    drawStandingWaveInsideColumn(ctx, s, phase, pistonY);
  }

  // Hiển thị gợi ý vị trí cộng hưởng (nếu giáo viên / học sinh bật)
  if (s.showHints) {
    const resonances = calcResonancePositions(s.effectiveSpeed, s.frequency, END_CORRECTION_MM);
    resonances.forEach((posMm, idx) => {
      const ry = mmToY(posMm);
      ctx.save();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(TUBE_LEFT - 14, ry);
      ctx.lineTo(TUBE_RIGHT + 4, ry);
      ctx.stroke();
      ctx.setLineDash([]);

      // Nhãn gợi ý gọn bên trái ống
      ctx.fillStyle = '#B45309';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`l${idx + 1}≈${Math.round(posMm)}`, TUBE_LEFT - 18, ry + 3.5);
      ctx.restore();
    });
  }

  // Vẽ pít-tông bên trong ống
  drawPiston(ctx, pistonY, s.isDragging, s.response.isResonant && s.isPowerOn);

  // Vẽ thành ống thủy tinh hữu cơ + hiệu ứng phản chiếu ánh sáng
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TUBE_LEFT, TUBE_TOP_Y);
  ctx.lineTo(TUBE_LEFT, TUBE_BOTTOM_Y);
  ctx.moveTo(TUBE_RIGHT, TUBE_TOP_Y);
  ctx.lineTo(TUBE_RIGHT, TUBE_BOTTOM_Y);
  ctx.stroke();

  // Viền phản sáng dọc thành ống thủy tinh
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(TUBE_LEFT + 4, TUBE_TOP_Y + 2, 4, TUBE_BOTTOM_Y - TUBE_TOP_Y - 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(TUBE_RIGHT - 9, TUBE_TOP_Y + 2, 3, TUBE_BOTTOM_Y - TUBE_TOP_Y - 4);

  // Miệng trên & miệng dưới dạng elip mảnh tạo cảm giác ống trụ 3D
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(TUBE_CENTER_X, TUBE_TOP_Y, TUBE_INNER_W / 2, 4, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = s.response.isResonant && s.isPowerOn ? '#0284C7' : '#334155';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(TUBE_CENTER_X, TUBE_BOTTOM_Y, TUBE_INNER_W / 2, 4.2, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Vạch chia độ mm dọc theo mép phải ống (0 đến 660 mm)
  drawTubeRulerScale(ctx, s.pistonMm);
}

/** Vẽ sóng dừng trực quan: hạt không khí dao động + đường bao biên độ xanh/đỏ + Nút/Bụng */
function drawStandingWaveInsideColumn(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  phase: number,
  pistonY: number
): void {
  const lambdaMm = calcWavelengthMm(s.effectiveSpeed, s.frequency);
  const kMm = (2 * Math.PI) / lambdaMm;

  // Biên độ trực quan phụ thuộc mức độ cộng hưởng & trạng thái nguồn
  const activeFactor = s.isPowerOn ? 0.24 + 0.76 * s.response.gain : 0;
  const maxEnvPx = 27 * activeFactor;
  const cosT = Math.cos(phase);

  ctx.save();
  ctx.beginPath();
  ctx.rect(TUBE_LEFT + 1.5, pistonY, TUBE_INNER_W - 3, TUBE_BOTTOM_Y - pistonY);
  ctx.clip();

  // A. Hạt không khí dao động dọc trục ống
  if (s.visualMode === 'particles' || s.visualMode === 'both') {
    const rowStepMm = 18;
    const cols = 5;
    const maxDispMm = 7.5 * activeFactor;

    for (let yMm = 8; yMm < s.pistonMm - 3; yMm += rowStepMm) {
      // Dịch chuyển dọc: u(y, t) = A * sin(k * (l - y)) * cos(wt) -> bằng 0 tại pít-tông (Nút sóng)
      const spatial = Math.sin(kMm * (s.pistonMm - yMm));
      const dispMm = maxDispMm * spatial * cosT;
      const drawY = mmToY(yMm + dispMm);

      // Mật độ áp suất (lệch pha π/2 so với dịch chuyển) giúp làm nổi màu hạt ở nút áp suất
      const ampRatio = Math.abs(spatial);
      ctx.fillStyle =
        s.isPowerOn && s.response.isResonant
          ? `rgba(2, 132, 199, ${(0.3 + ampRatio * 0.45).toFixed(2)})`
          : `rgba(71, 85, 105, ${(0.25 + ampRatio * 0.35).toFixed(2)})`;

      for (let c = 0; c < cols; c++) {
        const px = TUBE_LEFT + 11 + (c / (cols - 1)) * (TUBE_INNER_W - 22);
        ctx.beginPath();
        ctx.arc(px, drawY, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // B. Đường bao biên độ sóng dừng màu xanh (sóng tới/nhánh +) và đỏ (sóng phản xạ/nhánh -)
  if ((s.visualMode === 'envelope' || s.visualMode === 'both') && s.isPowerOn) {
    const steps = Math.max(24, Math.round(s.pistonMm / 3));

    // Đường trục cân bằng giữa ống
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(TUBE_CENTER_X, pistonY);
    ctx.lineTo(TUBE_CENTER_X, TUBE_BOTTOM_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tô nền mờ giữa 2 đường bao biên độ
    ctx.fillStyle = s.response.isResonant
      ? 'rgba(2, 132, 199, 0.13)'
      : 'rgba(2, 132, 199, 0.06)';
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const yPx = mmToY(yMm);
      const dx = maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm));
      if (i === 0) ctx.moveTo(TUBE_CENTER_X + dx, yPx);
      else ctx.lineTo(TUBE_CENTER_X + dx, yPx);
    }
    for (let i = steps; i >= 0; i--) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const yPx = mmToY(yMm);
      const dx = -maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm));
      ctx.lineTo(TUBE_CENTER_X + dx, yPx);
    }
    ctx.closePath();
    ctx.fill();

    // Đường bao tĩnh nét đứt (biên độ cực đại)
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const dx = maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm));
      if (i === 0) ctx.moveTo(TUBE_CENTER_X + dx, mmToY(yMm));
      else ctx.lineTo(TUBE_CENTER_X + dx, mmToY(yMm));
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const dx = -maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm));
      if (i === 0) ctx.moveTo(TUBE_CENTER_X + dx, mmToY(yMm));
      else ctx.lineTo(TUBE_CENTER_X + dx, mmToY(yMm));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Sóng dừng tức thời dao động theo cos(ωt) màu xanh dương và đỏ thẫm
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#0284C7';
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const dx = maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm)) * cosT;
      if (i === 0) ctx.moveTo(TUBE_CENTER_X + dx, mmToY(yMm));
      else ctx.lineTo(TUBE_CENTER_X + dx, mmToY(yMm));
    }
    ctx.stroke();

    ctx.strokeStyle = '#DC2626';
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const yMm = s.pistonMm - (i / steps) * s.pistonMm;
      const dx = -maxEnvPx * Math.sin(kMm * (s.pistonMm - yMm)) * cosT;
      if (i === 0) ctx.moveTo(TUBE_CENTER_X + dx, mmToY(yMm));
      else ctx.lineTo(TUBE_CENTER_X + dx, mmToY(yMm));
    }
    ctx.stroke();
  }

  ctx.restore();

  // Đánh dấu rõ vị trí Nút sóng (tại mặt pít-tông & bên trong cột khí) và Bụng sóng
  if (s.isPowerOn && s.pistonMm >= 40) {
    // Nút sóng: s = l - y = m * (λ/2)
    for (let m = 0; m < 8; m++) {
      const nodeMm = s.pistonMm - m * (lambdaMm / 2);
      if (nodeMm < 8) break;
      const ny = mmToY(nodeMm);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(TUBE_CENTER_X, ny, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Ghi nhãn Nút ở mặt pít-tông và các nút bên trong
      if (m === 0 || (ny > pistonY + 24 && ny < TUBE_BOTTOM_Y - 18)) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('Nút', TUBE_LEFT - 6, ny + 3);
      }
    }

    // Bụng sóng: s = l - y = (m + 0.5) * (λ/2)
    for (let m = 0; m < 8; m++) {
      const antiMm = s.pistonMm - (m + 0.5) * (lambdaMm / 2);
      if (antiMm < -END_CORRECTION_MM - 4) break;
      if (antiMm <= s.pistonMm - 18 && antiMm >= -6) {
        const clampedY = mmToY(Math.max(4, antiMm));
        ctx.fillStyle = '#DC2626';
        ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('Bụng', TUBE_LEFT - 6, clampedY + 3);
      }
    }
    ctx.textAlign = 'left';
  }
}

/** Vẽ pít-tông có 2 vòng đệm kín khí và vạch dấu đỏ đọc thước */
function drawPiston(
  ctx: CanvasRenderingContext2D,
  pistonY: number,
  isDragging: boolean,
  isResonant: boolean
): void {
  const pH = 30;
  const pTop = pistonY - pH;
  const pX = TUBE_LEFT + 2.5;
  const pW = TUBE_INNER_W - 5;

  // Thân pít-tông kim loại phay xước
  const pGrad = ctx.createLinearGradient(pX, 0, pX + pW, 0);
  pGrad.addColorStop(0, '#64748B');
  pGrad.addColorStop(0.3, '#E2E8F0');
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

  // Móc treo dây kéo trên đỉnh pít-tông
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(TUBE_CENTER_X, pTop - 3, 4.5, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Vạch dấu màu đỏ ngay mặt đáy phản xạ âm của pít-tông
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(TUBE_LEFT - 2, pistonY);
  ctx.lineTo(TUBE_RIGHT + 14, pistonY);
  ctx.stroke();

  // Mũi tên chỉ thị nhỏ sát thước đo
  ctx.fillStyle = isResonant ? '#DC2626' : '#DC2626';
  ctx.beginPath();
  ctx.moveTo(TUBE_RIGHT + 16, pistonY);
  ctx.lineTo(TUBE_RIGHT + 23, pistonY - 4);
  ctx.lineTo(TUBE_RIGHT + 23, pistonY + 4);
  ctx.closePath();
  ctx.fill();
}

/** Vẽ thước vạch chia độ 0 – 660 mm dọc theo mép phải ống trụ */
function drawTubeRulerScale(ctx: CanvasRenderingContext2D, pistonMm: number): void {
  const rulerX = TUBE_RIGHT + 3;

  // Nền dải thước đo mờ gọn gàng
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.fillRect(rulerX, SCALE_TOP_Y - 10, 44, TUBE_BOTTOM_Y - SCALE_TOP_Y + 20);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(rulerX, SCALE_TOP_Y - 10, 44, TUBE_BOTTOM_Y - SCALE_TOP_Y + 20);

  // Đơn vị mm ở đầu thước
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

  // Đánh dấu nhẹ vị trí đọc hiện tại
  const curY = mmToY(pistonMm);
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(rulerX, curY - 1, 13, 2);
}

/** Vẽ máy phát tần số dạng sin trên bàn thí nghiệm có màn hình LED */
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

  // Vỏ máy phát tần số dạng sin
  const bodyGrad = ctx.createLinearGradient(GEN_X, GEN_Y, GEN_X, GEN_Y + GEN_H);
  bodyGrad.addColorStop(0, '#334155');
  bodyGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = bodyGrad;
  drawRoundedRect(ctx, GEN_X, GEN_Y, GEN_W, GEN_H - 4, 9);
  ctx.fill();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Tên thiết bị trên mặt trước
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MÁY PHÁT TẦN SỐ DẠNG SIN', GEN_X + 14, GEN_Y + 20);

  // Màn hình LED hiển thị thông số
  const scrX = GEN_X + 14;
  const scrY = GEN_Y + 28;
  const scrW = GEN_W - 28;
  const scrH = 62;

  ctx.fillStyle = s.isPowerOn ? '#06151C' : '#0F172A';
  drawRoundedRect(ctx, scrX, scrY, scrW, scrH, 6);
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (s.isPowerOn) {
    // Số tần số LED màu xanh lơ/lục sắc nét
    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(`${s.frequency}`, scrX + 12, scrY + 34);

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('Hz', scrX + 86, scrY + 34);

    // Thông số phụ: nhiệt độ và dB
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillText(`T=${formatViNumber(s.temperature, 1)}°C`, scrX + 12, scrY + 52);
    ctx.fillStyle = s.response.isResonant ? '#FBBF24' : '#34D399';
    ctx.fillText(`${formatViNumber(s.response.db, 1)} dB`, scrX + 92, scrY + 52);

    // Dạng sóng sin thu nhỏ ngay trong màn hình LED
    const waveX0 = scrX + 146;
    const waveW = 72;
    const waveMidY = scrY + 31;
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= waveW; i += 2) {
      const t = i / waveW;
      const cy = waveMidY + Math.sin(t * Math.PI * 4 - phase * 1.4) * (6 + s.response.gain * 10);
      if (i === 0) ctx.moveTo(waveX0 + i, cy);
      else ctx.lineTo(waveX0 + i, cy);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = '#475569';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('--- Hz', scrX + 12, scrY + 34);
    ctx.font = '500 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Đang tắt nguồn (Bấm nút nguồn)', scrX + 12, scrY + 52);
  }

  // Hai giắc cắm tín hiệu ra loa (+ Đỏ, - Đen)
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
  drawTerminal(GEN_X + 24, GEN_Y + 132, '#DC2626', 'OUT+');
  drawTerminal(GEN_X + 52, GEN_Y + 132, '#0F172A', 'GND');

  // Núm xoay điều chỉnh tần số (xoay theo giá trị f)
  const knobX = GEN_X + 130;
  const knobY = GEN_Y + 122;
  const knobAngle =
    -Math.PI * 0.75 + ((s.frequency - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * Math.PI * 1.5;

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(knobX, knobY, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(knobX, knobY);
  ctx.lineTo(knobX + Math.sin(knobAngle) * 14, knobY - Math.cos(knobAngle) * 14);
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TẦN SỐ', knobX, knobY + 29);
  ctx.textAlign = 'left';

  // Công tắc nguồn tương tác trực tiếp trên máy phát
  ctx.fillStyle = s.isPowerOn ? '#059669' : '#475569';
  drawRoundedRect(ctx, GEN_POWER_BTN.x, GEN_POWER_BTN.y, GEN_POWER_BTN.w, GEN_POWER_BTN.h, 5);
  ctx.fill();
  ctx.strokeStyle = s.isPowerOn ? '#34D399' : '#64748B';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    s.isPowerOn ? 'BẬT' : 'TẮT',
    GEN_POWER_BTN.x + GEN_POWER_BTN.w / 2,
    GEN_POWER_BTN.y + 20
  );
  ctx.textAlign = 'left';
}

/**
 * Vẽ kính lúp quang học phóng to 3,8x vùng vạch chia độ tại vị trí pít-tông
 * giúp học sinh đọc chính xác đến từng 1 mm
 */
function drawMagnifierLoupe(ctx: CanvasRenderingContext2D, s: DrawState): void {
  const pistonY = mmToY(s.pistonMm);

  const boxW = 256;
  const boxH = 196;
  const boxX = 468;
  // Di chuyển mượt theo pít-tông nhưng giới hạn không đè lên máy phát tần số bên dưới
  const targetY = pistonY - boxH / 2;
  const boxY = Math.max(76, Math.min(242, targetY));

  // Đường gióng quang học nối từ vạch dấu pít-tông tới kính lúp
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

  // Tiêu đề trên khung kính lúp
  ctx.fillStyle = '#F1F5F9';
  ctx.beginPath();
  ctx.roundRect(boxX + 1, boxY + 1, boxW - 2, 28, [9, 9, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.font = '600 11.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Kính lúp đọc vạch chia (×3,8)', boxX + 12, boxY + 19);

  // Vùng hiển thị quang học phóng đại bên trong
  const viewX = boxX + 10;
  const viewY = boxY + 34;
  const viewW = boxW - 20;
  const viewH = 122;
  const centerY = viewY + viewH / 2;
  const zoomPxPerMm = 5.4; // Mỗi 1 mm rộng 5,4 px -> đọc rõ từng milimét!

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(viewX, viewY, viewW, viewH, 6);
  ctx.clip();

  // Nền kính lúp
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(viewX, viewY, viewW, viewH);

  // Phần thân ống trụ phóng to bên trái kính lúp
  const magTubeRight = viewX + 106;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.fillRect(viewX, viewY, magTubeRight - viewX, viewH);

  // Phần thân pít-tông phóng to nằm phía trên centerY
  const pGrad = ctx.createLinearGradient(viewX + 6, 0, magTubeRight - 4, 0);
  pGrad.addColorStop(0, '#94A3B8');
  pGrad.addColorStop(0.45, '#E2E8F0');
  pGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = pGrad;
  ctx.fillRect(viewX + 6, viewY, magTubeRight - viewX - 10, centerY - viewY);

  // Vòng đệm cao su đáy pít-tông phóng to
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(viewX + 5, centerY - 18, magTubeRight - viewX - 8, 9);

  // Thành ống thủy tinh phóng to
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(magTubeRight, viewY);
  ctx.lineTo(magTubeRight, viewY + viewH);
  ctx.stroke();

  // Vạch chia từng 1 mm phóng đại cực sắc nét
  const rulerStartX = magTubeRight + 4;
  const minVisibleMm = Math.max(0, Math.floor(s.pistonMm - 13));
  const maxVisibleMm = Math.min(TUBE_MAX_SCALE_MM, Math.ceil(s.pistonMm + 13));

  for (let mm = minVisibleMm; mm <= maxVisibleMm; mm++) {
    const ty = centerY - (mm - s.pistonMm) * zoomPxPerMm;
    const is10 = mm % 10 === 0;
    const is5 = mm % 5 === 0 && !is10;

    ctx.strokeStyle = is10 ? '#0F172A' : is5 ? '#334155' : '#64748B';
    ctx.lineWidth = is10 ? 1.8 : is5 ? 1.3 : 0.95;

    const tickLen = is10 ? 28 : is5 ? 19 : 11;
    ctx.beginPath();
    ctx.moveTo(rulerStartX, ty);
    ctx.lineTo(rulerStartX + tickLen, ty);
    ctx.stroke();

    if (is10) {
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(`${mm} mm`, rulerStartX + 34, ty + 4);
    } else if (is5) {
      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`${mm}`, rulerStartX + 24, ty + 3.5);
    }
  }

  // Đường vạch dấu chuẩn màu đỏ ở tâm kính lúp (ngay mặt đáy pít-tông)
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(viewX, centerY);
  ctx.lineTo(rulerStartX + 32, centerY);
  ctx.stroke();

  // Đánh dấu nhãn "Vạch dấu" bên trái
  ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
  ctx.font = '600 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Vạch dấu', viewX + 10, centerY + 13);

  ctx.restore();

  // Viền khung vùng kính lúp
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, viewX, viewY, viewW, viewH, 6);
  ctx.stroke();

  // Thanh số đọc chính xác dưới kính lúp
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.fillText(`l = ${s.pistonMm} mm`, boxX + 14, boxY + boxH - 13);

  ctx.textAlign = 'right';
  if (s.isPowerOn && s.response.isResonant) {
    ctx.fillStyle = '#B45309';
    ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('▲ CỘNG HƯỞNG!', boxX + boxW - 12, boxY + boxH - 14);
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText(`ĐCNN: 1 mm`, boxX + boxW - 12, boxY + boxH - 14);
  }
  ctx.textAlign = 'left';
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
