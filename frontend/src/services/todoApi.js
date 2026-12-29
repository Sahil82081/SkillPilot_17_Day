import { clearStoredAuth, getStoredToken, setStoredAuth } from './authStorage';

const API_BASE_URL = (process.env.REACT_APP_API_URL || 'http://localhost:5000').replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 10000;

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function buildHeaders(customHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };

  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

function createApiError(message, { status, data, url }) {
  const error = new Error(message);
  error.response = { status, data };
  error.config = { url };
  return error;
}

async function request(method, path, { body, headers, timeout = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: buildHeaders(headers),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const contentType = response.headers?.get?.('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = response.status === 204
      ? null
      : isJson
        ? await response.json().catch(() => null)
        : await response.text().catch(() => null);

    if (!response.ok) {
      const isLoginRequest = path.endsWith('/login');
      const message =
        data?.message || data?.error || `Request failed with status ${response.status}`;

      if (response.status === 401 && !isLoginRequest) {
        clearStoredAuth();
        if (typeof unauthorizedHandler === 'function') {
          unauthorizedHandler(data?.message || 'Session expired. Please log in again.');
        }
      }

      throw createApiError(message, { status: response.status, data, url: path });
    }

    return { data, status: response.status, headers: response.headers };
  } finally {
    clearTimeout(timeoutId);
  }
}

const apiClient = {
  baseURL: API_BASE_URL,
  timeout: DEFAULT_TIMEOUT_MS,
  buildHeaders,
  get: (path, options) => request('GET', path, options),
  post: (path, body, options) => request('POST', path, { ...options, body }),
  delete: (path, options) => request('DELETE', path, options),
};

function normalizeTodo(todo) {
  return { ...todo, id: todo.id ?? todo._id };
}

export async function loginUser(username, password) {
  const response = await apiClient.post('/login', { username, password });
  const { token, user } = response.data || {};
  if (!token) {
    throw new Error('Authentication token was not returned by the server.');
  }
  setStoredAuth(token, user);
  return { token, user };
}

export async function getTodos() {
  const response = await apiClient.get('/todos');
  const list = Array.isArray(response.data)
    ? response.data
    : response.data?.todos ?? response.data?.data ?? [];
  return list.map(normalizeTodo);
}

export async function createTodo(title) {
  const response = await apiClient.post('/todos', { title, completed: false });
  const todo = response.data?.todo ?? response.data?.data ?? response.data;
  return normalizeTodo(todo);
}

export async function deleteTodo(id) {
  await apiClient.delete(`/todos/${encodeURIComponent(id)}`);
  return id;
}

export { API_BASE_URL, apiClient };
