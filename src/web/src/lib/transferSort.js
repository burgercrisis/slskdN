// <copyright file="transferSort.js" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import { isStateSucceeded } from './transfers';
import { getExtension, getFileName } from './util';

const clampProgressPercent = (value) => {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
};

/**
 * Sort key extraction for a transfer row. Shared by the flat and grouped
 * transfer tables so both order values identically.
 */
export const transferSortValue = (transfer, key) => {
  switch (key) {
    case 'name':       return (getFileName(transfer.filename) ?? '').toLowerCase();
    case 'peer':       return (transfer.username ?? '').toLowerCase();
    case 'extension':  return getExtension(transfer.filename)?.toLowerCase() ?? '';
    case 'directory':  return (transfer.filename ?? '').toLowerCase();
    case 'local':      return (transfer.localFilename ?? transfer.destinationDirectory ?? '').toLowerCase();
    case 'artist':     return (transfer.artist ?? '').toLowerCase();
    case 'album':      return (transfer.album ?? '').toLowerCase();
    case 'title':      return (transfer.title ?? '').toLowerCase();
    case 'track':      return transfer.trackNumber ?? 0;
    case 'year':       return transfer.year ?? 0;
    case 'size':       return transfer.size ?? 0;
    case 'progress':   return isStateSucceeded(transfer.state) ? 100 : clampProgressPercent(transfer.percentComplete);
    case 'speed': {
      if (transfer.state !== 'InProgress' && !isStateSucceeded(transfer.state)) return -1;
      return Number.isFinite(transfer.averageSpeed) ? transfer.averageSpeed : 0;
    }
    case 'eta':        return transfer.state === 'InProgress' ? transfer.remainingTime ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
    case 'state':      return (transfer.state ?? '').toLowerCase();
    case 'elapsed':    return transfer.elapsedTime ?? 0;
    case 'remaining':  return transfer.bytesRemaining ?? 0;
    case 'requested':  return new Date(transfer.requestedAt || transfer.enqueuedAt || transfer.startTime || transfer.endTime || 0).getTime();
    case 'started':    return transfer.startTime ? new Date(transfer.startTime).getTime() : 0;
    case 'completed':  return transfer.endTime ? new Date(transfer.endTime).getTime() : 0;
    case 'bitrate':    return transfer.bitRate ?? 0;
    case 'samplerate': return transfer.sampleRate ?? 0;
    case 'length':     return transfer.length ?? 0;
    default:           return 0;
  }
};

/**
 * Return a new array sorted by the given { key, direction } descriptor.
 */
export const sortTransfers = (transfers = [], sort = { key: 'requested', direction: 'descending' }) => {
  // Decorate once (O(n) key extraction), sort, then undecorate — avoids recomputing
  // each row's sort key twice per comparison (2·n·log n → n).
  const direction = sort.direction === 'ascending' ? 1 : -1;
  return transfers
    .map((transfer) => ({ transfer, value: transferSortValue(transfer, sort.key) }))
    .sort((a, b) => {
      if (a.value < b.value) return -direction;
      if (a.value > b.value) return direction;
      return 0;
    })
    .map((entry) => entry.transfer);
};