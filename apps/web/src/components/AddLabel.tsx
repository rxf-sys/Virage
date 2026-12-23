import { Icon } from './Icon';

/** Label of a button that adds something: words on larger screens, a plus sign on phones. The name stays the same for screen readers. */
export function AddLabel({ children }: { children: string }) {
  return (
    <span className="add-label">
      <Icon name="add" size={20} />
      <span className="add-label__text">{children}</span>
    </span>
  );
}
