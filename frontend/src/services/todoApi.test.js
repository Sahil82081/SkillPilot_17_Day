import { clearStoredAuth, getStoredToken, setStoredAuth } from './authStorage';
import { apiClient, setUnauthorizedHandler } from './todoApi';

describe('todoApi fetch client', () => {
  beforeEach(() => {
    clearStoredAuth();
    setUnauthorizedHandler(null);
    jest.restoreAllMocks();
  });

  test('includes Authorization Bearer header when token is stored', () => {
    setStoredAuth('test-jwt-123', { username: 'admin' });
    expect(getStoredToken()).toBe('test-jwt-123');

    const headers = apiClient.buildHeaders();
    expect(headers.Authorization).toBe('Bearer test-jwt-123');
    expect(headers['Content-Type']).toBe('application/json');
  });

  test('omits Authorization header when no token is stored', () => {
    const headers = apiClient.buildHeaders();
    expect(headers.Authorization).toBeUndefined();
  });

  test('clears stored auth and invokes unauthorizedHandler on 401', async () => {
    const onUnauthorized = jest.fn();
    setStoredAuth('expired-token', { username: 'admin' });
    setUnauthorizedHandler(onUnauthorized);

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({ message: 'Token expired' }),
    });

    await expect(apiClient.get('/todos')).rejects.toMatchObject({
      response: { status: 401, data: { message: 'Token expired' } },
    });

    expect(getStoredToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledWith('Token expired');
  });
});
