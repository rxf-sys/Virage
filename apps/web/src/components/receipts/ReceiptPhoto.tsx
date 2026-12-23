import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import type { ReceiptKind, Receipts } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ErrorNotice } from '../ErrorNotice';
import { FilePicker } from '../FilePicker';

interface ReceiptPhotoProps<K extends ReceiptKind> {
  kind: K;
  /** What the values are called in the form, to name those that could not be read. */
  labels: Record<keyof Receipts[K], string>;
  /** Fills in the form. Values that could not be read are null. */
  onRead: (receipt: Receipts[K]) => void;
}

/** Fills in a form from a photo of a receipt. Shows nothing unless the server can read receipts. */
export function ReceiptPhoto<K extends ReceiptKind>({ kind, labels, onRead }: ReceiptPhotoProps<K>) {
  const status = useQuery(queries.receipts());
  const { busy, error, run } = useAction();
  const [missing, setMissing] = useState<string[]>();
  if (!status.data?.enabled) return null;

  const read = ([photo]: File[]) =>
    run(async () => {
      setMissing(undefined);
      const receipt = await api.readReceipt(kind, photo!);
      onRead(receipt);
      setMissing((Object.keys(labels) as (keyof Receipts[K])[]).filter((key) => receipt[key] === null).map((key) => labels[key]));
    });

  return (
    <div className="receipt field--wide">
      <FilePicker keepWords label={busy ? 'Lese Beleg …' : 'Beleg fotografieren'} accept="image/jpeg,image/png,image/webp" disabled={busy} onFiles={(files) => void read(files)} />
      {error && <ErrorNotice error={error} />}
      <p className="muted" role="status">
        {missing
          ? `Übernommen, bitte mit dem Beleg vergleichen.${missing.length > 0 ? ` Nicht gelesen: ${missing.join(', ')}.` : ''}`
          : 'Füllt die Felder aus. Nur dieses Bild geht dafür an die Claude API von Anthropic.'}
      </p>
    </div>
  );
}
