const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function resolveApiUrl(path: string): string {
  if (!API_BASE || /^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const response = await fetch(resolveApiUrl(path), {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${response.status})`;
    throw new Error(message);
  }

  if (path.startsWith('/api/') && !isJson) {
    throw new Error('Unexpected server response. Please refresh and try again.');
  }

  return data as T;
}

async function triggerAuthenticatedDownload(url: string, fallbackFilename: string) {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const response = await fetch(resolveApiUrl(url), { headers });
  if (!response.ok) {
    let errText = 'Unable to download PDF.';
    try {
      const json = await response.json();
      if (json.error) errText = json.error;
    } catch {
      // ignore
    }
    throw new Error(errText);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;

  const disposition = response.headers.get('content-disposition');
  const match = disposition?.match(/filename="?([^"]+)"?/i);
  link.download = match?.[1] || fallbackFilename;

  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function downloadReportPdf(reportId: number, fallbackFilename: string) {
  return triggerAuthenticatedDownload(`/api/reports/${reportId}/download`, fallbackFilename);
}

export async function downloadVerifiedReportPdf(reportId: number, accessToken: string, fallbackFilename: string) {
  return triggerAuthenticatedDownload(
    `/api/reports/${reportId}/download?accessToken=${encodeURIComponent(accessToken)}`,
    fallbackFilename
  );
}

export async function downloadBookingReceiptPdf(
  bookingIdOrCode: number | string,
  fallbackFilename: string,
  accessToken?: string
) {
  const suffix = accessToken ? `?accessToken=${encodeURIComponent(accessToken)}` : '';
  return triggerAuthenticatedDownload(
    `/api/bookings/${encodeURIComponent(String(bookingIdOrCode))}/receipt${suffix}`,
    fallbackFilename
  );
}
