import axios from 'axios';
import { getEditionFromBackend } from './editions';

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    create: jest.fn(() => ({ get: jest.fn() })),
  },
}));

const mockGet = (axios.create as jest.Mock).mock.results[0].value.get as jest.Mock;

describe('getEditionFromBackend', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalApiUrl = process.env.REACT_APP_API_URL;

  beforeEach(() => {
    mockGet.mockReset();
    delete process.env.REACT_APP_API_URL;
    process.env.NODE_ENV = 'production';
    window.history.replaceState({}, '', '/RivicQ_CSPM_EaaS/');
  });

  afterAll(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalApiUrl === undefined) delete process.env.REACT_APP_API_URL;
    else process.env.REACT_APP_API_URL = originalApiUrl;
  });

  it('does not probe localhost ports from a production static build', async () => {
    await expect(getEditionFromBackend()).resolves.toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('uses an explicitly configured API origin', async () => {
    process.env.REACT_APP_API_URL = 'https://api.example.test/api/v1';
    mockGet.mockResolvedValue({ data: { edition: 'enterprise', features: {} } });

    await expect(getEditionFromBackend()).resolves.toEqual({
      edition: 'enterprise',
      features: {},
      baseURL: 'https://api.example.test/api/v1',
    });
    expect(mockGet).toHaveBeenCalledWith('https://api.example.test/edition', { timeout: 2000 });
  });

  it('falls back to development port probing only in development', async () => {
    process.env.NODE_ENV = 'development';
    mockGet.mockRejectedValue(new Error('offline'));

    await expect(getEditionFromBackend()).resolves.toBeNull();
    expect(mockGet).toHaveBeenCalledWith('http://localhost:8080/edition', { timeout: 2000 });
    expect(mockGet).toHaveBeenCalledWith('http://localhost:9090/edition', { timeout: 2000 });
  });
});
