import { Route, Routes } from 'react-router';
import { GaragePage } from '../pages/GaragePage';
import { LivePage } from '../pages/LivePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ProjectsPage } from '../pages/ProjectsPage';
import { ServicePage } from '../pages/ServicePage';
import { AppLayout } from './AppLayout';

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<GaragePage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="live" element={<LivePage />} />
        <Route path="service" element={<ServicePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
