import type { ReactNode } from 'react';

/** Lets a wide table scroll sideways inside its card instead of widening the page. */
export function TableWrap({ label, children }: { label: string; children: ReactNode }) {
  return (
    // Focusable so that the table can also be scrolled with the keyboard.
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}
