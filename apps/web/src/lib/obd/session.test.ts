import { describe, expect, it, vi } from 'vitest';
import { appendWindow, LiveSession, type Sample } from './session';

describe('LiveSession', () => {
  it('polls all PIDs per round and reports samples with session time', async () => {
    let clock = 0;
    const read = vi.fn(async (pid: string) => {
      clock += 100;
      return pid === '0C' ? 2000 : pid === '05' ? 90 : null;
    });
    const rounds: Sample[][] = [];
    const session = new LiveSession({ read }, ['0C', '05', '42'], { onRound: (r) => rounds.push(r), onError: vi.fn(), now: () => clock });
    session.start();
    await vi.waitFor(() => expect(rounds.length).toBeGreaterThanOrEqual(2));
    session.stop();
    expect(rounds[0]).toEqual([
      { pid: '0C', t: 0.1, v: 2000 },
      { pid: '05', t: 0.2, v: 90 },
    ]);
  });

  it('stops and reports after repeated failures', async () => {
    const onError = vi.fn();
    const session = new LiveSession({ read: vi.fn().mockRejectedValue(new Error('Bluetooth weg')) }, ['0C'], {
      onRound: vi.fn(),
      onError,
    });
    session.start();
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError.mock.calls[0]![0].message).toBe('Bluetooth weg');
    expect(session.active).toBe(false);
  });
});

describe('appendWindow', () => {
  it('keeps only the last window per PID', () => {
    let buffers = {};
    for (let t = 0; t <= 10; t++) buffers = appendWindow(buffers, [{ pid: '0C', t, v: t * 100 }], 5);
    expect(buffers).toEqual({ '0C': [[5, 6, 7, 8, 9, 10], [500, 600, 700, 800, 900, 1000]] });
  });
});
