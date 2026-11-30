// <copyright file="useTransferColumnState.js" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import {
  columnMinWidth,
  defaultColumnWidths,
  loadColumnState,
  saveColumnState,
} from '../../lib/transferColumns';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Shared column state (order / visibility / widths) and the drag + resize
 * handlers for the flat and grouped transfer tables. State is persisted per
 * direction so both views stay in sync.
 */
export const useTransferColumnState = (direction) => {
  const [colState, setColState] = useState(() => loadColumnState(direction));
  const startDragRef = useRef(null);

  useEffect(() => {
    setColState(loadColumnState(direction));
  }, [direction]);

  const persistAndSave = useCallback((updater) => {
    setColState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveColumnState(direction, next);
      return next;
    });
  }, [direction]);

  const toggleVisible = useCallback((key) => {
    persistAndSave((prev) => ({
      ...prev,
      visible: { ...prev.visible, [key]: !prev.visible[key] },
    }));
  }, [persistAndSave]);

  const setColumnWidth = useCallback((key, width) => {
    persistAndSave((prev) => ({
      ...prev,
      widths: {
        ...prev.widths,
        [key]: Math.max(columnMinWidth(key), width),
      },
    }));
  }, [persistAndSave]);

  const resetWidths = useCallback(() => {
    persistAndSave((prev) => ({
      ...prev,
      widths: defaultColumnWidths(),
    }));
  }, [persistAndSave]);

  const handleDragStart = useCallback((event, key) => {
    startDragRef.current = key;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', key);
  }, []);

  const handleDragOver = useCallback((event) => {
    event.preventDefault();
  }, []);

  const handleDrop = useCallback((event) => {
    event.preventDefault();
    const from = startDragRef.current;
    const to = event.currentTarget.dataset.colkey;
    if (!from || !to || from === to) return;
    persistAndSave((prev) => {
      const order = [...prev.order];
      const i = order.indexOf(from);
      const j = order.indexOf(to);
      if (i < 0 || j < 0) return prev;
      order.splice(i, 1);
      order.splice(j, 0, from);
      return { ...prev, order };
    });
  }, [persistAndSave]);

  const handleResizeMouseDown = useCallback((event, key) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = colState.widths[key] || 60;
    const onMove = (ev) => setColumnWidth(key, startWidth + ev.clientX - startX);
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [colState.widths, setColumnWidth]);

  return {
    colState,
    toggleVisible,
    setColumnWidth,
    resetWidths,
    handleDragStart,
    handleDragOver,
    handleDrop,
    handleResizeMouseDown,
  };
};

export default useTransferColumnState;