import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { type Part, PART_CATEGORY_LABELS, PART_STATUS_LABELS, PART_STATUSES } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { type ActionItem, ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText, ListValue } from '../List';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';
import { StatusPill, StatusText } from '../StatusPill';
import { PartForm } from './PartForm';

/** Parts of a project; their status decides what counts as spent and as installed. */
export function ProjectParts({ projectId, parts }: { projectId: string; parts: Part[] }) {
  const { busy, error, run } = useAction();

  const actionsFor = (part: Part): ActionItem[] => [
    ...PART_STATUSES.filter((status) => status !== part.status).map((status) => ({
      label: `Als „${PART_STATUS_LABELS[status]}“ markieren`,
      onAction: () => void run(() => api.updatePart(part.id, { status })),
    })),
    {
      label: 'Löschen',
      onAction: () => void run(() => api.deletePart(part.id)),
      confirm: { title: 'Teil löschen?', text: `„${part.name}“ wird endgültig aus dem Projekt gelöscht.` },
    },
  ];

  return (
    <Section
      title="Teile"
      error={error}
      actions={
        <SheetButton label="Teil hinzufügen">
          <PartForm onSubmit={(input) => api.createPart(projectId, input)} />
        </SheetButton>
      }
    >
      {parts.length === 0 && <EmptyNote icon="projects">Noch keine Teile. Füge das erste Teil hinzu.</EmptyNote>}
      {parts.length > 0 && (
        <List>
          {parts.map((part) => (
            <ListRow
              key={part.id}
              title={part.status === 'removed' ? <s>{part.name}</s> : part.name}
              trailing={
                <>
                  <StatusPill status={part.status} label={PART_STATUS_LABELS[part.status]} />
                  <ListValue>{part.priceCents !== null ? formatEuro(part.priceCents * part.quantity) : '–'}</ListValue>
                </>
              }
              actions={<ActionMenu label={`Aktionen für ${part.name}`} disabled={busy} items={actionsFor(part)} />}
            >
              <ListText>
                {[
                  PART_CATEGORY_LABELS[part.category],
                  part.brand,
                  part.partNumber,
                  part.quantity > 1 && `${part.quantity} Stück`,
                  part.installedAt && part.status === 'installed' && `verbaut am ${formatDate(part.installedAt)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </ListText>
              {part.needsApproval && (
                <ListText>
                  <StatusText status="warning" label="Eintragung nötig" />
                </ListText>
              )}
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
