// <copyright file="transferGrouping.js" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import { getDirectoryName } from './util';

// Display row heights (px) for the grouped, virtualized transfer list.
export const PEER_ROW_HEIGHT = 34;
export const FOLDER_ROW_HEIGHT = 30;
export const FILE_ROW_HEIGHT = 28;

const norm = (value) => String(value ?? '').toLowerCase();

const compareText = (left, right) => {
  const a = String(left ?? '');
  const b = String(right ?? '');
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
};

export const peerGroupKey = (username) => `peer:${username ?? ''}`;

export const folderGroupKey = (username, directory) =>
  `folder:${username ?? ''}\u0000${directory ?? ''}`;

const emptyCounts = () => ({ active: 0, queued: 0, completed: 0, failed: 0 });

const countStates = (files) => {
  const counts = emptyCounts();

  for (const file of files) {
    const state = String(file?.state ?? '');

    if (state === 'InProgress' || state === 'Initializing') {
      counts.active += 1;
    } else if (state.includes('Queued')) {
      counts.queued += 1;
    } else if (state === 'Completed, Succeeded') {
      counts.completed += 1;
    } else if (state.includes('Completed')) {
      counts.failed += 1;
    }
  }

  return counts;
};

const sumSize = (files) =>
  files.reduce((total, file) => total + (Number(file?.size) || 0), 0);

/**
 * Group an already-sorted, already-filtered transfer list into
 * peer -> remote folder -> files. File order within a folder is preserved so the
 * caller's active column sort is retained.
 *
 * @param {Array} transfers
 * @returns {Array<{username: string, files: Array, totalSize: number, counts: object, folders: Array<{directory: string, files: Array, totalSize: number, counts: object}>}>}
 */
export const groupTransfersByPeerFolder = (transfers = []) => {
  const peers = new Map();

  for (const transfer of Array.isArray(transfers) ? transfers : []) {
    const username = transfer?.username ?? '';
    const directory = getDirectoryName(transfer?.filename) || '-';

    let peer = peers.get(username);
    if (!peer) {
      peer = { username, files: [], folders: new Map() };
      peers.set(username, peer);
    }

    peer.files.push(transfer);

    let folder = peer.folders.get(directory);
    if (!folder) {
      folder = { directory, files: [] };
      peer.folders.set(directory, folder);
    }

    folder.files.push(transfer);
  }

  return Array.from(peers.values())
    .sort((a, b) => compareText(a.username, b.username))
    .map((peer) => {
      const folders = Array.from(peer.folders.values())
        .sort((a, b) => compareText(a.directory, b.directory))
        .map((folder) => ({
          directory: folder.directory,
          files: folder.files,
          totalSize: sumSize(folder.files),
          counts: countStates(folder.files),
        }));

      return {
        username: peer.username,
        files: peer.files,
        totalSize: sumSize(peer.files),
        counts: countStates(peer.files),
        folders,
      };
    });
};

/**
 * Flatten grouped peers into a virtualizable display list, honoring collapsed
 * peer/folder keys. A key present in `collapsedKeys` hides its children.
 *
 * @param {Array} groups result of groupTransfersByPeerFolder
 * @param {Set<string>} collapsedKeys
 * @returns {Array<object>} display rows: {type:'peer'|'folder'|'file', height, key, ...}
 */
export const buildGroupedDisplayRows = (groups = [], collapsedKeys = new Set()) => {
  const rows = [];

  for (const group of groups) {
    const peerKey = peerGroupKey(group.username);
    const peerCollapsed = collapsedKeys.has(peerKey);

    rows.push({ type: 'peer', height: PEER_ROW_HEIGHT, key: peerKey, group });

    if (peerCollapsed) {
      continue;
    }

    for (const folder of group.folders) {
      const folderKey = folderGroupKey(group.username, folder.directory);
      const folderCollapsed = collapsedKeys.has(folderKey);

      rows.push({
        type: 'folder',
        height: FOLDER_ROW_HEIGHT,
        key: folderKey,
        group,
        folder,
      });

      if (folderCollapsed) {
        continue;
      }

      for (const transfer of folder.files) {
        rows.push({
          type: 'file',
          height: FILE_ROW_HEIGHT,
          key: `file:${group.username}\u0000${transfer?.filename ?? ''}`,
          group,
          folder,
          transfer,
        });
      }
    }
  }

  return rows;
};

/**
 * Files that can be retried within a group (download direction only is enforced
 * by the caller; this is state-based).
 */
export const getRetryableFiles = (files = [], isRetryable) =>
  files.filter((file) => isRetryable(file.state));

export const getCancellableFiles = (files = [], isCancellable) =>
  files.filter((file) => isCancellable(file.state));

export const getRemovableFiles = (files = [], isRemovable) =>
  files.filter((file) => isRemovable(file.state));

export const groupCountsSummary = (counts = {}) => {
  const parts = [];
  if (counts.active) parts.push(`${counts.active} active`);
  if (counts.queued) parts.push(`${counts.queued} queued`);
  if (counts.completed) parts.push(`${counts.completed} complete`);
  if (counts.failed) parts.push(`${counts.failed} failed`);
  return parts.join(' · ');
};

export const isSameGroup = (left, right) =>
  norm(left) === norm(right);