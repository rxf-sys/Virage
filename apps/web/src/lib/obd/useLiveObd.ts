import { useCallback, useEffect, useRef, useState } from 'react';
import { BluetoothTransport } from './bluetooth';
import { type FaultReport, readFaults } from './diagnostics';
import { clearFaults } from './dtc';
import { Elm327, type ObdTransport } from './elm327';
import { DEFAULT_PIDS } from './pids';
import { appendWindow, LiveSession, type Sample } from './session';
import { SimulatorTransport } from './simulator';

export const WINDOW_S = 60;
export const MAX_LIVE_PIDS = 6;

export type LiveStatus = 'idle' | 'connecting' | 'connected';

export interface Recording {
  /** Local wall-clock start, ISO without time zone. */
  startedAt: string;
  startT: number;
  samples: number;
}

const localIso = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** Connection, polling, rolling window and recording for the live page. */
export function useLiveObd() {
  const [status, setStatus] = useState<LiveStatus>('idle');
  const [adapter, setAdapter] = useState<{ name: string; version: string; simulated: boolean }>();
  const [error, setError] = useState<Error>();
  const [supported, setSupported] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>(DEFAULT_PIDS);
  const [latest, setLatest] = useState<Record<string, Sample>>({});
  const [buffers, setBuffers] = useState<Record<string, [number[], number[]]>>({});
  const [rate, setRate] = useState(0);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [faults, setFaults] = useState<FaultReport | null>(null);

  const elmRef = useRef<Elm327 | null>(null);
  const sessionRef = useRef<LiveSession | null>(null);
  const recordRef = useRef<{ startT: number; data: Record<string, [number[], number[]]> } | null>(null);
  const roundTimes = useRef<number[]>([]);

  const onRound = useCallback((samples: Sample[]) => {
    const now = performance.now();
    roundTimes.current = [...roundTimes.current.filter((t) => t > now - 3000), now];
    setRate(roundTimes.current.length / 3);
    setLatest((prev) => {
      const next = { ...prev };
      for (const s of samples) next[s.pid] = s;
      return next;
    });
    setBuffers((prev) => appendWindow(prev, samples, WINDOW_S));
    const rec = recordRef.current;
    if (rec) {
      for (const s of samples) {
        const series = (rec.data[s.pid] ??= [[], []]);
        series[0].push(Math.round((s.t - rec.startT) * 1000) / 1000);
        series[1].push(s.v);
      }
      setRecording((r) => (r ? { ...r, samples: r.samples + samples.length } : r));
    }
  }, []);

  const disconnect = useCallback(async () => {
    sessionRef.current?.stop();
    sessionRef.current = null;
    const elm = elmRef.current;
    elmRef.current = null;
    recordRef.current = null;
    setRecording(null);
    setStatus('idle');
    setAdapter(undefined);
    setRate(0);
    setFaults(null);
    if (elm) await elm.close().catch(() => undefined);
  }, []);

  const connect = useCallback(
    async (kind: 'bluetooth' | 'simulator') => {
      setError(undefined);
      setStatus('connecting');
      let transport: ObdTransport | undefined;
      try {
        transport = kind === 'simulator' ? new SimulatorTransport() : await BluetoothTransport.connect();
        const elm = new Elm327(transport);
        const version = await elm.init();
        const pids = await elm.supportedPids();
        const usable = pids.length > 0 ? pids : DEFAULT_PIDS;
        const initial = DEFAULT_PIDS.filter((p) => usable.includes(p));
        elmRef.current = elm;
        setSupported(usable);
        setSelected(initial);
        setLatest({});
        setBuffers({});
        setAdapter({
          name: transport instanceof BluetoothTransport ? transport.deviceName : 'Simulator',
          version,
          simulated: kind === 'simulator',
        });
        const session = new LiveSession(elm, initial, {
          onRound,
          onError: (err) => {
            setError(err);
            void disconnect();
          },
        });
        sessionRef.current = session;
        session.start();
        setStatus('connected');
      } catch (err) {
        await transport?.close().catch(() => undefined);
        setStatus('idle');
        // The user closing the device picker is not an error worth showing.
        if (err instanceof DOMException && err.name === 'NotFoundError') return;
        setError(err instanceof Error ? err : new Error(String(err)));
      }
    },
    [disconnect, onRound],
  );

  const toggle = useCallback((pid: string) => {
    setSelected((current) => {
      const next = current.includes(pid) ? current.filter((p) => p !== pid) : current.length >= MAX_LIVE_PIDS ? current : [...current, pid];
      sessionRef.current?.setPids(next);
      return next;
    });
  }, []);

  const startRecording = useCallback(() => {
    const startT = Math.max(0, ...Object.values(latest).map((s) => s.t));
    recordRef.current = { startT, data: {} };
    setRecording({ startedAt: localIso(new Date()), startT, samples: 0 });
  }, [latest]);

  /** Ends the recording and hands back its data; nothing is kept when it is discarded. */
  const stopRecording = useCallback(() => {
    const rec = recordRef.current;
    const meta = recording;
    recordRef.current = null;
    setRecording(null);
    return rec && meta ? { startedAt: meta.startedAt, data: rec.data } : null;
  }, [recording]);

  /** Reads the fault memory between polling rounds; the adapter queue keeps the commands in order. */
  const readFaultMemory = useCallback(async () => {
    const elm = elmRef.current;
    if (!elm) throw new Error('Kein Adapter verbunden.');
    const report = await readFaults(elm);
    setFaults(report);
    return report;
  }, []);

  /** Clears stored and pending codes, then reads the memory again to confirm. */
  const clearFaultMemory = useCallback(async () => {
    const elm = elmRef.current;
    if (!elm) throw new Error('Kein Adapter verbunden.');
    await clearFaults(elm);
    const report = await readFaults(elm);
    setFaults(report);
    return report;
  }, []);

  useEffect(
    () => () => {
      sessionRef.current?.stop();
      void elmRef.current?.close();
    },
    [],
  );

  return {
    status,
    adapter,
    error,
    supported,
    selected,
    latest,
    buffers,
    rate,
    recording,
    connect,
    disconnect,
    toggle,
    startRecording,
    stopRecording,
    faults,
    readFaultMemory,
    clearFaultMemory,
  };
}
