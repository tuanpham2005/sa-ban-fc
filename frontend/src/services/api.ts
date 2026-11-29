export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

const base = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') || '/api';

export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const multipart = options.body instanceof FormData;
  const response = await fetch(`${base}${path}`, {
    method: options.method, signal: options.signal, credentials: 'include',
    headers: options.body !== undefined && !multipart ? { 'Content-Type': 'application/json' } : undefined,
    body: options.body === undefined ? undefined : multipart ? options.body as FormData : JSON.stringify(options.body),
  });
  if (!response.ok) {
    const error: { detail?: string; fields?: { field: string; message: string }[] } = await response.json().catch(() => ({}));
    const field = error.fields?.[0];
    throw new ApiError(response.status, [error.detail || `Máy chủ trả lỗi ${response.status}.`, field?.message].filter(Boolean).join(' '));
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function message(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return 'Không kết nối được máy chủ hoặc dữ liệu chưa hợp lệ. Hãy thử lại.';
}

export function upload(file: File) {
  const form = new FormData();
  form.append('file', file);
  return form;
}
