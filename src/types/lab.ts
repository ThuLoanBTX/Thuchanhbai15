/**
 * Định nghĩa các kiểu dữ liệu cho thí nghiệm ảo
 * Bài 15: Thực hành đo tốc độ truyền âm trong không khí (Vật lí 11 - KNTT)
 */

export type WaveVisualMode = 'both' | 'envelope' | 'particles';

export interface TrialRecord {
  /** Số thứ tự lần đo (1, 2, 3) */
  index: number;
  /** Tần số máy phát lúc đo (Hz) */
  frequency: number;
  /** Nhiệt độ không khí lúc đo (°C) */
  temperature: number;
  /** Vị trí cộng hưởng lần 1: l1 (mm) */
  l1: number | null;
  /** Vị trí cộng hưởng lần 2: l2 (mm) */
  l2: number | null;
}

export interface AcousticResponse {
  /** Hệ số cộng hưởng chuẩn hóa từ 0 đến 1 */
  gain: number;
  /** Mức cường độ âm tại miệng ống (dB) */
  db: number;
  /** Có đang nằm trong vùng cộng hưởng cực đại hay không */
  isResonant: boolean;
  /** Khoảng cách tới vị trí cộng hưởng gần nhất (mm) */
  nearestDistMm: number;
  /** Chỉ số bậc cộng hưởng gần nhất (1, 2, 3...) */
  nearestOrder: number | null;
}

export type VerificationStatus = 'excellent' | 'acceptable' | 'needs_review';

export interface VerificationResult {
  status: VerificationStatus;
  headline: string;
  studentV: number;
  computedTableV: number;
  theoreticalV: number;
  effectiveSimV: number;
  /** Sai lệch của học sinh so với giá trị lí thuyết (%) */
  deviationPercent: number;
  /** Sai lệch tính toán của học sinh so với công thức từ bảng (%) */
  formulaDiffPercent: number;
  /** Nhận xét chẩn đoán cụ thể (lỗi đổi đơn vị, lỗi bỏ qua bậc cộng hưởng...) */
  diagnostics: string[];
  /** Gợi ý giải thích nguyên nhân sai số thực nghiệm */
  errorSources: string[];
}
