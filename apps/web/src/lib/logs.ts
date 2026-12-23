import { germanChannelName } from './channelNames';
import type { LogChannel, VersionSummary } from './types';

export const channelLabel = (c: Pick<LogChannel, 'name' | 'group'>) => {
  const name = germanChannelName(c.name);
  return c.group ? `${name} (${c.group})` : name;
};

/** Finds the channel in another log that measures the same thing: same name, unit and group if possible. */
export function matchChannel(channel: LogChannel, candidates: LogChannel[]): LogChannel | undefined {
  const sameName = candidates.filter((c) => c.name === channel.name && c.unit === channel.unit);
  return sameName.find((c) => c.group === channel.group) ?? sameName[0];
}

export const versionLabel = (versions: VersionSummary[] | undefined, id: string | null) => {
  const version = id ? versions?.find((v) => v.id === id) : undefined;
  return version ? `V${version.number} · ${version.label}` : null;
};
