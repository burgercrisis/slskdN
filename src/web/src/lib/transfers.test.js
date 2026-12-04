// <copyright file="transfers.test.js" company="slskdN Team">
// Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import api from './api';
import * as transfers from './transfers';

vi.mock('./api', () => ({
  __esModule: true,
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('transfers api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests an initial snapshot and then an encoded cursor delta', async () => {
    api.get.mockResolvedValue({
      data: { cursor: 1_234, transfers: [{ id: 'transfer-1' }] },
    });

    await expect(transfers.getChanges()).resolves.toEqual({
      counts: { download: 0, upload: 0 },
      cursor: 1_234,
      hasMore: false,
      nextAfterId: null,
      nextAfterRequestedAt: null,
      transfers: [{ id: 'transfer-1' }],
    });
    await transfers.getChanges({ since: 1_233 });

    expect(api.get).toHaveBeenNthCalledWith(
      1,
      '/transfers/changes?includeCompleted=false',
    );
    expect(api.get).toHaveBeenNthCalledWith(
      2,
      '/transfers/changes?since=1233',
    );
  });

  it('normalizes a malformed change response to bounded empty data', async () => {
    api.get.mockResolvedValue({ data: { cursor: 'invalid', transfers: {} } });

    await expect(transfers.getChanges()).resolves.toEqual({
      counts: { download: 0, upload: 0 },
      cursor: null,
      hasMore: false,
      nextAfterId: null,
      nextAfterRequestedAt: null,
      transfers: [],
    });
  });

  it('requests a bounded direction page from a snapshot continuation', async () => {
    api.get.mockResolvedValue({
      data: {
        cursor: 1_234,
        hasMore: true,
        nextAfterId: 'transfer-2',
        nextAfterRequestedAt: '2026-10-13T12:00:00Z',
        transfers: [{ id: 'transfer-2' }],
      },
    });

    await expect(transfers.getChanges({
      afterId: 'transfer-1',
      afterRequestedAt: '2026-10-13T12:05:00Z',
      direction: 'download',
      limit: 100,
      snapshot: 1_234,
    })).resolves.toEqual({
      counts: { download: 0, upload: 0 },
      cursor: 1_234,
      hasMore: true,
      nextAfterId: 'transfer-2',
      nextAfterRequestedAt: '2026-10-13T12:00:00Z',
      transfers: [{ id: 'transfer-2' }],
    });
    expect(api.get).toHaveBeenCalledWith(
      '/transfers/changes?includeCompleted=false&direction=download&limit=100&asOf=1234&afterRequestedAt=2026-10-13T12%3A05%3A00Z&afterId=transfer-1',
    );
  });

  it('requests and normalizes a stable completed-history page', async () => {
    api.get.mockResolvedValue({
      data: {
        asOf: 2_000,
        hasMore: true,
        nextOffset: 275,
        transfers: [{ id: 'completed-1' }],
      },
    });

    await expect(
      transfers.getHistory({
        asOf: 2_000,
        direction: 'download',
        limit: 25,
        offset: 250,
      }),
    ).resolves.toEqual({
      asOf: 2_000,
      hasMore: true,
      nextOffset: 275,
      transfers: [{ id: 'completed-1' }],
    });
    expect(api.get).toHaveBeenCalledWith(
      '/transfers/history?direction=download&limit=25&offset=250&asOf=2000',
    );
  });
});

describe('transfers download batching', () => {
  const makeFiles = (count) =>
    Array.from({ length: count }, (_, i) => ({
      filename: `folder/file-${i}.mp3`,
      size: 1_000,
    }));

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps a small selection as a single request without a batch id', async () => {
    api.post.mockResolvedValue({ status: 201 });
    const files = makeFiles(3);

    await transfers.download({ username: 'alice', files });

    expect(api.post).toHaveBeenCalledTimes(1);
    const [url, body] = api.post.mock.calls[0];
    expect(url).toBe('/transfers/downloads/alice');
    expect(body).toEqual(files);
    expect(body[0].batchId).toBeUndefined();
  });

  it('splits a large selection into multiple batches under the threshold', () => {
    const files = makeFiles(2_000);
    const batches = transfers.splitFilesIntoBatches(files);

    expect(batches.length).toBeGreaterThan(1);
    // Every file is preserved exactly once, in order.
    expect(batches.flat()).toEqual(files);
    // Each batch body stays under the configured threshold.
    for (const batch of batches) {
      expect(JSON.stringify(batch).length).toBeLessThan(
        transfers.DOWNLOAD_BATCH_MAX_BYTES,
      );
    }
  });

  it('sends every batch with one shared batch id', async () => {
    api.post.mockResolvedValue({ status: 201 });
    const files = makeFiles(2_000);

    await transfers.download({ username: 'bob', files });

    expect(api.post.mock.calls.length).toBeGreaterThan(1);
    const batchIds = api.post.mock.calls.map(
      ([, body]) => body[0].batchId,
    );
    expect(new Set(batchIds).size).toBe(1);
    expect(batchIds[0]).toBeTruthy();
  });

  it('keeps an empty selection as a single empty batch', () => {
    const batches = transfers.splitFilesIntoBatches([]);
    expect(batches).toEqual([[]]);
  });

  it('isolates a single file larger than the threshold in its own batch', () => {
    const bigFile = { filename: 'x'.repeat(transfers.DOWNLOAD_BATCH_MAX_BYTES), size: 1 };
    const batches = transfers.splitFilesIntoBatches([bigFile, ...makeFiles(1)]);
    // The oversized file must be alone (not merged with the small file).
    expect(batches[0]).toEqual([bigFile]);
    expect(batches.flat()).toHaveLength(2);
  });

  it('preserves order and exact sizing across many batches', () => {
    const files = makeFiles(5_000);
    const batches = transfers.splitFilesIntoBatches(files);
    expect(batches.flat()).toEqual(files);
    for (const batch of batches) {
      expect(JSON.stringify(batch).length).toBeLessThanOrEqual(
        transfers.DOWNLOAD_BATCH_MAX_BYTES,
      );
    }
  });

  it('issues the batches sequentially (each starts after the previous resolves)', async () => {
    const order = [];
    api.post.mockImplementation((url, body) => {
      order.push(`start:${body[0].filename}`);
      return new Promise((resolve) =>
        setTimeout(() => {
          order.push(`end:${body[0].filename}`);
          resolve({ status: 201 });
        }, 5),
      );
    });
    const files = makeFiles(2_000);

    await transfers.download({ username: 'carol', files });

    // No batch may start before the previous one has ended.
    for (let i = 1; i < order.length; i += 1) {
      if (order[i].startsWith('start:')) {
        expect(order[i - 1].startsWith('end:')).toBe(true);
      }
    }
    // Every started batch also ended.
    expect(order.filter((e) => e.startsWith('start:')).length).toBe(
      order.filter((e) => e.startsWith('end:')).length,
    );
  });

  it('aggregates a mid-sequence failure into a single rejection with status', async () => {
    const failure = {
      response: { status: 413, statusText: 'Payload Too Large' },
      message: 'Request failed with status code 413',
    };
    api.post
      .mockResolvedValueOnce({ status: 201 })
      .mockRejectedValueOnce(failure)
      .mockResolvedValue({ status: 201 });
    const files = makeFiles(2_000);

    const error = await transfers
      .download({ username: 'dave', files })
      .catch((e) => e);

    // The rejection preserves the axios error shape for the existing UI error rendering.
    expect(error.response).toMatchObject({
      status: 413,
      statusText: 'Payload Too Large',
    });
    // The failure is aggregated and every batch was still attempted.
    expect(error.batchErrors.length).toBeGreaterThan(0);
    expect(api.post.mock.calls.length).toBeGreaterThan(1);
  });
});
