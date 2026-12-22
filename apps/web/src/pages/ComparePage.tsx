import { motion, useReducedMotion } from 'motion/react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { TableWrap } from '../components/TableWrap';
import { api } from '../lib/api';
import { fieldLabel, formatFieldValue } from '../lib/describe';
import { formatDate, vehicleTitle } from '../lib/format';
import { formatEuro, formatEuroDelta } from '../lib/money';
import { type Comparison, PART_CATEGORY_LABELS, type SnapshotPart } from '../lib/types';
import { CURRENT, resolvePair } from '../lib/compare';
import { useAsync } from '../lib/useAsync';

export function ComparePage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const vehicle = useAsync(() => api.getVehicle(id), [id]);
  const versions = useAsync(() => api.listVersions(id), [id]);
  const list = versions.data ?? [];
  const pair = versions.data ? resolvePair(list, params.get('from'), params.get('to')) : undefined;
  const comparison = useAsync<Comparison | null>(
    () => (pair?.from ? api.compare(id, pair.from, pair.to) : Promise.resolve(null)),
    [id, pair?.from ?? null, pair?.to ?? null],
  );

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
        eyebrow={vehicle.data ? <Link to={`/vehicles/${id}`}>{vehicleTitle(vehicle.data)}</Link> : 'Fahrzeug'}
        title="Versionen vergleichen"
        description="Was sich zwischen zwei Ständen an Stammdaten und verbauten Teilen geändert hat."
      />
      {versions.error && <ErrorNotice error={versions.error} onRetry={versions.reload} />}
      {versions.data && list.length === 0 && (
        <p className="muted">
          Es gibt noch keine Version. Speichere zuerst einen Stand auf der <Link to={`/vehicles/${id}`}>Fahrzeugseite</Link>.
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
      {comparison.error && <ErrorNotice error={comparison.error} onRetry={comparison.reload} />}
      {comparison.data && <ComparisonView comparison={comparison.data} />}
    </div>
  );
}

const refLabel = (ref: Comparison['from']) =>
  ref.number === null ? ref.label : `V${ref.number} · ${ref.label}${ref.createdAt ? ` (${formatDate(ref.createdAt)})` : ''}`;

function ComparisonView({ comparison }: { comparison: Comparison }) {
  const { diff } = comparison;
  const reduceMotion = useReducedMotion();
  const fields = Object.entries(diff.vehicle);
  const power = diff.vehicle.powerKw as [number | null, number | null] | undefined;
  const powerDelta = power && power[0] !== null && power[1] !== null ? power[1] - power[0] : undefined;
  const empty =
    fields.length === 0 && diff.partsAdded.length === 0 && diff.partsRemoved.length === 0 && diff.partsChanged.length === 0;

  const appear = (index: number) => ({
    initial: reduceMotion ? false : { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.35, delay: index * 0.06 },
  });

  return (
    <div className="compare">
      <p className="compare__range">
        {refLabel(comparison.from)} → {refLabel(comparison.to)}
      </p>
      <div className="compare-stats">
        <motion.div className="card compare-stat" {...appear(0)}>
          <span className="label">Teile</span>
          <strong>
            +{diff.partsAdded.length} / −{diff.partsRemoved.length}
          </strong>
        </motion.div>
        <motion.div className="card compare-stat" {...appear(1)}>
          <span className="label">Teilewert</span>
          <strong>{formatEuroDelta(diff.costDeltaCents)}</strong>
        </motion.div>
        {powerDelta !== undefined && (
          <motion.div className="card compare-stat" {...appear(2)}>
            <span className="label">Leistung</span>
            <strong>
              {powerDelta >= 0 ? '+' : '−'}
              {Math.abs(powerDelta)} kW
            </strong>
          </motion.div>
        )}
      </div>

      {empty && <p className="muted">Keine Unterschiede zwischen diesen Ständen.</p>}

      {fields.length > 0 && (
        <section className="card section" aria-labelledby="diff-spec">
          <h2 id="diff-spec">Stammdaten</h2>
          <TableWrap label="Geänderte Stammdaten">
            <table className="diff-table">
              <thead>
                <tr>
                  <th scope="col">Feld</th>
                  <th scope="col">Vorher</th>
                  <th scope="col">Nachher</th>
                </tr>
              </thead>
              <tbody>
                {fields.map(([field, [before, after]]) => (
                  <tr key={field}>
                    <th scope="row">{fieldLabel(field)}</th>
                    <td className="diff-table__before">{formatFieldValue(field, before)}</td>
                    <td className="diff-table__after">{formatFieldValue(field, after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </section>
      )}

      {diff.partsAdded.length > 0 && <PartList title="Neu verbaut" kind="added" parts={diff.partsAdded} />}
      {diff.partsRemoved.length > 0 && <PartList title="Ausgebaut" kind="removed" parts={diff.partsRemoved} />}
      {diff.partsChanged.length > 0 && (
        <section className="card section" aria-labelledby="diff-changed">
          <h2 id="diff-changed">Geänderte Teile</h2>
          <ul className="diff-parts">
            {diff.partsChanged.map((part) => (
              <li key={part.id} className="diff-part diff-part--changed">
                <span className="diff-part__name">{part.name}</span>
                <span className="diff-part__meta">
                  {Object.entries(part.changes)
                    .map(([field, [b, a]]) => `${fieldLabel(field)}: ${formatFieldValue(field, b)} → ${formatFieldValue(field, a)}`)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PartList({ title, kind, parts }: { title: string; kind: 'added' | 'removed'; parts: SnapshotPart[] }) {
  const headingId = `diff-${kind}`;
  return (
    <section className="card section" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      <ul className="diff-parts">
        {parts.map((part) => (
          <li key={part.id} className={`diff-part diff-part--${kind}`}>
            <span className="diff-part__sign" aria-hidden="true">
              {kind === 'added' ? '+' : '−'}
            </span>
            <span className="diff-part__name">{part.name}</span>
            <span className="diff-part__meta">
              {[part.brand, PART_CATEGORY_LABELS[part.category], part.quantity > 1 ? `${part.quantity}×` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <span className="diff-part__price">{part.priceCents !== null ? formatEuro(part.priceCents * part.quantity) : '–'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
