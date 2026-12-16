import type { LogChannel, VersionSummary } from './types';

/** Validated against the dark chart surface (dataviz palette check): this log, comparison log. */
/** Chart series colours as CSS variables (validated per appearance in tokens.css): this log, comparison. */
export const LOG_COLORS = ['var(--chart-1)', 'var(--chart-2)'] as const;

export const channelLabel = (c: Pick<LogChannel, 'name' | 'group'>) => (c.group ? `${c.name} (${c.group})` : c.name);

/** Finds the channel in another log that measures the same thing: same name, unit and group if possible. */
export function matchChannel(channel: LogChannel, candidates: LogChannel[]): LogChannel | undefined {
  const sameName = candidates.filter((c) => c.name === channel.name && c.unit === channel.unit);
  return sameName.find((c) => c.group === channel.group) ?? sameName[0];
}

export const versionLabel = (versions: VersionSummary[] | undefined, id: string | null) => {
  const version = id ? versions?.find((v) => v.id === id) : undefined;
  return version ? `V${version.number} · ${version.label}` : null;
};
