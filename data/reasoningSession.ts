/** Synchronous attempt ownership: queued taps/ticks may outlive a React render. */
export function createReasoningSession() {
  let run = 0;
  let index = 0;
  let active = false;
  let startedAt = 0;
  let deadline: number | null = null;
  return {
    get run() { return run; },
    begin(now: number, durationMs?: number) {
      run++;
      index = 0;
      active = true;
      startedAt = now;
      deadline = durationMs === undefined ? null : now + durationMs;
      return deadline;
    },
    clear(expectedRun = run) {
      if (expectedRun !== run) return false;
      run++; active = false;
      return true;
    },
    accepts(expectedRun: number, expectedIndex?: number) {
      return active && run === expectedRun && (expectedIndex === undefined || index === expectedIndex);
    },
    move(expectedRun: number, from: number, to: number, total: number) {
      if (!this.accepts(expectedRun, from) || !Number.isInteger(to) || to < 0 || to >= total) return false;
      index = to;
      return true;
    },
    finish(expectedRun: number, now: number) {
      if (!this.accepts(expectedRun)) return null;
      active = false;
      return {
        durationMs: Math.max(0, Math.min(now, deadline ?? now) - startedAt),
        timedOut: deadline !== null && now >= deadline,
      };
    },
  };
}

/** Keep the selected cards current when multiple taps arrive before the next render. */
export function toggleConstructionIndex(previous: readonly number[], value: number) {
  return previous.includes(value) ? previous.filter(n => n !== value) : [...previous, value];
}
