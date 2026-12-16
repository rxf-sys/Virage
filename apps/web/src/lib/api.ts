import type {
  Change,
  Comparison,
  DocumentCategory,
  Part,
  PartInput,
  ProjectDetail,
  ProjectInput,
  ProjectSummary,
  StoredFile,
  Vehicle,
  VehicleInput,
  VersionSummary,
} from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // Body was not JSON; keep the status text.
    }
    throw new ApiError(res.status, message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  listVehicles: () => request<Vehicle[]>('/api/vehicles'),
  getVehicle: (id: string) => request<Vehicle>(`/api/vehicles/${encodeURIComponent(id)}`),
  createVehicle: (input: VehicleInput) => request<Vehicle>('/api/vehicles', json('POST', input)),
  updateVehicle: (id: string, input: Partial<VehicleInput>) =>
    request<Vehicle>(`/api/vehicles/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteVehicle: (id: string) => request<void>(`/api/vehicles/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  setCover: (id: string, fileId: string | null) =>
    request<Vehicle>(`/api/vehicles/${encodeURIComponent(id)}/cover`, json('PUT', { fileId })),
  listFiles: (vehicleId: string) => request<StoredFile[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/files`),
  uploadFile: (vehicleId: string, file: File, category?: DocumentCategory) => {
    const body = new FormData();
    body.append('file', file);
    const query = category ? `?category=${category}` : '';
    return request<StoredFile>(`/api/vehicles/${encodeURIComponent(vehicleId)}/files${query}`, { method: 'POST', body });
  },
  deleteFile: (id: string) => request<void>(`/api/files/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listProjects: () => request<ProjectSummary[]>('/api/projects'),
  listVehicleProjects: (vehicleId: string) =>
    request<ProjectSummary[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/projects`),
  createProject: (vehicleId: string, input: ProjectInput & { title: string }) =>
    request<ProjectDetail>(`/api/vehicles/${encodeURIComponent(vehicleId)}/projects`, json('POST', input)),
  getProject: (id: string) => request<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}`),
  updateProject: (id: string, input: ProjectInput) =>
    request<ProjectDetail & { createdVersion: VersionSummary | null }>(`/api/projects/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteProject: (id: string) => request<void>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createPart: (projectId: string, input: PartInput & { name: string }) =>
    request<Part>(`/api/projects/${encodeURIComponent(projectId)}/parts`, json('POST', input)),
  updatePart: (id: string, input: PartInput) => request<Part>(`/api/parts/${encodeURIComponent(id)}`, json('PATCH', input)),
  deletePart: (id: string) => request<void>(`/api/parts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listVersions: (vehicleId: string) => request<VersionSummary[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/versions`),
  createVersion: (vehicleId: string, input: { label: string; note?: string | null }) =>
    request<VersionSummary>(`/api/vehicles/${encodeURIComponent(vehicleId)}/versions`, json('POST', input)),
  compare: (vehicleId: string, from: string, to = 'current') =>
    request<Comparison>(
      `/api/vehicles/${encodeURIComponent(vehicleId)}/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    ),
  listChanges: (vehicleId: string, limit = 50) =>
    request<Change[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/changes?limit=${limit}`),
};

export const fileUrl = (id: string) => `/api/files/${encodeURIComponent(id)}`;
