import { describeDtc } from '../../lib/obd/dtc';
import { List, ListRow } from '../List';
import { StatusPill } from '../StatusPill';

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
    <List label="Fehlercodes">
      {rows.map(({ code, pending: isPending }) => {
        const info = describeDtc(code);
        return (
          <ListRow
            key={code}
            leading={<code className="fault__code">{code}</code>}
            title={
              <>
                {info.description}
                {!info.exact && !info.manufacturer && <span className="fault__hint"> (Gruppe)</span>}
              </>
            }
          >
            {isPending && <StatusPill status="warning" label="Sporadisch" />}
          </ListRow>
        );
      })}
    </List>
  );
}
