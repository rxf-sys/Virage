import type { DueStatus, PartStatus, ProjectStatus, WishPriority } from '../lib/types';
import { Icon, type IconName } from './Icon';

type Tone = 'red' | 'orange' | 'accent' | 'green' | 'gray';

type Status = DueStatus | ProjectStatus | PartStatus | WishPriority | 'alert' | 'warning';

/**
 * How a state looks on every page: red needs action now, orange soon, green is fine, gray says nothing about urgency.
 * The symbol tells states apart without colour.
 */
const LOOKS: Record<Status, { tone: Tone; icon: IconName }> = {
  alert: { tone: 'red', icon: 'faults' },
  warning: { tone: 'orange', icon: 'faults' },
  overdue: { tone: 'red', icon: 'faults' },
  soon: { tone: 'orange', icon: 'clock' },
  ok: { tone: 'green', icon: 'check' },
  done: { tone: 'green', icon: 'check' },
  unknown: { tone: 'gray', icon: 'unknown' },
  planned: { tone: 'gray', icon: 'planned' },
  active: { tone: 'accent', icon: 'service' },
  ordered: { tone: 'accent', icon: 'stock' },
  installed: { tone: 'green', icon: 'check' },
  removed: { tone: 'gray', icon: 'minus' },
  high: { tone: 'accent', icon: 'up' },
  medium: { tone: 'gray', icon: 'minus' },
  low: { tone: 'gray', icon: 'down' },
};

interface StatusProps {
  status: Status;
  label: string;
}

export function StatusPill({ status, label }: StatusProps) {
  const { tone, icon } = LOOKS[status];
  return (
    <span className={`status-pill tone--${tone}`}>
      <Icon name={icon} size={12} />
      {label}
    </span>
  );
}

/** The same within a text, without a surface of its own. */
export function StatusText({ status, label }: StatusProps) {
  const { tone, icon } = LOOKS[status];
  return (
    <span className={`status-text tone--${tone}`}>
      <Icon name={icon} size={12} />
      {label}
    </span>
  );
}
