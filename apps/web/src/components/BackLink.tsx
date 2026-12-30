import { Link } from 'react-router';
import { Icon } from './Icon';

export interface BackTarget {
  to: string;
  /** The page it leads to, one level up. */
  label: string;
}

/** Leads one level up. */
export function BackLink({ to, label }: BackTarget) {
  return (
    <Link to={to} className="back" aria-label={`Zurück zu ${label}`}>
      <Icon name="back" size={22} />
    </Link>
  );
}
