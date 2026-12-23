import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router';
import { EmptyNote } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { QueryError } from '../components/QueryError';
import { List, ListRow, ListText, ListValue } from '../components/List';
import { type Metric, Metrics } from '../components/Metrics';
import { PageHeader } from '../components/PageHeader';
import { Section } from '../components/Section';
import { queries } from '../lib/queries';
import { fieldLabel, formatFieldValue } from '../lib/describe';
import { formatDate } from '../lib/format';
import { formatEuro, formatEuroDelta } from '../lib/money';
import { type Comparison, PART_CATEGORY_LABELS, type SnapshotPart } from '../lib/types';
import { CURRENT, resolvePair } from '../lib/compare';

export function ComparePage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const versions = useQuery(queries.vehicleVersions(id));
  const list = versions.data ?? [];
  const pair = versions.data ? resolvePair(list, params.get('from'), params.get('to')) : undefined;
  const comparison = useQuery({ ...queries.comparison(id, pair?.from ?? '', pair?.to ?? CURRENT), enabled: Boolean(pair?.from) });

  const select = (key: 'from' | 'to', value: string) => {
    const next = { from: pair?.from ?? '', to: pair?.to ?? CURRENT, [key]: value };
    setParams({ from: next.from, to: next.to });
  };

  const options = (
    <>
      {list.map((v) => (
        <option key={v.id} value={v.id}>
          V{v.number} · {v.label}
        </option>
      ))}
    </>
  );

  return (
    <div className="page">
      <PageHeader
        back={{ to: `/vehicles/${id}?tab=build`, label: 'Umbau' }}
        title="Versionen vergleichen"
        description="Was sich zwischen zwei Ständen an Stammdaten und verbauten Teilen geändert hat."
      />
      <QueryError query={versions} />
      {versions.data && list.length === 0 && (
        <p className="muted">
          Es gibt noch keine Version. Speichere zuerst einen Stand auf der <Link to={`/vehicles/${id}?tab=build`}>Fahrzeugseite</Link>.
        </p>
      )}
      {list.length > 0 && pair && (
        <div className="compare-picker card">
          <label className="select">
            <span className="field__label">Von</span>
            <select value={pair.from ?? ''} onChange={(e) => select('from', e.target.value)}>
              {options}
            </select>
          </label>
          <span className="compare-picker__arrow" aria-hidden="true">
            →
          </span>
          <label className="select">
            <span className="field__label">Nach</span>
            <select value={pair.to} onChange={(e) => select('to', e.target.value)}>
              <option value={CURRENT}>Aktueller Stand</option>
              {options}
            </select>
          </label>
        </div>
      )}
      {comparison.error && <ErrorNotice error={comparison.error} onRetry={comparison.refetch} />}
      {comparison.data && <ComparisonView comparison={comparison.data} />}
    </div>
  );
}

const refLabel = (ref: Comparison['from']) =>
  ref.number === null ? ref.label : `V${ref.number} · ${ref.label}${ref.createdAt ? ` (${formatDate(ref.createdAt)})` : ''}`;

function ComparisonView({ comparison }: { comparison: Comparison }) {
  const { diff } = comparison;
  const fields = Object.entries(diff.vehicle);
  const power = diff.vehicle.powerKw as [number | null, number | null] | undefined;
  const powerDelta = power && power[0] !== null && power[1] !== null ? power[1] - power[0] : undefined;
  const empty =
    fields.length === 0 && diff.partsAdded.length === 0 && diff.partsRemoved.length === 0 && diff.partsChanged.length === 0;

  const metrics: Metric[] = [
    { label: 'Teile', value: `+${diff.partsAdded.length} / −${diff.partsRemoved.length}` },
    { label: 'Teilewert', value: formatEuroDelta(diff.costDeltaCents) },
  ];
  if (powerDelta !== undefined) metrics.push({ label: 'Leistung', value: `${powerDelta >= 0 ? '+' : '−'}${Math.abs(powerDelta)} kW` });

  return (
    <div className="compare">
      <Section title={`${refLabel(comparison.from)} → ${refLabel(comparison.to)}`}>
        {empty ? <EmptyNote icon="versions">Keine Unterschiede zwischen diesen Ständen.</EmptyNote> : <Metrics items={metrics} />}
      </Section>

      {fields.length > 0 && (
        <Section title="Stammdaten">
          <List label="Geänderte Stammdaten">
            {fields.map(([field, [before, after]]) => (
              <ListRow
                key={field}
                title={fieldLabel(field)}
                trailing={
                  <span className="diff">
                    <span className="diff__before">{formatFieldValue(field, before)}</span>
                    <span aria-hidden="true">→</span>
                    <span className="diff__after">{formatFieldValue(field, after)}</span>
                  </span>
                }
              />
            ))}
          </List>
        </Section>
      )}

      {diff.partsAdded.length > 0 && <PartList title="Neu verbaut" kind="added" parts={diff.partsAdded} />}
      {diff.partsRemoved.length > 0 && <PartList title="Ausgebaut" kind="removed" parts={diff.partsRemoved} />}
      {diff.partsChanged.length > 0 && (
        <Section title="Geänderte Teile">
          <List>
            {diff.partsChanged.map((part) => (
              <ListRow key={part.id} title={part.name}>
                <ListText>
                  {Object.entries(part.changes)
                    .map(([field, [b, a]]) => `${fieldLabel(field)}: ${formatFieldValue(field, b)} → ${formatFieldValue(field, a)}`)
                    .join(' · ')}
                </ListText>
              </ListRow>
            ))}
          </List>
        </Section>
      )}
    </div>
  );
}

function PartList({ title, kind, parts }: { title: string; kind: 'added' | 'removed'; parts: SnapshotPart[] }) {
  return (
    <Section title={title}>
      <List>
        {parts.map((part) => (
          <ListRow
            key={part.id}
            leading={
              <span className={`diff-sign diff-sign--${kind}`} aria-hidden="true">
                {kind === 'added' ? '+' : '−'}
              </span>
            }
            title={part.name}
            trailing={<ListValue>{part.priceCents !== null ? formatEuro(part.priceCents * part.quantity) : '–'}</ListValue>}
          >
            <ListText>
              {[part.brand, PART_CATEGORY_LABELS[part.category], part.quantity > 1 ? `${part.quantity}×` : null].filter(Boolean).join(' · ')}
            </ListText>
          </ListRow>
        ))}
      </List>
    </Section>
  );
}
