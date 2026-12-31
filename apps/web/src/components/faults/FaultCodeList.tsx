import { describeDtc } from '../../lib/obd/dtc';
import { List, ListRow } from '../List';
import { StatusPill } from '../StatusPill';

interface FaultCodeListProps {
  stored: string[];
  pending: string[];
}

/** Every code once; one that is stored is no longer only pending. */
export const codesOf = ({ stored, pending }: FaultCodeListProps) => [
  ...stored.map((code) => ({ code, pending: false })),
  ...pending.filter((code) => !stored.includes(code)).map((code) => ({ code, pending: true })),
];

export function FaultMeaning({ code }: { code: string }) {
  const { description, exact, manufacturer } = describeDtc(code);
  return (
    <>
      {description}
      {!exact && !manufacturer && <span className="fault__hint"> (Gruppe)</span>}
    </>
  );
}

/** Codes with their plain-text meaning; pending codes are marked as such. */
export function FaultCodeList(props: FaultCodeListProps) {
  const codes = codesOf(props);
  if (codes.length === 0) return <p className="muted">Keine Fehler gespeichert.</p>;
  return (
    <List label="Fehlercodes">
      {codes.map(({ code, pending }) => (
        <ListRow key={code} leading={<code className="fault__code">{code}</code>} title={<FaultMeaning code={code} />}>
          {pending && <StatusPill status="warning" label="Sporadisch" />}
        </ListRow>
      ))}
    </List>
  );
}
