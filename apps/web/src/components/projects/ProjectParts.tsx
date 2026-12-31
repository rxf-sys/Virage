import type { ReactNode } from 'react';
import { api } from '../../lib/api';
import { type Part, PART_STATUS_LABELS, PART_STATUSES, type Project } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import type { ActionItem } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';
import { PartForm } from './PartForm';
import { PartList } from './PartList';

interface ProjectPartsProps {
  project: Pick<Project, 'id' | 'title'>;
  parts: Part[];
  /** Next to other projects: the section has the name of the project, leads to its page and begins with this. */
  lead?: ReactNode;
  limit?: number;
}

/** Parts of a project; their status decides what counts as spent and as installed. */
export function ProjectParts({ project: { id, title }, parts, lead, limit }: ProjectPartsProps) {
  const { busy, error, run } = useAction();
  const named = lead !== undefined;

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
      title={named ? title : 'Teile'}
      to={named ? `/projects/${id}` : undefined}
      lead={lead}
      error={error}
      actions={
        <SheetButton label="Teil hinzufügen" about={named ? title : undefined}>
          <PartForm onSubmit={(input) => api.createPart(id, input)} />
        </SheetButton>
      }
    >
      {parts.length === 0 && <EmptyNote icon="projects">Noch keine Teile. Füge das erste Teil hinzu.</EmptyNote>}
      {parts.length > 0 && <PartList label={`Teile von ${title}`} parts={parts} limit={limit} busy={busy} actionsFor={actionsFor} />}
    </Section>
  );
}
