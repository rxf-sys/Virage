import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface EmptyStateProps {
  icon: IconName;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

/** A page without content: what will be here, and the first step. */
export function EmptyState({ icon, title, children, action }: EmptyStateProps) {
  return (
    <section className="card empty">
      <span className="empty__icon">
        <Icon name={icon} size={28} />
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </section>
  );
}

/** A section without content, in a single line so that several of them below each other stay calm. */
export function EmptyNote({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <div className="empty-note">
      <span className="empty-note__icon">
        <Icon name={icon} />
      </span>
      <p>{children}</p>
    </div>
  );
}
