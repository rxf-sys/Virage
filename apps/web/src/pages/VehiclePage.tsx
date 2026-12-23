import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { VehicleFaults } from '../components/faults/VehicleFaults';
import { PageHeader } from '../components/PageHeader';
import { SegmentedControl } from '../components/SegmentedControl';
import { ChangeLog } from '../components/vehicle/ChangeLog';
import { VehicleCodings } from '../components/vehicle/VehicleCodings';
import { VehicleCosts } from '../components/vehicle/VehicleCosts';
import { VehicleDocuments } from '../components/vehicle/VehicleDocuments';
import { VehicleFixedCosts } from '../components/vehicle/VehicleFixedCosts';
import { VehicleFuel } from '../components/vehicle/VehicleFuel';
import { VehicleLogs } from '../components/vehicle/VehicleLogs';
import { VehicleReminders, VehicleServiceBook } from '../components/vehicle/VehicleMaintenance';
import { VehicleOverview } from '../components/vehicle/VehicleOverview';
import { VehiclePerformance } from '../components/vehicle/VehiclePerformance';
import { VehicleProjects } from '../components/vehicle/VehicleProjects';
import { VehicleValue } from '../components/vehicle/VehicleValue';
import { VehicleVersions } from '../components/vehicle/VehicleVersions';
import { VehicleWishlist } from '../components/vehicle/VehicleWishlist';
import { api } from '../lib/api';
import { vehicleTitle } from '../lib/format';
import { queries } from '../lib/queries';
import { useAction } from '../lib/useAction';
import { resolveTab, type VehicleTab, VEHICLE_TABS } from '../lib/vehicleTabs';

export function VehiclePage() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = resolveTab(searchParams.get('tab'));
  const selectTab = (next: VehicleTab) => setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const vehicle = useQuery({
    ...queries.vehicle(id),
    // Coming from the garage, the page is there at once and its picture can move into place.
    placeholderData: () => queryClient.getQueryData(queries.vehicles().queryKey)?.find((v) => v.id === id),
  });
  const files = useQuery(queries.vehicleFiles(id));
  const { busy, error, run } = useAction();

  if (vehicle.error && !vehicle.data) {
    return (
      <div className="page">
        <ErrorNotice error={vehicle.error} onRetry={vehicle.refetch} />
        <Link to="/">Zur Garage</Link>
      </div>
    );
  }
  if (!vehicle.data) return <p className="muted">Lade Fahrzeug …</p>;

  const v = vehicle.data;
  const allFiles = files.data ?? [];
  const documents = allFiles.filter((f) => f.kind === 'document');

  async function deleteVehicle() {
    if (await run(() => api.deleteVehicle(v.id))) navigate('/');
  }

  return (
    <div className="page">
      <PageHeader
        back={{ to: '/', label: 'Garage' }}
        title={vehicleTitle(v)}
        description={[v.engineCode, v.gearbox, v.colorName, v.licensePlate].filter(Boolean).join(' · ') || undefined}
        menu={{
          label: 'Aktionen für das Fahrzeug',
          disabled: busy,
          items: [
            { label: 'Fahrzeugakte', href: `/vehicles/${v.id}/dossier`, prominent: true },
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
                    confirm: { title: '2D-Ansicht entfernen?', text: 'Das Bild wird endgültig gelöscht. Danach erscheint wieder das Titelbild.', confirmLabel: 'Entfernen' },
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

      {error && <ErrorNotice error={error} />}
      {files.error && <ErrorNotice error={files.error} onRetry={files.refetch} />}

      <SegmentedControl kind="tabs" label="Bereiche" options={VEHICLE_TABS} value={tab} onChange={selectTab} panelId="vehicle-panel" />

      <div id="vehicle-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="page">
        {tab === 'overview' && <VehicleOverview vehicle={v} files={allFiles} />}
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
            <VehicleReminders vehicleId={v.id} />
            <VehicleServiceBook vehicleId={v.id} documents={documents} />
            <VehicleFuel vehicleId={v.id} />
            <VehicleFixedCosts vehicle={v} />
            <VehicleCosts vehicleId={v.id} />
          </>
        )}
        {tab === 'data' && (
          <>
            <VehicleLogs vehicleId={v.id} />
            <VehiclePerformance vehicleId={v.id} />
            <VehicleFaults vehicleId={v.id} />
            <VehicleCodings vehicleId={v.id} />
            <VehicleDocuments vehicleId={v.id} documents={documents} />
          </>
        )}
      </div>
    </div>
  );
}
