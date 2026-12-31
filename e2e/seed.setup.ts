import fs from 'node:fs';
import { expect, test as setup } from '@playwright/test';
import { IDS_FILE, type SeedIds } from './screens';

/** Realistic German data with long names, so that narrow layouts are put under pressure. */
setup('seed', async ({ request, page }) => {
  async function post<T extends { id: string }>(url: string, data: unknown): Promise<T> {
    const res = await request.post(url, { data });
    expect(res.ok(), `POST ${url}: ${res.status()} ${await res.text()}`).toBe(true);
    return (await res.json()) as T;
  }
  async function upload(url: string, name: string, mimeType: string, buffer: Buffer) {
    const res = await request.post(url, { multipart: { file: { name, mimeType, buffer } } });
    expect(res.ok(), `upload ${name}: ${res.status()} ${await res.text()}`).toBe(true);
    return (await res.json()) as { id: string };
  }

  const golf = await post('/api/vehicles', {
    make: 'Volkswagen', model: 'Golf VII', variant: 'GTI Performance', vin: 'WVWZZZAUZKW123456', hsn: '0603', tsn: 'BKD',
    firstRegistration: '2019-04-12', bodyType: 'hatchback', lengthMm: 4268, engineCode: 'DLBA', gearbox: '6-Gang DSG (DQ250)', colorName: 'Tornadorot', colorCode: 'LP3G',
    powerKw: 180, weightKg: 1415, fuelType: 'petrol', displacementCcm: 1984, co2GPerKm: 148, licensePlate: 'M-VG 245', mileageKm: 78450, notes: 'Scheckheftgepflegt, zweite Hand.',
    wishlistBudgetCents: 350000, purchasePriceCents: 2690000, purchaseDate: '2022-06-18',
  });
  const s3 = await post('/api/vehicles', {
    make: 'Audi', model: 'S3', variant: '8V Sportback', engineCode: 'DJHB', gearbox: '7-Gang S tronic (DQ381)', powerKw: 228, mileageKm: 112300,
  });
  const golfUrl = `/api/vehicles/${golf.id}`;

  await page.setContent('<body style="margin:0;background:linear-gradient(160deg,#c0392b,#2c3e50)">');
  await upload(`${golfUrl}/files`, 'golf.jpg', 'image/jpeg', await page.screenshot({ type: 'jpeg' }));

  const serie = await post(`${golfUrl}/versions`, { label: 'Serie', note: 'Auslieferungszustand' });
  const project = await post(`${golfUrl}/projects`, {
    title: 'Fahrwerk & Bremse', description: 'Tieferlegung um 35 mm, größere Bremse vorn, Sommerräder.', status: 'active', budgetCents: 450000,
  });
  const parts = [
    { name: 'Gewindefahrwerk V3', brand: 'KW', partNumber: '35280099', category: 'chassis', status: 'installed', priceCents: 189900, needsApproval: true, installedAt: '2025-04-05', installedMileageKm: 70100 },
    { name: 'Domlager verstärkt', brand: 'Meyle', partNumber: '100 412 0035/HD', category: 'chassis', status: 'installed', priceCents: 8990, quantity: 2, installedAt: '2025-04-05' },
    { name: 'Bremsanlage 345 mm', brand: 'Brembo', partNumber: 'GT-345-GOLF7', category: 'brakes', status: 'ordered', priceCents: 249000, needsApproval: true },
    { name: 'Spurverbreiterung 10 mm', brand: 'H&R', category: 'wheels', status: 'removed', priceCents: 11900 },
  ];
  const created: { id: string }[] = [];
  for (const part of parts) created.push(await post(`/api/projects/${project.id}/parts`, part));
  await post(`${golfUrl}/projects`, { title: 'Stage 1 & Ansaugung', status: 'planned', budgetCents: 250000 });
  const stage1 = await post(`${golfUrl}/versions`, { label: 'Stage 1 + Fahrwerk', note: 'Nach Software und KW V3' });

  for (const entry of [
    { type: 'inspection', title: 'Inspektion mit Ölwechsel', date: '2025-03-10', mileageKm: 69500, costCents: 48900, workshop: 'VW Autohaus Schmidt, München', notes: 'Pollenfilter erneuert' },
    { type: 'brakes', title: 'Bremsbeläge vorne', date: '2024-10-14', mileageKm: 61000, costCents: 21900, workshop: 'ATU' },
  ]) await post(`${golfUrl}/service`, entry);
  // One reminder per due status: overdue, soon and in good time.
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  await post(`${golfUrl}/reminders`, { type: 'fluids', title: 'Bremsflüssigkeit', dueDate: inDays(-60) });
  await post(`${golfUrl}/reminders`, { type: 'oil', title: 'Ölwechsel', dueDate: inDays(10) });
  await post(`${golfUrl}/reminders`, { type: 'hu', title: 'HU/AU', dueDate: inDays(500) });

  for (let i = 0; i < 5; i++) {
    await post(`${golfUrl}/fuel`, {
      date: `2026-0${i + 3}-12`, mileageKm: 72000 + 560 * i, volumeMl: 42000 + i * 900, totalCents: 7600 + i * 140, fullTank: i !== 2, station: 'Aral München-Pasing',
    });
  }

  for (const cost of [
    { kind: 'insurance', title: 'HUK-COBURG Vollkasko', amountCents: 38640, intervalMonths: 6, startsOn: '2025-01-01', notes: 'SF 14, 500 € Selbstbeteiligung' },
    { kind: 'tax', title: 'Kfz-Steuer', amountCents: 14600, intervalMonths: 12, startsOn: '2024-06-18' },
    { kind: 'parking', title: 'Tiefgarage', amountCents: 6500, intervalMonths: 1, startsOn: '2024-01-01', endsOn: '2025-06-30' },
  ]) await post(`${golfUrl}/fixed-costs`, cost);

  const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
  const insurance = await upload(`${golfUrl}/files?category=insurance`, 'Versicherung_2026.pdf', 'application/pdf', pdf);
  await upload(`${golfUrl}/files?category=approval`, 'ABE_Gewindefahrwerk.pdf', 'application/pdf', pdf);
  expect((await request.patch(`/api/files/${insurance.id}`, { data: { expiresOn: inDays(9) } })).ok()).toBe(true);

  await upload(`${golfUrl}/logs?versionId=${serie.id}`, 'Ladedruck.csv', 'text/csv', fs.readFileSync('apps/server/src/test/fixtures/vcds-uds.csv'));
  const log = await upload(`${golfUrl}/logs?versionId=${stage1.id}`, 'Beschleunigung_Stage1.csv', 'text/csv', Buffer.from(accelerationLog()));

  await post(`${golfUrl}/fault-scans`, { action: 'read', milOn: true, stored: ['P0299', 'P0420'], pending: ['P0171'], source: 'OBDLink MX+' });
  await upload(`${golfUrl}/coding-scans?versionId=${serie.id}`, 'AutoScan_70120km.txt', 'text/plain', fs.readFileSync('apps/server/src/test/fixtures/autoscan-en.txt'));
  const coding = await upload(`${golfUrl}/coding-scans?versionId=${stage1.id}`, 'AutoScan_74240km.txt', 'text/plain', fs.readFileSync('apps/server/src/test/fixtures/autoscan-de.txt'));

  await post(`${golfUrl}/fault-scans`, { action: 'clear', source: 'OBDLink MX+' });
  for (const wish of [
    { name: 'Recaro Sportster CS', brand: 'Recaro', category: 'interior', url: 'https://www.recaro-automotive.com/', priceCents: 289000, quantity: 2, priority: 'low' },
    { name: 'Downpipe 200 Zellen', brand: 'Milltek', category: 'exhaust', priceCents: 69900, priority: 'high' },
    { name: 'Lenkrad Alcantara', category: 'interior', priceCents: 45000, priority: 'medium' },
  ]) await post(`${golfUrl}/wishlist`, wish);
  for (const estimate of [
    { date: '2023-06-01', valueCents: 2550000, source: 'mobile.de' },
    { date: '2025-05-01', valueCents: 2390000, source: 'DAT-Gutachten' },
  ]) await post(`${golfUrl}/value-estimates`, estimate);
  for (const item of [
    { name: 'Motoröl 5W-30 LL-04', brand: 'Castrol', partNumber: 'EDGE-5W30-5L', unit: 'litre', amountMilli: 1500, minAmountMilli: 5000, priceCents: 1190, place: 'Regal 2' },
    { name: 'Ölfilter', brand: 'MANN', partNumber: 'HU 6013 z', unit: 'piece', amountMilli: 2000, minAmountMilli: 1000, priceCents: 1290, vehicleId: golf.id },
  ]) await post('/api/stock', item);
  const { id: ownValue } = await post('/api/custom-pids', {
    name: 'Drehzahl (UDS)', unit: '1/min', request: '22F40C', header: '7E0', formula: '(A*256+B)/4', min: 0, max: 7000,
  });
  await post('/api/dashboards', {
    name: 'Rennstrecke',
    gauges: [
      { pid: ownValue, style: 'dial', warnFrom: 6500 },
      { pid: '5C', style: 'dial', warnFrom: 90 },
      { pid: '0B', style: 'bar' },
      { pid: '0D', style: 'number' },
    ],
  });
  await post('/api/access-keys', { name: 'Home Assistant' });
  // Nothing listens on this port, so the messages fail at once.
  await post('/api/webhooks', { name: 'Home Assistant', url: 'http://127.0.0.1:9/api/webhook/virage', events: ['due'] });
  await post(`${golfUrl}/hotspots`, { label: 'KW V3 vorne', partId: created[0]!.id, x: 1.3, y: 0.4, z: 0.75 });

  const ids: SeedIds = { golf: golf.id, s3: s3.id, project: project.id, log: log.id, coding: coding.id };
  fs.writeFileSync(IDS_FILE, JSON.stringify(ids));
});

/** VCDS log of a 0–200 km/h run, enough for the performance section to find its segments. */
function accelerationLog() {
  const lines = [
    'Saturday,13,December,2026,14:22:10:00000,VCDS Version: Release 25.3.0 (x64),Data version: 20250901 DS356.0',
    ',,G000,G001,G002',
    'Marker,TIME,Engine speed,Vehicle speed,Boost pressure actual',
    ',STAMP,/min,km/h,hPa',
  ];
  let speed = 0;
  for (let i = 0; i < 400; i++) {
    if (i >= 10 && speed < 215) speed += Math.max(0.35, 2.9 - speed / 90);
    lines.push(`,${(i * 0.1).toFixed(2)},${Math.round(1500 + (speed % 60) * 90)},${speed.toFixed(1)},${Math.round(1013 + Math.min(1400, speed * 12))}`);
  }
  return lines.join('\r\n') + '\r\n';
}
