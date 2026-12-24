export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message ?? 'The server could not be reached. Try again.');
    this.status = status;
    this.details = body?.error?.details;
  }
}

async function send(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0);
  }
  if (response.status === 204) return null;
  const isJson = response.headers.get('content-type')?.includes('json');
  const data = isJson ? await response.json() : await response.text();
  if (!response.ok) throw new ApiError(response.status, isJson ? data : undefined);
  return data;
}

export const api = {
  get: (path) => send('GET', path),
  post: (path, body) => send('POST', path, body),
  put: (path, body) => send('PUT', path, body),
  delete: (path) => send('DELETE', path),
};
