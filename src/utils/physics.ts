/**
 * Động cơ tính toán Vật lí cho Bài 15: Thực hành đo tốc độ truyền âm trong không khí
 * (Chương trình Vật lí 11 – Kết nối tri thức với cuộc sống)
 *
 * Giáo viên có thể dễ dàng tùy chỉnh các hằng số thí nghiệm ở phần đầu tệp này.
 */

import type { AcousticResponse, TrialRecord, VerificationResult } from '../types/lab';

/** Chiều dài tổng của ống trụ thủy tinh hữu cơ (mm) */
export const TUBE_TOTAL_MM = 670;

/** Phạm vi vạch chia độ trên ống (từ 0 mm đến 660 mm) */
export const TUBE_MAX_SCALE_MM = 660;

/**
 * Hiệu chỉnh đầu hở của ống trụ: Δl ≈ 0,3 * D (với đường kính trong D ≈ 35 mm).
 * Lưu ý sư phạm: Khi lấy hiệu d = l2 - l1, đại lượng Δl được triệt tiêu hoàn toàn!
 */
export const END_CORRECTION_MM = 10.5;

/** Giới hạn tần số máy phát dạng sin (Hz) */
export const FREQ_MIN = 200;
export const FREQ_MAX = 1000;
export const FREQ_DEFAULT = 500;

/** Giới hạn nhiệt độ không khí (°C) */
export const TEMP_MIN = 15;
export const TEMP_MAX = 40;
export const TEMP_DEFAULT = 25;

/**
 * Tính tốc độ truyền âm lí thuyết trong không khí khô theo nhiệt độ T (°C)
 * Công thức chuẩn: v = 331,4 + 0,6 * T (m/s)
 */
export function calcTheoreticalSpeed(tempC: number): number {
  return 331.4 + 0.6 * tempC;
}

/**
 * Tính tốc độ truyền âm thực tế trong mô phỏng (có thể kèm nhiễu ngẫu nhiên ±0,5%)
 */
export function calcEffectiveSpeed(
  tempC: number,
  realisticError: boolean,
  errorFactor: number
): number {
  const baseV = calcTheoreticalSpeed(tempC);
  if (!realisticError) return baseV;
  return baseV * (1 + errorFactor);
}

/**
 * Tính bước sóng âm λ (mm) từ tốc độ truyền âm v (m/s) và tần số f (Hz)
 */
export function calcWavelengthMm(speedMs: number, freqHz: number): number {
  return (speedMs / freqHz) * 1000;
}

/**
 * Tính danh sách tất cả các vị trí cộng hưởng l_k (mm) nằm trong khoảng [0, 660 mm]
 * Điều kiện sóng dừng 1 đầu cố định (pít-tông) - 1 đầu tự do (miệng ống):
 *   l_k = (2k + 1) * (λ / 4) - Δl_hiệu_chỉnh
 */
export function calcResonancePositions(
  speedMs: number,
  freqHz: number,
  endCorrectionMm: number = END_CORRECTION_MM,
  maxScaleMm: number = TUBE_MAX_SCALE_MM
): number[] {
  const lambdaMm = calcWavelengthMm(speedMs, freqHz);
  const positions: number[] = [];
  for (let k = 0; k < 12; k++) {
    const lk = ((2 * k + 1) * lambdaMm) / 4 - endCorrectionMm;
    if (lk > maxScaleMm) break;
    if (lk >= 0) {
      positions.push(lk);
    }
  }
  return positions;
}

/**
 * Tính đáp ứng cộng hưởng (hệ số khuếch đại biên độ và mức cường độ âm dB)
 * tại chiều dài cột khí l (mm).
 */
