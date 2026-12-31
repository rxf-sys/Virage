import { lazy, type ReactNode, Suspense, useState } from 'react';
import { loadChunk } from '../../lib/chunks';
import type { Reminder, StoredFile } from '../../lib/types';

// The lists are on the first page, their form is rarely needed there.
const CompletionSheet = lazy(() => loadChunk(() => import('./CompletionSheet')));

/** For lists of reminders: `complete` opens the form for the service that one of them was waiting for. The list renders the `sheet`. */
export function useCompletion(documents?: StoredFile[]): { complete: (reminder: Reminder) => void; sheet: ReactNode } {
  // The reminder stays while its sheet moves out.
  const [reminder, setReminder] = useState<Reminder>();
  const [isOpen, setOpen] = useState(false);
  return {
    complete: (next) => {
      setReminder(next);
      setOpen(true);
    },
    sheet: reminder && (
      <Suspense>
        <CompletionSheet reminder={reminder} documents={documents} isOpen={isOpen} onOpenChange={setOpen} />
      </Suspense>
    ),
  };
}
