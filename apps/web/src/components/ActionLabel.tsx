import { Icon, type IconName } from './Icon';

/** Label of a button: words on larger screens, only the symbol on phones. The name stays the same for screen readers. */
export function ActionLabel({ icon = 'add', children }: { icon?: IconName; children: string }) {
  return (
    <span className="action-label">
      <Icon name={icon} size={20} />
      <span className="action-label__text">{children}</span>
    </span>
  );
}
