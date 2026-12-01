// <copyright file="useWishlistItemMatch.js" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import { useEffect, useState } from 'react';
import * as wishlistAPI from './wishlist';

const CACHE_TTL_MS = 30_000;

let cachedItems = null;
let cachedAt = 0;
let inFlight = null;

const normalize = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

/**
 * Load the wishlist, memoizing the result briefly so opening several searches
 * in a row does not refetch for each one.
 */
export const loadWishlistItems = async ({ force = false } = {}) => {
  const now = Date.now();

  if (!force && cachedItems && now - cachedAt < CACHE_TTL_MS) {
    return cachedItems;
  }

  if (!force && inFlight) {
    return inFlight;
  }

  inFlight = wishlistAPI
    .getAll()
    .then((items) => {
      cachedItems = Array.isArray(items) ? items : [];
      cachedAt = Date.now();
      return cachedItems;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
};

/**
 * Resolve a wishlist item id from a search phrase. Returns null unless exactly
 * one wishlist item matches, so an ambiguous phrase never links to the wrong
 * item.
 */
export const matchWishlistItemId = (items, searchText) => {
  const target = normalize(searchText);
  if (!target || !Array.isArray(items)) {
    return null;
  }

  const matches = items.filter((item) => normalize(item?.searchText) === target);
  return matches.length === 1 ? matches[0].id : null;
};

/**
 * Prefer the search's own wishlistItemId; otherwise fall back to a unique
 * searchText match against the wishlist. This keeps the Wishlist actions
 * available for re-run ("Search Again") and legacy searches that were created
 * without an explicit link.
 */
export const useWishlistItemMatch = (search) => {
  const provided = search?.wishlistItemId ?? null;
  const searchText = search?.searchText;
  const [matchedId, setMatchedId] = useState(null);

  useEffect(() => {
    if (provided || !searchText) {
      setMatchedId(null);
      return undefined;
    }

    let cancelled = false;

    loadWishlistItems()
      .then((items) => {
        if (!cancelled) {
          setMatchedId(matchWishlistItemId(items, searchText));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMatchedId(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [provided, searchText]);

  return provided ?? matchedId;
};

export default useWishlistItemMatch;