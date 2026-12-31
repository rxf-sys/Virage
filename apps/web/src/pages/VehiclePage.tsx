import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { LicensePlate } from '../components/LicensePlate';
import { QueryError } from '../components/QueryError';
import { VehicleFaults } from '../components/faults/VehicleFaults';
import { PageHeader } from '../components/PageHeader';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { MileageForm } from '../components/vehicle/MileageForm';
import { ChangeLog } from '../components/vehicle/ChangeLog';
import { VehicleCosts } from '../components/vehicle/VehicleCosts';
import { VehicleDocuments } from '../components/vehicle/VehicleDocuments';
import { VehicleFixedCosts } from '../components/vehicle/VehicleFixedCosts';
import { VehicleFuel } from '../components/vehicle/VehicleFuel';
import { VehicleServiceBook, VehicleUpcoming } from '../components/vehicle/VehicleMaintenance';
import { VehicleOverview } from '../components/vehicle/VehicleOverview';
import { VehiclePerformance } from '../components/vehicle/VehiclePerformance';
import { VehicleProjects } from '../components/vehicle/VehicleProjects';
import { VehicleRecordings } from '../components/vehicle/VehicleRecordings';
import { VehicleValue } from '../components/vehicle/VehicleValue';
import { VehicleVersions } from '../components/vehicle/VehicleVersions';
import { VehicleWishlist } from '../components/vehicle/VehicleWishlist';
import { api, ConnectionError } from '../lib/api';
import { vehicleName } from '../lib/format';
import { submitEntry } from '../lib/outbox';
import { queries } from '../lib/queries';
import { useAction } from '../lib/useAction';
import { useInspection } from '../lib/useInspection';
import { useCompactLayout } from '../lib/useMediaQuery';
import { resolveTab, type VehicleTab, VEHICLE_TABS } from '../lib/vehicleTabs';

export function VehiclePage() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = resolveTab(searchParams.get('tab'));
  const selectTab = (next: VehicleTab) => setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const vehicle = useQuery(queries.vehicle(id));
  // Coming from the garage, the page is there at once and its picture can move into place. It is also there without a connection.
  const v = vehicle.data ?? queryClient.getQueryData(queries.vehicles().queryKey)?.find((entry) => entry.id === id);
  const files = useQuery(queries.vehicleFiles(id));
  const inspection = useInspection(id);
  // On phones, the overview begins with the plate itself and has the facts further down.
  const introducesItself = useCompactLayout() && tab === 'overview';
  const { busy, error, run } = useAction();
  const [enteringMileage, setEnteringMileage] = useState(false);

  if (vehicle.error && !(v && vehicle.error instanceof ConnectionError)) {
    return (
      <div className="page">
        <ErrorNotice error={vehicle.error} onRetry={vehicle.refetch} />
        <Link to="/">Zur Garage</Link>
      </div>
    );
  }
  if (!v) return <p className="muted">Lade Fahrzeug …</p>;

  const allFiles = files.data ?? [];
  const documents = allFiles.filter((f) => f.kind === 'document');

  async function deleteVehicle() {
    if (await run(() => api.deleteVehicle(id))) navigate('/');
  }

  return (
    <div className="page">
      <PageHeader
        back={{ to: '/', label: 'Garage' }}
        title={vehicleName(v)}
        badge={!introducesItself && v.licensePlate && <LicensePlate plate={v.licensePlate} inspection={inspection} />}
        description={!introducesItself && [v.make, v.engineCode, v.gearbox, v.colorName].filter(Boolean).join(' · ')}
        tabs={<SegmentedControl kind="tabs" label="Bereiche" options={VEHICLE_TABS} value={tab} onChange={selectTab} panelId="vehicle-panel" />}
        menu={{
          label: 'Aktionen für das Fahrzeug',
          disabled: busy,
          items: [
            { label: 'Fahrzeugakte', href: `/vehicles/${v.id}/dossier`, prominent: true },
            { label: 'Kilometerstand eintragen', onAction: () => setEnteringMileage(true) },
            { label: 'Bearbeiten', href: `/vehicles/${v.id}/edit`, prominent: true },
            {
              label: v.sideViewFileId ? '2D-Ansicht ersetzen' : '2D-Ansicht hochladen',
              upload: { accept: 'image/png,image/webp,image/jpeg', onFiles: ([file]) => void run(() => api.uploadSideView(v.id, file!)) },
            },
            ...(v.sideViewFileId
              ? [
                  {
                    label: '2D-Ansicht entfernen',
                    onAction: () => void run(() => api.deleteFile(v.sideViewFileId!)),
                    confirm: { title: '2D-Ansicht entfernen?', text: 'Das Bild wird endgültig gelöscht. Danach erscheint wieder die Zeichnung.', confirmLabel: 'Entfernen' },
                  },
                ]
              : []),
            {
              label: 'Fahrzeug löschen',
              onAction: () => void deleteVehicle(),
              confirm: {
                title: 'Fahrzeug löschen?',
                text: 'Das Fahrzeug wird mit allen Projekten, Wartungen, Fotos und Dokumenten endgültig gelöscht.',
                confirmLabel: 'Endgültig löschen',
              },
            },
          ],
        }}
      />

      <Sheet title="Kilometerstand eintragen" isOpen={enteringMileage} onOpenChange={setEnteringMileage}>
        <MileageForm current={v.mileageKm} onSubmit={(mileageKm) => submitEntry(id, { kind: 'mileage', input: { mileageKm } })} />
      </Sheet>

      {error && <ErrorNotice error={error} />}
      <QueryError query={files} />

      <div id="vehicle-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="page">
        {tab === 'overview' && <VehicleOverview vehicle={v} files={allFiles} onEnterMileage={() => setEnteringMileage(true)} />}
        {tab === 'build' && (
          <>
            <VehicleProjects vehicleId={v.id} />
            <VehicleWishlist vehicleId={v.id} />
            <VehicleValue vehicleId={v.id} />
            <VehicleVersions vehicleId={v.id} />
            <ChangeLog vehicleId={v.id} />
          </>
        )}
        {tab === 'service' && (
          <>
            <VehicleUpcoming vehicle={v} documents={documents} />
            <VehicleServiceBook vehicleId={v.id} documents={documents} />
            <VehicleFuel vehicleId={v.id} />
            <VehicleFixedCosts vehicle={v} />
            <VehicleCosts vehicleId={v.id} />
          </>
        )}
        {tab === 'data' && (
          <>
            <div className="columns columns--even">
              <VehicleFaults vehicleId={v.id} />
              <VehicleRecordings vehicleId={v.id} />
            </div>
            <VehiclePerformance vehicleId={v.id} />
            <VehicleDocuments vehicleId={v.id} documents={documents} />
          </>
        )}
      </div>
    </div>
  );
}
