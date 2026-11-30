// <copyright file="transferGrouping.test.js" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import {
  buildGroupedDisplayRows,
  folderGroupKey,
  groupTransfersByPeerFolder,
  peerGroupKey,
} from './transferGrouping';

const makeTransfer = (overrides) => ({
  direction: 'Download',
  filename: 'file.flac',
  size: 100,
  state: 'Queued',
  username: 'peer',
  ...overrides,
});

describe('groupTransfersByPeerFolder', () => {
  it('groups by peer then remote folder with sorted keys', () => {
    const groups = groupTransfersByPeerFolder([
      makeTransfer({ filename: 'Zed/song.flac', username: 'zoe' }),
      makeTransfer({ filename: 'Alpha/song.flac', username: 'adam' }),
      makeTransfer({ filename: 'Beta/other.flac', username: 'adam' }),
    ]);

    expect(groups.map((group) => group.username)).toEqual(['adam', 'zoe']);
    expect(groups[0].folders.map((folder) => folder.directory)).toEqual([
      'Alpha',
      'Beta',
    ]);
  });

  it('aggregates size and status counts per folder and peer', () => {
    const [group] = groupTransfersByPeerFolder([
      makeTransfer({ filename: 'Dir/a.flac', size: 100, state: 'InProgress' }),
      makeTransfer({ filename: 'Dir/b.flac', size: 200, state: 'Completed, Succeeded' }),
      makeTransfer({ filename: 'Dir/c.flac', size: 300, state: 'Completed, Errored' }),
    ]);

    expect(group.totalSize).toBe(600);
    expect(group.counts).toEqual({ active: 1, queued: 0, completed: 1, failed: 1 });
    expect(group.folders[0].totalSize).toBe(600);
    expect(group.folders[0].counts).toEqual({
      active: 1,
      queued: 0,
      completed: 1,
      failed: 1,
    });
  });

  it('preserves the caller-provided file order within a folder', () => {
    const [group] = groupTransfersByPeerFolder([
      makeTransfer({ filename: 'Dir/z.flac' }),
      makeTransfer({ filename: 'Dir/a.flac' }),
    ]);

    expect(group.folders[0].files.map((file) => file.filename)).toEqual([
      'Dir/z.flac',
      'Dir/a.flac',
    ]);
  });

  it('matches the flat view remote-folder label for a filename with no folder', () => {
    const [group] = groupTransfersByPeerFolder([
      makeTransfer({ filename: 'single.flac' }),
    ]);

    // getDirectoryName returns the filename unchanged when there is no
    // separator, matching the flat table's "Remote Folder" column.
    expect(group.folders[0].directory).toBe('single.flac');
  });
});

describe('buildGroupedDisplayRows', () => {
  const groups = groupTransfersByPeerFolder([
    makeTransfer({ filename: 'Dir/a.flac', username: 'adam' }),
    makeTransfer({ filename: 'Dir/b.flac', username: 'adam' }),
  ]);

  it('expands every peer, folder, and file by default', () => {
    const rows = buildGroupedDisplayRows(groups, new Set());

    expect(rows.map((row) => row.type)).toEqual([
      'peer',
      'folder',
      'file',
      'file',
    ]);
  });

  it('hides folder and file rows when the peer is collapsed', () => {
    const rows = buildGroupedDisplayRows(groups, new Set([peerGroupKey('adam')]));

    expect(rows.map((row) => row.type)).toEqual(['peer']);
  });

  it('hides only file rows when a folder is collapsed', () => {
    const rows = buildGroupedDisplayRows(
      groups,
      new Set([folderGroupKey('adam', 'Dir')]),
    );

    expect(rows.map((row) => row.type)).toEqual(['peer', 'folder']);
  });

  it('exposes stable peer and folder keys', () => {
    expect(peerGroupKey('adam')).toBe('peer:adam');
    expect(folderGroupKey('adam', 'Dir')).toBe('folder:adam\u0000Dir');
  });
});