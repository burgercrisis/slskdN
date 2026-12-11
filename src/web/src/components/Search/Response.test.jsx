// <copyright file="Response.test.jsx" company="slskdN Team">
// Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import Response, { buildDownloadRequestFiles, buildSearchItemActionPath } from './Response';
import { buildPeerStreamUrl } from '../../lib/streaming';
import { getDirectoryContents } from '../../lib/users';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';

vi.mock('../../lib/transfers', () => ({
  download: vi.fn(() => Promise.resolve()),
}));

vi.mock('../../lib/users', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getDirectoryContents: vi.fn(),
  };
});

describe('Search Response action routes', () => {
  it('encodes search and item identifiers per route segment', () => {
    expect(
      buildSearchItemActionPath('search/with?intent', '0:1/2', 'download'),
    ).toBe('/searches/search%2Fwith%3Fintent/items/0%3A1%2F2/download');
  });

  it('encodes the selected destination for bridged downloads', () => {
    expect(
      buildSearchItemActionPath(
        'search-id',
        '0:1',
        'download',
        '/downloads/Music & Audio',
      ),
    ).toBe(
      '/searches/search-id/items/0%3A1/download?destination=%2Fdownloads%2FMusic%20%26%20Audio',
    );
  });

  it('retains the originating search context on queued files', () => {
    expect(buildDownloadRequestFiles([
      { filename: 'album/song.flac', size: 4096, bitRate: 320 },
    ], 'search-7', 'artist album')).toEqual([
      {
        filename: 'album/song.flac',
        size: 4096,
        bitRate: 320,
        sampleRate: undefined,
        bitDepth: undefined,
        length: undefined,
        searchId: 'search-7',
        searchText: 'artist album',
      },
    ]);
  });
});

describe('Peer stream URLs', () => {
  it('roots relative peer stream URLs at the configured app base', () => {
    expect(buildPeerStreamUrl('/api/v0/peer-streams/ticket-1')).toContain(
      '/api/v0/peer-streams/ticket-1',
    );
  });
});

describe('Search Response actions', () => {
  it('explains why download is disabled before files are selected', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Response
          response={{
            files: [],
            hasFreeUploadSlot: true,
            lockedFiles: [],
            username: 'alice',
          }}
          searchId="search-1"
        />
      </MemoryRouter>,
    );

    const download = screen.getByRole('button', { name: 'Download selected files' });
    expect(download).toBeDisabled();
    await user.hover(download.parentElement);

    expect(await screen.findByText(
      'Select one or more files before starting a peer download.',
    )).toBeInTheDocument();
  });

  it('downloads every non-locked file in a folder with one click', async () => {
    const user = userEvent.setup();
    const transfers = await import('../../lib/transfers');
    transfers.download.mockClear();

    render(
      <MemoryRouter>
        <Response
          response={{
            files: [
              { filename: 'Dir/a.flac', size: 10 },
              { filename: 'Dir/b.flac', size: 20 },
            ],
            hasFreeUploadSlot: true,
            lockedFiles: [{ filename: 'Dir/c.flac', size: 30 }],
            username: 'alice',
          }}
          searchId="search-1"
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Download folder' }));

    expect(transfers.download).toHaveBeenCalledTimes(1);
    const [request] = transfers.download.mock.calls[0];
    expect(request.username).toBe('alice');
    expect(request.files.map((file) => file.filename)).toEqual([
      'Dir/a.flac',
      'Dir/b.flac',
    ]);
  });

  it('automatically runs Find More Files for every folder when enabled', async () => {
    getDirectoryContents.mockReset();
    getDirectoryContents.mockResolvedValue([
      { name: 'Dir', files: [{ filename: 'extra.flac', size: 40 }] },
    ]);

    render(
      <MemoryRouter>
        <Response
          autoFindMoreFiles
          response={{
            files: [
              { filename: 'Dir/a.flac', size: 10 },
              { filename: 'Other/b.flac', size: 20 },
            ],
            hasFreeUploadSlot: true,
            lockedFiles: [],
            username: 'alice',
          }}
          searchId="search-1"
        />
      </MemoryRouter>,
    );

    await waitFor(() => expect(getDirectoryContents).toHaveBeenCalledTimes(2));
    expect(getDirectoryContents).toHaveBeenCalledWith({
      directory: 'Dir',
      username: 'alice',
    });
    expect(getDirectoryContents).toHaveBeenCalledWith({
      directory: 'Other',
      username: 'alice',
    });
  });

  it('defers auto Find More Files while hidden and resumes when visible', async () => {
    getDirectoryContents.mockReset();
    getDirectoryContents.mockResolvedValue([
      { name: 'Dir', files: [{ filename: 'extra.flac', size: 40 }] },
    ]);

    let hidden = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    try {
      render(
        <MemoryRouter>
          <Response
            autoFindMoreFiles
            response={{
              files: [
                { filename: 'Dir/a.flac', size: 10 },
                { filename: 'Other/b.flac', size: 20 },
              ],
              hasFreeUploadSlot: true,
              lockedFiles: [],
              username: 'alice',
            }}
            searchId="search-1"
          />
        </MemoryRouter>,
      );

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(getDirectoryContents).not.toHaveBeenCalled();

      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));

      await waitFor(() => expect(getDirectoryContents).toHaveBeenCalledTimes(2));
    } finally {
      delete document.hidden;
    }
  });

  it('does not auto-run Find More Files when disabled', async () => {
    getDirectoryContents.mockReset();

    render(
      <MemoryRouter>
        <Response
          response={{
            files: [{ filename: 'Dir/a.flac', size: 10 }],
            hasFreeUploadSlot: true,
            lockedFiles: [],
            username: 'alice',
          }}
          searchId="search-1"
        />
      </MemoryRouter>,
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getDirectoryContents).not.toHaveBeenCalled();
  });

  it('retries a directory whose auto-fetch failed when the tab becomes visible again', async () => {
    getDirectoryContents.mockReset();
    getDirectoryContents
      .mockRejectedValueOnce(new Error('peer busy'))
      .mockResolvedValue([
        { name: 'Dir', files: [{ filename: 'extra.flac', size: 40 }] },
      ]);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      render(
        <MemoryRouter>
          <Response
            autoFindMoreFiles
            response={{
              files: [{ filename: 'Dir/a.flac', size: 10 }],
              hasFreeUploadSlot: true,
              lockedFiles: [],
              username: 'alice',
            }}
            searchId="search-1"
          />
        </MemoryRouter>,
      );

      await waitFor(() => expect(getDirectoryContents).toHaveBeenCalledTimes(1));

      // The failed directory was not marked fetched, so becoming visible retries it.
      document.dispatchEvent(new Event('visibilitychange'));

      await waitFor(() => expect(getDirectoryContents).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByText('extra.flac')).toBeTruthy());
    } finally {
      consoleError.mockRestore();
    }
  });
});
