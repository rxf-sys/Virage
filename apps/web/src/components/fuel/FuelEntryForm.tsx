import { useState } from 'react';
import { parseInteger } from '../../lib/format';
import { parseLitres } from '../../lib/fuel';
import { isoToday } from '../../lib/maintenance';
import { centsToInput, parseEuro } from '../../lib/money';
import { numberInput } from '../../lib/number';
import type { FuelCreate, FuelReceipt } from '../../lib/types';
import { Field } from '../Field';
import { ReceiptPhoto } from '../receipts/ReceiptPhoto';
import { SheetForm } from '../Sheet';

const RECEIPT_LABELS = { date: 'Datum', mileageKm: 'Kilometerstand', volumeMl: 'Menge', totalCents: 'Betrag', station: 'Tankstelle' };

export function FuelEntryForm({ onSubmit }: { onSubmit: (input: FuelCreate) => Promise<unknown> }) {
  const [date, setDate] = useState(isoToday());
  const [mileage, setMileage] = useState('');
  const [volume, setVolume] = useState('');
  const [total, setTotal] = useState('');
  const [fullTank, setFullTank] = useState(true);
  const [station, setStation] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const mileageKm = parseInteger(mileage);
    const volumeMl = parseLitres(volume);
    const totalCents = parseEuro(total);
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Bitte ein Datum wählen.';
    if (mileageKm == null) next.mileage = 'Bitte den Kilometerstand als ganze Zahl eingeben.';
    if (volumeMl == null) next.volume = 'Bitte die Menge in Litern eingeben, z. B. 45,2.';
    if (totalCents == null) next.total = 'Bitte den Betrag eingeben, z. B. 79,90.';
    setErrors(next);
    if (mileageKm == null || volumeMl == null || totalCents == null || Object.keys(next).length > 0) return undefined;
    return () =>
      onSubmit({
        date,
        mileageKm,
        volumeMl,
        totalCents,
        fullTank,
        station: station.trim() || null,
        notes: notes.trim() || null,
      });
  }

  function fill(receipt: FuelReceipt) {
    if (receipt.date) setDate(receipt.date);
    if (receipt.mileageKm !== null) setMileage(String(receipt.mileageKm));
    if (receipt.volumeMl !== null) setVolume(numberInput(receipt.volumeMl / 1000));
    if (receipt.totalCents !== null) setTotal(centsToInput(receipt.totalCents));
    if (receipt.station) setStation(receipt.station);
    setErrors({});
  }

  return (
    <SheetForm submitLabel="Eintragen" onSubmit={submit}>
      <ReceiptPhoto kind="fuel" labels={RECEIPT_LABELS} onRead={fill} />
      <Field label="Datum" type="date" value={date} onChange={setDate} error={errors.date} />
      <Field label="Kilometerstand" value={mileage} onChange={setMileage} error={errors.mileage} inputMode="numeric" />
      <Field label="Menge" value={volume} onChange={setVolume} error={errors.volume} hint="in Litern" inputMode="decimal" />
      <Field label="Betrag" value={total} onChange={setTotal} error={errors.total} hint="in Euro" inputMode="decimal" />
      <label className="checkbox field--wide">
        <input type="checkbox" checked={fullTank} onChange={(e) => setFullTank(e.target.checked)} />
        Vollgetankt
      </label>
      <Field label="Tankstelle" value={station} onChange={setStation} maxLength={120} className="field--wide" />
      <Field label="Notiz" value={notes} onChange={setNotes} className="field--wide" />
    </SheetForm>
  );
}
