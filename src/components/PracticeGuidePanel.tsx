/**
 * Bảng hướng dẫn học sinh từng bước thực hiện thí nghiệm Bài 15 trên mô phỏng.
 * Tự động theo dõi tiến độ thao tác trực tiếp của học sinh (6 bước chuẩn SGK Vật lí 11 - KNTT)
 * và cho phép thu gọn/mở rộng gọn gàng ngay dưới khu vực bộ thí nghiệm.
 */

import React from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle } from 'lucide-react';
import type { TrialRecord, VerificationResult } from '../types/lab';
import { calcTrialDistanceMm } from '../utils/physics';

interface PracticeGuidePanelProps {
  isPowerOn: boolean;
  trials: TrialRecord[];
  verification: VerificationResult | null;
  hasExported: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

interface GuideStep {
  step: number;
  title: string;
  action: string;
  observation: string;
  completed: boolean;
  progressNote?: string;
}

export const PracticeGuidePanel: React.FC<PracticeGuidePanelProps> = ({
  isPowerOn,
  trials,
  verification,
  hasExported,
  isExpanded,
  onToggleExpand,
}) => {
  const hasAnyL1 = trials.some((t) => t.l1 !== null);
  const completedTrialsCount = trials.filter((t) => {
    const d = calcTrialDistanceMm(t);
    return d !== null && d > 0;
  }).length;

  const steps: GuideStep[] = [
    {
      step: 1,
      title: 'Thiết lập nguồn âm & môi trường',
      action:
        'Bấm "Bật máy phát tần số", chọn tần số f ổn định (khuyến nghị 500–800 Hz) và kiểm tra nhiệt độ T (°C). Có thể bấm "Tắt tiếng" nếu thực hành trong lớp.',
      observation:
        'Màn hình LED hiện tần số f, dao động kí có sóng sin và cột khí bắt đầu xuất hiện sóng dừng.',
      completed: isPowerOn || hasAnyL1 || completedTrialsCount > 0,
    },
    {
      step: 2,
      title: 'Dò & ghi nhận vị trí cộng hưởng lần 1 (l₁)',
      action:
        'Kéo pít-tông từ dưới lên trên (hoặc dùng thanh trượt / phím ↑ ↓ chỉnh từng 1 mm) tới khi đồng hồ dB đạt cực đại đầu tiên, sau đó bấm "Ghi nhận l₁".',
      observation:
        'Đọc chính xác đến 1 mm qua Kính lúp tại vạch dấu đỏ. Mặt pít-tông luôn là Nút sóng, miệng dưới ống gần Bụng sóng.',
      completed: hasAnyL1,
    },
    {
      step: 3,
      title: 'Dò & ghi nhận vị trí cộng hưởng lần 2 (l₂)',
      action:
        'Tiếp tục kéo pít-tông lên cao hơn tới cực đại mức cường độ âm (dB) kế tiếp, tinh chỉnh ±1 mm để đạt đỉnh lớn nhất rồi bấm "Ghi nhận l₂".',
      observation:
        'Chọn đúng 2 vị trí cộng hưởng liên tiếp (l₂ > l₁). Hệ thống tự tính d = l₂ − l₁ = λ/2 giúp triệt tiêu sai số đầu ống Δl.',
      completed: completedTrialsCount >= 1,
    },
    {
      step: 4,
      title: 'Lặp lại đo để tăng độ chính xác (2–3 lần)',
      action:
        'Chuyển sang thẻ "Lần 2", "Lần 3" ở Bảng 15.1 (có thể giữ nguyên f hoặc đổi sang f = 600 Hz, 700 Hz) rồi lặp lại Bước 2 và Bước 3.',
      observation:
        'Khi giữ nguyên tần số f, khoảng cách d = l₂ − l₁ giữa các lần đo phải xấp xỉ bằng nhau.',
      completed: completedTrialsCount >= 2,
      progressNote: `Đã đo ${completedTrialsCount}/3 lần`,
    },
    {
      step: 5,
      title: 'Tự tính tốc độ truyền âm v & Đối chiếu',
      action:
        'Đổi d từ mm sang m (chia cho 1000), tính v = 2 · d · f (m/s), nhập kết quả vào ô phía dưới Bảng 15.1 và bấm "Kiểm tra & Đối chiếu kết quả".',
      observation:
        'So sánh giá trị đo được với v lí thuyết = 331,4 + 0,6·T (m/s), xem % sai lệch và phần giải thích nguyên nhân sai số.',
      completed: verification !== null,
    },
    {
      step: 6,
      title: 'Xuất phiếu kết quả nộp bài',
      action:
        'Nhập Họ tên và Lớp ở cuối Bảng 15.1, sau đó bấm "Xuất ảnh PNG" (hoặc "Xuất file CSV") để tải phiếu thực hành nộp lên Padlet của lớp.',
      observation:
        'Ảnh PNG tự động lưu ảnh chụp bộ thí nghiệm, Bảng 15.1 và bảng đối chiếu sai số.',
      completed: hasExported,
    },
  ];

  const completedCount = steps.filter((s) => s.completed).length;

  return (
    <section
      id="huong-dan-thuc-hanh"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Thanh tiêu đề bảng hướng dẫn (có thể thu gọn/mở rộng) */}
      <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-100">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">
            Bảng hướng dẫn học sinh thực hiện các bước thực hành
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            Tiến độ thực hành: {completedCount}/{steps.length} bước · Tự động cập nhật theo thao tác
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isExpanded ? (
            <>
              Thu gọn
              <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Mở bảng
              <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      {/* Bảng chi tiết 6 bước thực hành */}
      {isExpanded && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3 w-16 whitespace-nowrap">Bước</th>
                <th className="py-2.5 px-3 min-w-[210px]">Thao tác trên mô phỏng</th>
                <th className="py-2.5 px-3 min-w-[200px]">Quan sát &amp; Lưu ý vật lí</th>
                <th className="py-2.5 px-3 w-28 text-center whitespace-nowrap">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {steps.map((item) => (
                <tr
                  key={item.step}
                  className={item.completed ? 'bg-emerald-50/35' : 'bg-white hover:bg-slate-50/70'}
                >
                  <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    Bước {item.step}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 leading-relaxed">
                    <div className="font-semibold text-slate-900 mb-0.5">{item.title}</div>
                    <div>{item.action}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 leading-relaxed">
                    {item.observation}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    {item.completed ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Đã xong
                      </span>
                    ) : (
                      <div className="inline-flex flex-col items-center gap-0.5 text-slate-400">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                          <Circle className="w-3.5 h-3.5 shrink-0" />
                          Chờ làm
                        </span>
                        {item.progressNote && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {item.progressNote}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
