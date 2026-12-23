import { Link } from 'react-router';
import { Icon } from './Icon';

export interface BackTarget {
  to: string;
  /** The page it leads to, one level up. */
  label: string;
}

/** Leads one level up. The toolbar of larger screens only shows the arrow. */
export function BackLink({ to, label }: BackTarget) {
  return (
    <Link to={to} className="back" aria-label={`Zurück zu ${label}`}>
      <Icon name="back" size={20} />
      <span className="back__label">{label}</span>
    </Link>
  );
}
