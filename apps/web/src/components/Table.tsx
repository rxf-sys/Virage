import type { ReactNode } from 'react';

interface TableProps {
  label: string;
  /** For the numbers of a chart: the columns are closer together and long tables scroll within themselves. */
  dense?: boolean;
  children: ReactNode;
}

/** The one table of the app; cells with numbers get the class `num`. A wide table scrolls sideways instead of widening the page. */
export function Table({ label, dense = false, children }: TableProps) {
  return (
    // Focusable so that the table can also be scrolled with the keyboard.
    <div className={`table-wrap${dense ? ' table-wrap--dense' : ''}`} role="region" aria-label={label} tabIndex={0}>
      <table className="table">{children}</table>
    </div>
  );
}
