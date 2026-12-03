import api from './api';
import {
  disableRetryOnPeerOnline,
  enableRetryOnPeerOnline,
  getRetryOnPeerOnlineStatus,
} from './downloadRetryOnPeerOnline';

vi.mock('./api', () => ({
  __esModule: true,
  default: {
    get: vi.fn(),
    put: vi.fn(),
  },
}));

describe('downloadRetryOnPeerOnline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads the current status', async () => {
    api.get.mockResolvedValue({ data: { enabled: true } });

    const status = await getRetryOnPeerOnlineStatus();

    expect(api.get).toHaveBeenCalledWith('/transfers/downloads/retry-on-peer-online');
    expect(status).toEqual({ enabled: true });
  });

  it('enables retry-on-peer-online', async () => {
    api.put.mockResolvedValue({ data: { enabled: true } });

    const status = await enableRetryOnPeerOnline();

    expect(api.put).toHaveBeenCalledWith('/transfers/downloads/retry-on-peer-online/enable');
    expect(status).toEqual({ enabled: true });
  });

  it('disables retry-on-peer-online', async () => {
    api.put.mockResolvedValue({ data: { enabled: false } });

    const status = await disableRetryOnPeerOnline();

    expect(api.put).toHaveBeenCalledWith('/transfers/downloads/retry-on-peer-online/disable');
    expect(status).toEqual({ enabled: false });
  });
});