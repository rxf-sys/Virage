import type { DocumentCategory, StoredFile, Vehicle, VehicleInput } from './types';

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
};

export const fileUrl = (id: string) => `/api/files/${encodeURIComponent(id)}`;