export function calcAcousticResponse(
  pistonMm: number,
  speedMs: number,
  freqHz: number,
  isPowerOn: boolean,
  endCorrectionMm: number = END_CORRECTION_MM
): AcousticResponse {
  const resonances = calcResonancePositions(speedMs, freqHz, endCorrectionMm);

  let nearestDistMm = Infinity;
  let nearestOrder: number | null = null;
  resonances.forEach((pos, idx) => {
    const dist = Math.abs(pistonMm - pos);
    if (dist < nearestDistMm) {
      nearestDistMm = dist;
      nearestOrder = idx + 1;
    }
  });

  if (!isPowerOn) {
    return {
      gain: 0,
      db: 36.0, // Tiếng ồn nền phòng thí nghiệm yên tĩnh
      isResonant: false,
      nearestDistMm,
      nearestOrder,
    };
  }

  const lEffMeters = Math.max(0, pistonMm + endCorrectionMm) / 1000;
  const waveNumber = (2 * Math.PI * freqHz) / speedMs;

  // Hệ số tắt dần ống cộng hưởng thực nghiệm (tạo đỉnh cộng hưởng sắc nét 1-2 mm)
  const damping = 0.088;
  const cosVal = Math.cos(waveNumber * lEffMeters);
  const raw = 1 / Math.sqrt(cosVal * cosVal + damping * damping);
  const rawMax = 1 / damping;
  const rawMin = 1 / Math.sqrt(1 + damping * damping);

  const gain = Math.max(0, Math.min(1, (raw - rawMin) / (rawMax - rawMin)));
  // Mức cường độ âm từ ~56 dB (ngoài cộng hưởng) tăng vọt lên 88 dB (cộng hưởng cực đại)
  const db = 56.0 + 32.0 * Math.pow(gain, 0.85);
  const isResonant = gain >= 0.91;

  return {
    gain,
    db,
    isResonant,
    nearestDistMm,
    nearestOrder,
  };
}

/**
 * Tính khoảng cách giữa 2 vị trí cộng hưởng liên tiếp d = l2 - l1 (mm)
 */
export function calcTrialDistanceMm(trial: TrialRecord): number | null {
  if (trial.l1 === null || trial.l2 === null) return null;
  return trial.l2 - trial.l1;
}

/**
 * Tính tốc độ truyền âm từ 1 lần đo: v = 2 * d(m) * f(Hz)
 */
export function calcTrialSpeedMs(trial: TrialRecord): number | null {
  const dMm = calcTrialDistanceMm(trial);
  if (dMm === null || dMm <= 0) return null;
  return 2 * (dMm / 1000) * trial.frequency;
}

/**
 * Kiểm tra & đối chiếu kết quả tốc độ truyền âm do học sinh tự tính
 */
