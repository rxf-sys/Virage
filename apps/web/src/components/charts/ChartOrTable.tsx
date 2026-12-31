import { type ReactNode, useState } from 'react';

/** A chart and the same numbers as a table, one at a time. */
export function ChartOrTable({ chart, table }: { chart: ReactNode; table: ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <>
      {asTable ? table : chart}
      <button type="button" className="list__more" onClick={() => setAsTable(!asTable)}>
        {asTable ? 'Als Diagramm' : 'Als Tabelle'}
      </button>
    </>
  );
}
