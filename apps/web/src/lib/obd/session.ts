import type { Elm327 } from './elm327';

export interface Sample {
  pid: string;
  /** Seconds since the session started. */
  t: number;
  v: number;
}

export interface LiveSessionOptions {
  /** Called after every complete round over all PIDs. */
  onRound: (samples: Sample[]) => void;
  onError: (error: Error) => void;
  now?: () => number;
  /** Consecutive failed rounds before the session gives up. */
  maxFailures?: number;
}

/**
 * Polls the selected PIDs in a loop. ELM327 adapters answer one request at a time, so the update rate per
 * value drops as more PIDs are selected.
 */
export class LiveSession {
  private running = false;
  private pids: string[];
  private readonly started: number;
  private readonly now: () => number;

  constructor(
    private readonly elm: Pick<Elm327, 'read'>,
    pids: string[],
    private readonly options: LiveSessionOptions,
  ) {
    this.pids = [...pids];
    this.now = options.now ?? (() => performance.now());
    this.started = this.now();
  }

  setPids(pids: string[]) {
    this.pids = [...pids];
  }

  get active() {
    return this.running;
  }

  start() {
    if (this.running) return;
    this.running = true;
    void this.loop();
  }

  stop() {
    this.running = false;
  }

  private async loop() {
    let failures = 0;
    const maxFailures = this.options.maxFailures ?? 3;
    while (this.running) {
      const round: Sample[] = [];
      try {
        for (const pid of this.pids) {
          if (!this.running) return;
          const v = await this.elm.read(pid);
          if (v !== null) round.push({ pid, t: (this.now() - this.started) / 1000, v });
        }
        failures = 0;
        if (this.running) this.options.onRound(round);
        // Yield so the UI can render between rounds, even when the transport answers instantly.
        await new Promise((resolve) => setTimeout(resolve, this.pids.length === 0 ? 250 : 0));
      } catch (error) {
        failures++;
        if (failures >= maxFailures) {
          this.running = false;
          this.options.onError(error instanceof Error ? error : new Error(String(error)));
          return;
        }
      }
    }
  }
}

/** Keeps the last `windowS` seconds per PID. */
export function appendWindow(
  buffers: Record<string, [number[], number[]]>,
  samples: Sample[],
  windowS: number,
): Record<string, [number[], number[]]> {
  const next = { ...buffers };
  for (const s of samples) {
    const [t, v] = next[s.pid] ?? [[], []];
    const times = [...t, s.t];
    const values = [...v, s.v];
    let drop = 0;
    while (drop < times.length && times[drop]! < s.t - windowS) drop++;
    next[s.pid] = [times.slice(drop), values.slice(drop)];
  }
  return next;
}
