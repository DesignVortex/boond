import { getAuthBearerToken } from './authClient';
import { SavingsBox } from './storage';

const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!BASE_URL) {
    throw new Error('Neon API URL is not configured.');
  }

  const token = await getAuthBearerToken();
  if (!token) {
    throw new Error('Session expired. Please sign in again.');
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${response.status})`);
  }

  return (await response.json()) as T;
}

export async function fetchUserBoxes(): Promise<SavingsBox[]> {
  const data = await requestJson<{ boxes: SavingsBox[] }>('/boxes');
  return data.boxes;
}

export async function createUserBox(box: SavingsBox): Promise<SavingsBox> {
  const data = await requestJson<{ box: SavingsBox }>('/boxes', {
    method: 'POST',
    body: JSON.stringify(box),
  });
  return data.box;
}

export async function updateUserBox(box: SavingsBox): Promise<SavingsBox> {
  const data = await requestJson<{ box: SavingsBox }>(`/boxes/${encodeURIComponent(box.id)}`, {
    method: 'PATCH',
    body: JSON.stringify(box),
  });
  return data.box;
}

export async function deleteUserBox(boxId: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/boxes/${encodeURIComponent(boxId)}`, {
    method: 'DELETE',
  });
}

export async function importUserBoxes(boxes: SavingsBox[]): Promise<SavingsBox[]> {
  const data = await requestJson<{ boxes: SavingsBox[] }>('/boxes/import', {
    method: 'POST',
    body: JSON.stringify({ boxes }),
  });
  return data.boxes;
}
