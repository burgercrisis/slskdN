// <copyright file="useWishlistItemMatch.test.js" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import { matchWishlistItemId } from './useWishlistItemMatch';

describe('matchWishlistItemId', () => {
  const items = [
    { id: 'a', searchText: 'Tycho Awake' },
    { id: 'b', searchText: 'Boards of Canada' },
  ];

  it('matches a unique phrase case/whitespace-insensitively', () => {
    expect(matchWishlistItemId(items, '  tycho   AWAKE ')).toBe('a');
  });

  it('returns null when nothing matches', () => {
    expect(matchWishlistItemId(items, 'Aphex Twin')).toBeNull();
  });

  it('returns null when the phrase is ambiguous', () => {
    const duplicates = [
      { id: 'a', searchText: 'Tycho' },
      { id: 'b', searchText: 'tycho' },
    ];
    expect(matchWishlistItemId(duplicates, 'Tycho')).toBeNull();
  });

  it('returns null for an empty phrase', () => {
    expect(matchWishlistItemId(items, '   ')).toBeNull();
  });
});