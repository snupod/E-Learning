/** Track continuous normal-speed playback; seeks never advance the checkpoint. */
export class VideoWatch {
  position = 0;
  private checkedAt = performance.now();
  playing() {
    this.checkedAt = performance.now();
  }
  update(position: number, advancing: boolean): boolean {
    const now = performance.now();
    const elapsed = Math.max(0, (now - this.checkedAt) / 1000);
    this.checkedAt = now;
    if (
      !Number.isFinite(position) ||
      position < this.position - 0.4 ||
      position > this.position + (advancing ? elapsed : 0) + 0.4
    )
      return false;
    this.position = position;
    return true;
  }
  finished(duration: number) {
    return Number.isFinite(duration) && duration > 0 && this.position >= duration - 0.4;
  }
}
