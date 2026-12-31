import { dayOf } from '@virage/shared';
import { formatSeconds } from './chart';
import { diffUnits } from './codings';
import { channelLabel, versionLabel } from './logs';
import type { CodingScan, LogSummary, Timeline, VersionSummary } from './types';

/** A measuring log or an Auto-Scan. */
export interface Recording {
  title: string;
  details: string;
  path: string;
  date: string;
  mileageKm: number | null;
  /** The mileage of that day was not written down. */
  estimated: boolean;
}

interface Sources {
  logs: LogSummary[];
  /** Newest first. */
  scans: CodingScan[];
  versions: VersionSummary[];
  timeline: Timeline | undefined;
}

/** Of a log; there can be dozens. One more is named as well as counted. */
const CHANNELS_NAMED = 3;

function describeChannels(channels: LogSummary['channels']): string {
  const named = channels.length > CHANNELS_NAMED + 1 ? channels.slice(0, CHANNELS_NAMED) : channels;
  const names = named.map(channelLabel).join(', ');
  return named.length < channels.length ? `${names} und ${channels.length - named.length} weitere` : names;
}

function describeChanges(scan: CodingScan, previous: CodingScan | undefined): string {
  if (!previous) return `Erster Scan mit ${scan.units.length === 1 ? 'einem Steuergerät' : `${scan.units.length} Steuergeräten`}`;
  const count = diffUnits(previous.units, scan.units).length;
  if (count === 0) return 'Keine Änderungen seit dem vorigen Scan';
  return `${count === 1 ? 'Ein Steuergerät' : `${count} Steuergeräte`} geändert seit dem vorigen Scan`;
}

/** What was read out of a car, newest first. */
export function recordingsOf({ logs, scans, versions, timeline }: Sources): Recording[] {
  const places = new Map(timeline?.entries.map((entry) => [entry.path, entry]));
  const recording = (path: string, day: string, title: string, details: (string | null)[]): Recording => {
    const place = places.get(path);
    return { title, details: details.filter(Boolean).join(' · '), path, date: dayOf(day), mileageKm: place?.mileageKm ?? null, estimated: place?.estimated ?? false };
  };
  return [
    ...logs.map(({ id, title, recordedAt, createdAt, durationS, versionId, channels }) =>
      recording(`/logs/${id}`, recordedAt ?? createdAt, title, [formatSeconds(durationS), versionLabel(versions, versionId), describeChannels(channels)]),
    ),
    ...scans.map((scan, i) =>
      recording(`/vehicles/${scan.vehicleId}/codings/${scan.id}`, scan.scannedAt ?? scan.createdAt, 'Auto-Scan', [
        versionLabel(versions, scan.versionId),
        describeChanges(scan, scans[i + 1]),
      ]),
    ),
  ].sort((a, b) => b.date.localeCompare(a.date));
}
