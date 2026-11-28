/**
 * Bộ phát âm thanh dạng sóng sin thời gian thực bằng Web Audio API
 * Tự động điều chỉnh tần số f (Hz) và độ to theo mức độ cộng hưởng cột khí.
 * Có cơ chế tăng/giảm biên độ mượt (ramp) tránh tiếng lách tách (click/pop).
 */

export class AcousticAudioEngine {
  private ctx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private isInitialized = false;

  /** Khởi tạo AudioContext sau tương tác người dùng (tuân thủ chính sách trình duyệt) */
  private ensureInit(initialFreq: number): void {
    if (this.isInitialized && this.ctx) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(initialFreq, ctx.currentTime);

    // Bộ lọc thông thấp nhẹ giúp âm sin dịu tai khi dùng trong lớp học
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, ctx.currentTime);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.ctx = ctx;
    this.oscillator = osc;
    this.filterNode = filter;
    this.gainNode = gain;
    this.isInitialized = true;
  }

  /** Cập nhật trạng thái âm thanh theo nguồn bật/tắt, tắt tiếng, tần số và hệ số cộng hưởng */
  public update(params: {
    isPowerOn: boolean;
    isMuted: boolean;
    frequency: number;
    resonanceGain: number;
  }): void {
    const { isPowerOn, isMuted, frequency, resonanceGain } = params;

    if (isPowerOn && !isMuted) {
      this.ensureInit(frequency);
    }

    if (!this.ctx || !this.oscillator || !this.gainNode) return;

    if (this.ctx.state === 'suspended' && isPowerOn && !isMuted) {
      this.ctx.resume().catch(() => {
        // Trình duyệt có thể chặn nếu chưa có thao tác trực tiếp
      });
    }

    const now = this.ctx.currentTime;
    this.oscillator.frequency.setTargetAtTime(frequency, now, 0.018);

    // Mức âm lượng an toàn: khi ngoài cộng hưởng nghe nhỏ êm, tại cộng hưởng to rõ nét
    const targetGain =
      isPowerOn && !isMuted ? 0.028 + 0.22 * Math.pow(resonanceGain, 1.35) : 0.0001;

    this.gainNode.gain.setTargetAtTime(targetGain, now, 0.035);
  }

  /** Giải phóng tài nguyên khi component unmount */
  public dispose(): void {
    try {
      this.oscillator?.stop();
      this.oscillator?.disconnect();
      this.filterNode?.disconnect();
      this.gainNode?.disconnect();
      if (this.ctx && this.ctx.state !== 'closed') {
        this.ctx.close();
      }
    } catch {
      // Bỏ qua lỗi khi đã đóng
    } finally {
      this.ctx = null;
      this.oscillator = null;
      this.filterNode = null;
      this.gainNode = null;
      this.isInitialized = false;
    }
  }
}
