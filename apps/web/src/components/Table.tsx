import type { ReactNode } from 'react';

/** The one table of the app; cells with numbers get the class `num`. A wide table scrolls sideways instead of widening the page. */
export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    // Focusable so that the table can also be scrolled with the keyboard.
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>
      <table className="table">{children}</table>
    </div>
  );
}
