import { formatNumber } from '../../lib/format';
import { formatCentsPerKm, formatConsumption, formatLitres, formatPricePerLitre } from '../../lib/fuel';
import { formatEuro } from '../../lib/money';
import type { FuelStats } from '../../lib/types';

/** Headline numbers of the fuel log. */
export function FuelStatsTiles({ stats }: { stats: FuelStats }) {
  const tiles: [string, string][] = [
    ['Durchschnitt', formatConsumption(stats.avgLitresPer100Km)],
    ['Kosten pro km', formatCentsPerKm(stats.centsPerKm)],
    ['Ø Literpreis', formatPricePerLitre(stats.avgCentsPerLitre)],
    ['Getankt', formatLitres(stats.totalVolumeMl)],
    ['Ausgegeben', formatEuro(stats.totalCents)],
    ['Strecke', `${formatNumber(stats.distanceKm)} km`],
  ];
  return (
    <dl className="fuel-stats">
      {tiles.map(([label, value]) => (
        <div key={label} className="fuel-stat">
          <dt className="label">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
