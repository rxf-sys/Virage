import { describeDtc } from '../../lib/obd/dtc';

interface FaultCodeListProps {
  stored: string[];
  pending: string[];
}

/** Codes with their plain-text meaning; pending codes are marked as such. */
export function FaultCodeList({ stored, pending }: FaultCodeListProps) {
  const rows = [
    ...stored.map((code) => ({ code, pending: false })),
    ...pending.filter((c) => !stored.includes(c)).map((code) => ({ code, pending: true })),
  ];
  if (rows.length === 0) return <p className="muted">Keine Fehler gespeichert.</p>;
  return (
    <ul className="fault-list">
      {rows.map(({ code, pending: isPending }) => {
        const info = describeDtc(code);
        return (
          <li key={code} className="fault">
            <code className="fault__code">{code}</code>
            <span className="fault__text">
              {info.description}
              {!info.exact && !info.manufacturer && <span className="fault__hint"> (Gruppe)</span>}
            </span>
            {isPending && <span className="fault__pending">Sporadisch</span>}
          </li>
        );
      })}
    </ul>
  );
}
