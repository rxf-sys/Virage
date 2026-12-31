import { submitEntry } from '../../lib/outbox';
import type { Reminder, StoredFile } from '../../lib/types';
import { Sheet } from '../Sheet';
import { ServiceEntryForm } from './ServiceEntryForm';

interface CompletionSheetProps {
  reminder: Reminder;
  documents?: StoredFile[];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** The form for the service that a reminder was waiting for. */
export default function CompletionSheet({ reminder, documents, isOpen, onOpenChange }: CompletionSheetProps) {
  return (
    <Sheet title={`${reminder.title} erledigt`} isOpen={isOpen} onOpenChange={onOpenChange}>
      <ServiceEntryForm reminder={reminder} documents={documents} onSubmit={(_, input) => submitEntry(reminder.vehicleId, { kind: 'service', input })} />
    </Sheet>
  );
}
