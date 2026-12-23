import { formatValue } from '../../lib/chart';
import { channelLabel, matchChannel } from '../../lib/logs';
import type { LogDetail } from '../../lib/types';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { Table } from '../Table';

/** Log page: extremes and average of every channel; a list on phones, where the columns do not fit. */
export function LogStats({ log, other }: { log: LogDetail; other: LogDetail | null }) {
  const compact = useCompactLayout();
  const rows = log.channels.map((channel) => ({ channel, match: other ? matchChannel(channel, other.channels) : undefined }));

  return (
    <Section title="Werte">
      {compact ? (
        <List label="Werte je Messkanal" limit={8}>
          {rows.map(({ channel: c, match }) => (
            <ListRow key={c.id} title={channelLabel(c)} trailing={c.unit && <ListText>{c.unit}</ListText>}>
              <ListText>
                {[`Min ${formatValue(c.min)}`, `Ø ${formatValue(c.avg)}`, `Max ${formatValue(c.max)}`, match && `Max Vergleich ${formatValue(match.max)}`]
                  .filter(Boolean)
                  .join(' · ')}
              </ListText>
            </ListRow>
          ))}
        </List>
      ) : (
        <Table label="Werte je Messkanal">
          <thead>
            <tr>
              <th scope="col">Messwert</th>
              <th scope="col">Einheit</th>
              <th scope="col" className="num">
                Min
              </th>
              <th scope="col" className="num">
                Ø
              </th>
              <th scope="col" className="num">
                Max
              </th>
              {other && (
                <th scope="col" className="num">
                  Max Vergleich
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ channel: c, match }) => (
              <tr key={c.id}>
                <th scope="row">{channelLabel(c)}</th>
                <td>{c.unit ?? '–'}</td>
                <td className="num">{formatValue(c.min)}</td>
                <td className="num">{formatValue(c.avg)}</td>
                <td className="num">{formatValue(c.max)}</td>
                {other && <td className="num">{match ? formatValue(match.max) : '–'}</td>}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Section>
  );
}
