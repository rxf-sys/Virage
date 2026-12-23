import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import { ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';
import { VersionForm } from './VersionForm';

export function VehicleVersions({ vehicleId }: { vehicleId: string }) {
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  const list = versions.data ?? [];
  const comparePath = `/vehicles/${vehicleId}/compare`;

  return (
    <Section
      title="Versionen"
      query={versions}
      actions={
        <>
          <SheetButton label="Stand speichern">
            <VersionForm onSubmit={(input) => api.createVersion(vehicleId, input)} />
          </SheetButton>
          {list.length > 0 && <ActionMenu label="Weitere Aktionen zu den Versionen" items={[{ label: 'Versionen vergleichen', href: comparePath }]} />}
        </>
      }
    >
      {versions.data && list.length === 0 && (
        <EmptyNote icon="versions">
          Noch keine Versionen. Speichere den aktuellen Stand, z. B. als „Serie“, bevor du umbaust. Abgeschlossene Projekte erzeugen
          automatisch eine Version.
        </EmptyNote>
      )}
      {list.length > 0 && (
        <List ordered limit={5}>
          {list.map((version, index) => {
            const previous = list[index + 1];
            return (
              <ListRow
                key={version.id}
                leading={<span className="version__number">V{version.number}</span>}
                title={version.label}
                actions={
                  <ActionMenu
                    label={`Aktionen für V${version.number}`}
                    items={[
                      ...(previous ? [{ label: `Was ist neu seit V${previous.number}?`, href: `${comparePath}?from=${previous.id}&to=${version.id}` }] : []),
                      { label: 'Mit heute vergleichen', href: `${comparePath}?from=${version.id}` },
                    ]}
                  />
                }
              >
                <ListText>
                  {formatDate(version.createdAt)} · {version.partCount} {version.partCount === 1 ? 'Teil' : 'Teile'} verbaut ·{' '}
                  {formatEuro(version.partsValueCents)}
                  {version.note && ` · ${version.note}`}
                </ListText>
              </ListRow>
            );
          })}
        </List>
      )}
    </Section>
  );
}
