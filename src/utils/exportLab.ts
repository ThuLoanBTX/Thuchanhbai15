/**
 * Công cụ xuất kết quả thí nghiệm ra ảnh PNG (để nộp lên Padlet)
 * và bảng tính CSV chuẩn UTF-8 BOM (mở trực tiếp tiếng Việt trên Excel).
 */

import type { TrialRecord, VerificationResult } from '../types/lab';
import {
  calcTheoreticalSpeed,
  calcTrialDistanceMm,
  calcTrialSpeedMs,
  formatViNumber,
} from './physics';

interface ExportPayload {
  studentName: string;
  studentClass: string;
  frequency: number;
  temperature: number;
  pistonMm: number;
  trials: TrialRecord[];
  studentVInput: string;
  verification: VerificationResult | null;
  realisticError: boolean;
}

/** Xuất bảng số liệu 15.1 ra file CSV chuẩn tiếng Việt */
export function exportReportCsv(payload: ExportPayload): void {
  const {
    studentName,
    studentClass,
    temperature,
    trials,
    studentVInput,
    verification,
    realisticError,
  } = payload;

  const lines: string[] = [];
  lines.push('"BÁO CÁO THỰC HÀNH BÀI 15: ĐO TỐC ĐỘ TRUYỀN ÂM TRONG KHÔNG KHÍ (VẬT LÍ 11 - KNTT)"');
  lines.push(`"Họ và tên học sinh","${(studentName || 'Chưa nhập').replace(/"/g, '""')}"`);
  lines.push(`"Lớp","${(studentClass || 'Chưa nhập').replace(/"/g, '""')}"`);
  lines.push(`"Thời gian xuất","${new Date().toLocaleString('vi-VN')}"`);
  lines.push(`"Nhiệt độ không khí T (°C)","${temperature.toFixed(1)}"`);
  lines.push(
    `"Tốc độ truyền âm lí thuyết v = 331.4 + 0.6*T (m/s)","${calcTheoreticalSpeed(temperature).toFixed(2)}"`
  );
  lines.push(`"Chế độ mô phỏng sai số thực tế","${realisticError ? 'Bật (±0,5%)' : 'Tắt'}"`);
  lines.push('');
  lines.push('"BẢNG 15.1. KẾT QUẢ ĐO CHIỀU DÀI CỘT KHÍ CỘNG HƯỞNG"');
  lines.push('"Lần đo","Tần số f (Hz)","Nhiệt độ T (°C)","l1 (mm)","l2 (mm)","d = l2 - l1 (mm)","v = 2*d*f (m/s)"');

  trials.forEach((t) => {
    const d = calcTrialDistanceMm(t);
    const v = calcTrialSpeedMs(t);
    lines.push(
      [
        t.index,
        t.frequency,
        t.temperature.toFixed(1),
        t.l1 !== null ? t.l1 : '',
        t.l2 !== null ? t.l2 : '',
        d !== null ? d : '',
        v !== null ? v.toFixed(2) : '',
      ].join(',')
    );
  });

  lines.push('');
  lines.push(`"Kết quả v học sinh tự tính (m/s)","${studentVInput || 'Chưa nhập'}"`);
  if (verification) {
    lines.push(`"Đánh giá","${verification.headline}"`);
    lines.push(`"Sai lệch so với lí thuyết (%)","${verification.deviationPercent.toFixed(2)}%"`);
  }

  // Thêm UTF-8 BOM để Excel hiển thị chuẩn dấu tiếng Việt
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bai15_DoTocDoTruyenAm_${formatFileTimestamp()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Xuất phiếu kết quả thí nghiệm hoàn chỉnh dạng ảnh PNG sắc nét (1600 x 980 px)
 * kết hợp hình chụp trực tiếp từ Canvas thí nghiệm + Bảng 15.1 + kết quả đối chiếu.
 */
export function exportReportPng(
  apparatusCanvas: HTMLCanvasElement | null,
  payload: ExportPayload
): void {
  const W = 1600;
  const H = 980;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  // Nền trắng phòng thí nghiệm
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // Header phiếu báo cáo
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, W, 94);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PHIẾU KẾT QUẢ THỰC HÀNH — BÀI 15: ĐO TỐC ĐỘ TRUYỀN ÂM TRONG KHÔNG KHÍ', 40, 44);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
  const studentInfo = `Học sinh: ${payload.studentName || '........................'}   |   Lớp: ${payload.studentClass || '........'}   |   Vật lí 11 – Kết nối tri thức   |   Ngày: ${new Date().toLocaleString('vi-VN')}`;
  ctx.fillText(studentInfo, 40, 74);

  // Khung trái: Ảnh chụp bộ thí nghiệm từ Canvas
  const leftX = 36;
  const leftY = 122;
  const leftW = 720;
  const leftH = 822;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  roundRect(ctx, leftX, leftY, leftW, leftH, 12);
  ctx.fill();
  ctx.stroke();

  if (apparatusCanvas) {
    // Giữ đúng tỉ lệ khung hình khi vẽ ảnh chụp Canvas
    const srcRatio = apparatusCanvas.width / apparatusCanvas.height;
    const pad = 16;
    const availW = leftW - pad * 2;
    const availH = leftH - pad * 2;
    let drawW = availW;
    let drawH = drawW / srcRatio;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * srcRatio;
    }
    const dx = leftX + (leftW - drawW) / 2;
    const dy = leftY + (leftH - drawH) / 2;
    ctx.drawImage(apparatusCanvas, dx, dy, drawW, drawH);
  }

  // Khung phải: Thông số + Bảng 15.1 + Đối chiếu
  const rightX = 784;
  const rightW = W - rightX - 36;

  // 1. Thông số thí nghiệm
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  roundRect(ctx, rightX, 122, rightW, 130, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('1. Thông số cài đặt hiện tại', rightX + 24, 156);

  const vTheory = calcTheoreticalSpeed(payload.temperature);
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#334155';
  ctx.fillText(`• Tần số f = ${payload.frequency} Hz`, rightX + 24, 190);
  ctx.fillText(`• Chiều dài cột khí l = ${payload.pistonMm} mm`, rightX + 360, 190);
  ctx.fillText(
    `• Nhiệt độ T = ${formatViNumber(payload.temperature, 1)} °C`,
    rightX + 24,
    222
  );
  ctx.fillText(
    `• v lí thuyết = ${formatViNumber(vTheory, 1)} m/s`,
    rightX + 360,
    222
  );

  // 2. Bảng 15.1
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  roundRect(ctx, rightX, 272, rightW, 300, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2. Bảng 15.1 — Kết quả đo vị trí cộng hưởng âm', rightX + 24, 308);

  const cols = [
    { label: 'Lần đo', x: rightX + 24, w: 80 },
    { label: 'f (Hz)', x: rightX + 114, w: 90 },
    { label: 'l₁ (mm)', x: rightX + 214, w: 105 },
    { label: 'l₂ (mm)', x: rightX + 328, w: 105 },
    { label: 'd = l₂−l₁ (mm)', x: rightX + 442, w: 150 },
    { label: 'v = 2·d·f (m/s)', x: rightX + 602, w: 155 },
  ];

  // Thanh tiêu đề bảng
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(rightX + 18, 326, rightW - 36, 38);
  ctx.fillStyle = '#334155';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  cols.forEach((c) => ctx.fillText(c.label, c.x, 350));

  // Các dòng dữ liệu (3 lần đo)
  payload.trials.forEach((t, i) => {
    const rowY = 364 + i * 50;
    ctx.strokeStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(rightX + 18, rowY + 50);
    ctx.lineTo(rightX + rightW - 18, rowY + 50);
    ctx.stroke();

    const d = calcTrialDistanceMm(t);
    const v = calcTrialSpeedMs(t);

    ctx.fillStyle = '#0F172A';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText(`Lần ${t.index}`, cols[0].x, rowY + 32);
    ctx.fillText(`${t.frequency}`, cols[1].x, rowY + 32);
    ctx.fillText(t.l1 !== null ? `${t.l1}` : '—', cols[2].x, rowY + 32);
    ctx.fillText(t.l2 !== null ? `${t.l2}` : '—', cols[3].x, rowY + 32);
    ctx.fillText(d !== null ? `${d}` : '—', cols[4].x, rowY + 32);
    ctx.fillStyle = v !== null ? '#0284C7' : '#94A3B8';
    ctx.fillText(v !== null ? formatViNumber(v, 1) : '—', cols[5].x, rowY + 32);
  });

  // Trung bình
  const validSpeeds = payload.trials
    .map((t) => calcTrialSpeedMs(t))
    .filter((v): v is number => v !== null);
  const avgV =
    validSpeeds.length > 0
      ? validSpeeds.reduce((a, b) => a + b, 0) / validSpeeds.length
      : null;
  ctx.fillStyle = '#334155';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    avgV !== null
      ? `Giá trị trung bình từ Bảng 15.1: v̄ = ${formatViNumber(avgV, 2)} m/s`
      : 'Chưa đủ dữ liệu l₁ và l₂ để tính giá trị trung bình.',
    rightX + 24,
    546
  );

  // 3. Kết quả kiểm tra & đối chiếu
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  roundRect(ctx, rightX, 592, rightW, 352, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('3. Kiểm tra & Đối chiếu kết quả của học sinh', rightX + 24, 628);

  if (payload.verification) {
    const ver = payload.verification;
    const accent =
      ver.status === 'excellent'
        ? '#059669'
        : ver.status === 'acceptable'
          ? '#D97706'
          : '#DC2626';

    ctx.fillStyle = accent;
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(ver.headline, rightX + 24, 664);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(
      `v học sinh tính: ${formatViNumber(ver.studentV, 1)} m/s   |   v lí thuyết: ${formatViNumber(ver.theoreticalV, 1)} m/s   |   Sai lệch: ${formatViNumber(ver.deviationPercent, 2)}%`,
      rightX + 24,
      698
    );

    ctx.fillStyle = '#334155';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Phân tích & nguyên nhân sai số:', rightX + 24, 738);

    ctx.font = '400 13.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#475569';
    let textY = 766;
    const notes = [...ver.diagnostics, ...ver.errorSources.slice(0, 2)];
    for (const note of notes) {
      textY = drawWrappedText(ctx, `• ${note}`, rightX + 24, textY, rightW - 48, 21);
      textY += 6;
      if (textY > 920) break;
    }
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      `Giá trị học sinh đã nhập: ${payload.studentVInput ? `${payload.studentVInput} m/s` : 'Chưa nhập'}`,
      rightX + 24,
      668
    );
    ctx.fillText(
      'Hãy bấm nút "Kiểm tra & Đối chiếu kết quả" trước khi xuất ảnh để hiển thị phân tích sai số.',
      rightX + 24,
      700
    );
  }

  const link = document.createElement('a');
  link.download = `PhieuThucHanh_Bai15_${formatFileTimestamp()}.png`;
  link.href = out.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function roundRect(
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

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let currY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + ' ';
    if (ctx.measureText(testLine).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, currY);
      line = words[i] + ' ';
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, currY);
    currY += lineHeight;
  }
  return currY;
}

function formatFileTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/**
 * Tải về 1 file HTML duy nhất (tích hợp sẵn Tailwind CSS & JavaScript thuần)
 * để giáo viên/học sinh mở trực tiếp trên trình duyệt hoặc chia sẻ qua Zalo, Drive, LMS.
 */
export async function downloadStandaloneHtml(): Promise<void> {
  const baseUrl = import.meta.env.BASE_URL || './';
  const targetUrl = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}bai-15-do-toc-do-truyen-am.html`;
  const response = await fetch(targetUrl);
  if (!response.ok) {
    throw new Error('Không tìm thấy tệp HTML độc lập.');
  }
  const htmlText = await response.text();
  const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Bai15_DoTocDoTruyenAm.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