export function verifyStudentResult(
  studentInputRaw: string,
  trials: TrialRecord[],
  currentTempC: number,
  effectiveSimV: number,
  realisticErrorEnabled: boolean
): { error?: string; result?: VerificationResult } {
  const normalized = studentInputRaw.trim().replace(',', '.');
  const studentV = Number.parseFloat(normalized);

  if (!normalized || Number.isNaN(studentV) || studentV <= 0) {
    return {
      error: 'Vui lòng nhập một số dương hợp lệ cho tốc độ truyền âm v (đơn vị m/s), ví dụ: 346,4.',
    };
  }

  const validTrials = trials.filter((t) => {
    const v = calcTrialSpeedMs(t);
    return v !== null && v > 0;
  });

  if (validTrials.length === 0) {
    return {
      error:
        'Chưa có lần đo hợp lệ nào trong Bảng 15.1 (cần ghi nhận cả l₁ và l₂ với l₂ > l₁) trước khi đối chiếu.',
    };
  }

  const computedSpeeds = validTrials.map((t) => calcTrialSpeedMs(t)!);
  const computedTableV =
    computedSpeeds.reduce((sum, val) => sum + val, 0) / computedSpeeds.length;

  const avgTemp =
    validTrials.reduce((sum, t) => sum + t.temperature, 0) / validTrials.length;
  const theoreticalV = calcTheoreticalSpeed(validTrials.length > 0 ? avgTemp : currentTempC);

  const deviationPercent = (Math.abs(studentV - theoreticalV) / theoreticalV) * 100;
  const formulaDiffPercent = (Math.abs(studentV - computedTableV) / computedTableV) * 100;

  const diagnostics: string[] = [];

  // Phát hiện các lỗi phổ biến của học sinh THPT
  if (studentV > 10000) {
    diagnostics.push(
      'Lỗi đổi đơn vị: Bạn có thể đã quên đổi khoảng cách d từ mm sang m (cần chia cho 1000 trước khi áp dụng v = 2·d·f).'
    );
  } else if (Math.abs(studentV - computedTableV / 2) / (computedTableV / 2) < 0.08) {
    diagnostics.push(
      'Lỗi công thức: Kết quả gần bằng một nửa giá trị đúng — lưu ý d = l₂ − l₁ = λ/2 nên λ = 2·d và v = 2·d·f (không quên hệ số 2).'
    );
  } else if (formulaDiffPercent > 1.5) {
    diagnostics.push(
      `Kết quả bạn nhập (${studentV.toFixed(1)} m/s) khác ${formulaDiffPercent.toFixed(1)}% so với giá trị tính từ Bảng 15.1 (${computedTableV.toFixed(1)} m/s). Hãy kiểm tra lại phép nhân v = 2·d·f.`
    );
  } else {
    diagnostics.push(
      `Phép tính từ số liệu bảng chính xác (khớp với công thức v = 2·d·f = ${computedTableV.toFixed(1)} m/s).`
    );
  }

  // Kiểm tra xem học sinh có đo nhầm 2 vị trí cộng hưởng không liên tiếp không
  if (computedTableV > theoreticalV * 1.75) {
    diagnostics.push(
      'Khoảng cách d đo được gấp khoảng 2 lần λ/2: có thể bạn đã bỏ qua một vị trí cộng hưởng ở giữa l₁ và l₂.'
    );
  } else if (computedTableV < theoreticalV * 0.65) {
    diagnostics.push(
      'Khoảng cách d đo được quá nhỏ so với λ/2: hãy dò lại đỉnh cực đại mức cường độ âm (dB) thứ nhất và thứ hai liên tiếp.'
    );
  }

  let status: VerificationResult['status'];
  let headline: string;
  if (deviationPercent <= 1.5 && formulaDiffPercent <= 1.5) {
    status = 'excellent';
    headline = 'Kết quả rất chính xác — Đạt yêu cầu thí nghiệm';
  } else if (deviationPercent <= 4.0 && formulaDiffPercent <= 2.5) {
    status = 'acceptable';
    headline = 'Kết quả chấp nhận được — Có sai số nhỏ trong giới hạn thực hành';
  } else {
    status = 'needs_review';
    headline = 'Sai lệch lớn — Cần kiểm tra lại vị trí cộng hưởng hoặc phép tính';
  }

  const errorSources: string[] = [
    `Hiệu chỉnh đầu ống (Δl ≈ ${END_CORRECTION_MM.toFixed(1)} mm): Bụng sóng nằm hơi nhô ra ngoài miệng dưới ống, nhưng khi lấy hiệu d = l₂ − l₁ thì sai số hệ thống Δl đã được triệt tiêu.`,
    'Sai số dụng cụ & đọc vạch chia độ: Độ chia nhỏ nhất của thước trên ống là 1 mm nên sai số đọc có thể đạt ±0,5 mm đến ±1 mm cho mỗi lần đọc l₁, l₂.',
    'Sai số xác định cực đại cộng hưởng: Gần đỉnh cộng hưởng, mức cường độ âm thay đổi chậm nên dễ lệch 1–2 mm nếu không tinh chỉnh bước 1 mm.',
    realisticErrorEnabled
      ? 'Nhiễu môi trường thực tế đang bật (±0,5%): Độ ẩm, luồng khí và dao động nhiệt độ làm tốc độ truyền âm thực tế dao động nhẹ quanh giá trị lí thuyết.'
      : 'Ảnh hưởng nhiệt độ phòng: Tốc độ truyền âm phụ thuộc tuyến tính vào nhiệt độ không khí theo hệ thức v = 331,4 + 0,6·T (m/s).',
  ];

  return {
    result: {
      status,
      headline,
      studentV,
      computedTableV,
      theoreticalV,
      effectiveSimV,
      deviationPercent,
      formulaDiffPercent,
      diagnostics,
      errorSources,
    },
  };
}

/** Định dạng số kiểu Việt Nam (dấu phẩy thập phân) */
export function formatViNumber(val: number, decimals = 1): string {
  return val.toFixed(decimals).replace('.', ',');
}
