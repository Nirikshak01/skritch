/**
 * Live Sketch Animation Engine
 * Tracks per-node staggered stroke-by-stroke ink reveal (~280-360ms per component).
 */
export class SketchAnimator {
  private startTimes = new Map<string, number>();
  private readonly durationMs = 340;
  private readonly staggerMs = 45;

  syncNodes(nodeOrder: string[], now: number): boolean {
    let added = false;
    let newIndex = 0;

    // Remove stale IDs
    const activeSet = new Set(nodeOrder);
    for (const id of this.startTimes.keys()) {
      if (!activeSet.has(id)) {
        this.startTimes.delete(id);
      }
    }

    for (const id of nodeOrder) {
      if (!this.startTimes.has(id)) {
        this.startTimes.set(id, now + newIndex * this.staggerMs);
        newIndex++;
        added = true;
      }
    }
    return added;
  }

  replayAll(nodeOrder: string[], now: number): void {
    this.startTimes.clear();
    for (let i = 0; i < nodeOrder.length; i++) {
      this.startTimes.set(nodeOrder[i], now + i * this.staggerMs);
    }
  }

  clear(): void {
    this.startTimes.clear();
  }

  /**
   * Returns eased progress in [0, 1] for a given node.
   */
  getProgress(nodeId: string, now: number): number {
    const start = this.startTimes.get(nodeId);
    if (start === undefined) return 1;
    if (now <= start) return 0;
    const raw = Math.min(1, (now - start) / this.durationMs);
    // Smooth cubic ease-out for crisp pen-stroke settling
    return 1 - Math.pow(1 - raw, 3);
  }

  isAnimating(now: number): boolean {
    for (const start of this.startTimes.values()) {
      if (now < start + this.durationMs + 16) {
        return true;
      }
    }
    return false;
  }
}
