import { useQuery } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { changeDetails, describeChange, groupByDay } from '../../lib/describe';
import { queries } from '../../lib/queries';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText, ShowAllButton } from '../List';
import { Section } from '../Section';

const LIMIT = 8;
const time = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Build tab: what changed, by day and newest first. */
export function ChangeLog({ vehicleId }: { vehicleId: string }) {
  const changes = useQuery(queries.vehicleChanges(vehicleId));
  const [expanded, setExpanded] = useState(false);
  const list = changes.data ?? [];
  return (
    <Section title="Verlauf" query={changes}>
      {changes.data && list.length === 0 && <EmptyNote icon="history">Noch keine Änderungen.</EmptyNote>}
      {groupByDay(expanded ? list : list.slice(0, LIMIT)).map(({ day, entries }) => (
        <Fragment key={day}>
          <h3 className="section__subtitle">{day}</h3>
          <List ordered label={day}>
            {entries.map((change) => (
              <ListRow key={change.id} title={describeChange(change)} trailing={<ListText>{time.format(new Date(change.createdAt))}</ListText>}>
                {changeDetails(change).map((line) => (
                  <ListText key={line}>{line}</ListText>
                ))}
              </ListRow>
            ))}
          </List>
        </Fragment>
      ))}
      {!expanded && list.length > LIMIT && <ShowAllButton count={list.length} onPress={() => setExpanded(true)} />}
    </Section>
  );
}
