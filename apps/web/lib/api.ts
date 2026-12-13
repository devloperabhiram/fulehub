import { formatAuthError } from './auth-errors';
import type { ApiError } from './types';

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/backend/${path.replace(/^\//, '')}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
    cache: 'no-store',
  });

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
  if (!response.ok) {
    const error = payload as ApiError | null;
    const rawMessage = Array.isArray(error?.message) ? error?.message.join(', ') : error?.message;
    const fallback =
      response.status >= 500
        ? 'Internal error. Service is temporarily unavailable, please try again later.'
        : `Request failed with status ${response.status}`;
    throw new Error(formatAuthError(rawMessage, fallback));
  }
  return payload as T;
}
