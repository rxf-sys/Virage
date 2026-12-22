import { Route, Routes } from 'react-router';
import { GaragePage } from '../pages/GaragePage';
import { LivePage } from '../pages/LivePage';
import { LogPage } from '../pages/LogPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { AccessPage } from '../pages/AccessPage';
import { ComparePage } from '../pages/ComparePage';
import { DossierPage } from '../pages/DossierPage';
import { ProjectFormPage } from '../pages/ProjectFormPage';
import { ProjectPage } from '../pages/ProjectPage';
import { ProjectsPage } from '../pages/ProjectsPage';
import { ServicePage } from '../pages/ServicePage';
import { VehicleFormPage } from '../pages/VehicleFormPage';
import { VehiclePage } from '../pages/VehiclePage';
import { AppLayout } from './AppLayout';
import { AuthGate } from './AuthGate';

export function App() {
  return (
    <AuthGate>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<GaragePage />} />
          <Route path="vehicles/new" element={<VehicleFormPage />} />
          <Route path="vehicles/:id" element={<VehiclePage />} />
          <Route path="vehicles/:id/edit" element={<VehicleFormPage />} />
          <Route path="vehicles/:id/compare" element={<ComparePage />} />
          <Route path="vehicles/:id/dossier" element={<DossierPage />} />
          <Route path="logs/:id" element={<LogPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/new" element={<ProjectFormPage />} />
          <Route path="projects/:id" element={<ProjectPage />} />
          <Route path="live" element={<LivePage />} />
          <Route path="service" element={<ServicePage />} />
          <Route path="access" element={<AccessPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthGate>
  );
}
