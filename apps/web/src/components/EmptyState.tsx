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
    <section className="empty">
      <Icon name={icon} size={32} />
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
      <Icon name={icon} />
      <p>{children}</p>
    </div>
  );
}
