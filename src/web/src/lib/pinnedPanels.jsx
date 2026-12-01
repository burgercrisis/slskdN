// <copyright file="pinnedPanels.js" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const STORAGE_KEY = 'slskdn-pinned-panels';

const PinnedPanelsContext = createContext({
  pinned: new Set(),
  recompute: () => {},
  register: () => () => {},
  toggle: () => {},
});

const loadPinned = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const ids = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
};

/**
 * Tracks which panels are pinned (sticky) across the app. Pinned ids are
 * persisted per browser. Each registered panel reports its height so the
 * provider can compute a stacking offset (`--pin-offset`) for every pinned
 * panel, keeping multiple pinned panels from overlapping.
 */
export const PinnedPanelsProvider = ({ children }) => {
  const [pinned, setPinned] = useState(loadPinned);
  const pinnedRef = useRef(pinned);
  const panelsRef = useRef(new Map()); // id -> { el, height }
  const orderRef = useRef([]); // registration order (fallback)

  useEffect(() => {
    pinnedRef.current = pinned;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...pinned]));
    } catch {
      // ignore persistence failures
    }
  }, [pinned]);

  const recompute = useCallback(() => {
    const ids = orderRef.current.filter((id) => pinnedRef.current.has(id));

    // Sort by DOM position so offsets follow visual order, not pin order.
    ids.sort((a, b) => {
      const ea = panelsRef.current.get(a)?.el;
      const eb = panelsRef.current.get(b)?.el;
      if (!ea || !eb) return 0;
      return ea.compareDocumentPosition(eb) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1;
    });

    let offset = 0;
    const firstEl = ids.length
      ? panelsRef.current.get(ids[0])?.el
      : null;
    const baseTop = firstEl?.style.getPropertyValue('--pin-natural-top') || '';

    for (const id of ids) {
      const entry = panelsRef.current.get(id);
      if (!entry?.el) continue;
      if (baseTop) {
        entry.el.style.setProperty('--pin-top', baseTop);
      } else {
        entry.el.style.removeProperty('--pin-top');
      }
      entry.el.style.setProperty('--pin-offset', `${offset}px`);
      offset += entry.height || 0;
    }
  }, []);

  useEffect(() => {
    recompute();
  }, [pinned, recompute]);

  const register = useCallback((id, el) => {
    if (!el) return () => {};

    panelsRef.current.set(id, { el, height: el.offsetHeight || 0 });
    if (!orderRef.current.includes(id)) {
      orderRef.current.push(id);
    }

    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
        const entry = panelsRef.current.get(id);
        if (entry) {
          entry.height = entry.el.offsetHeight || 0;
        }
        recompute();
      })
      : null;
    observer?.observe(el);
    recompute();

    return () => {
      observer?.disconnect();
      panelsRef.current.delete(id);
      orderRef.current = orderRef.current.filter((candidate) => candidate !== id);
      recompute();
    };
  }, [recompute]);

  const toggle = useCallback((id) => {
    setPinned((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ pinned, toggle, register, recompute }),
    [pinned, toggle, register, recompute],
  );

  return (
    <PinnedPanelsContext.Provider value={value}>
      {children}
    </PinnedPanelsContext.Provider>
  );
};

export const usePinnedPanels = () => useContext(PinnedPanelsContext);

export const usePinnedPanel = (id) => {
  const context = usePinnedPanels();
  const pinned = Boolean(context?.pinned?.has(id));
  const toggle = useCallback(() => context?.toggle?.(id), [context, id]);
  return { pinned, toggle };
};

export default PinnedPanelsProvider;