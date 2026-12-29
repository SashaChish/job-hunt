import { describe, expect, it } from 'vitest';
import { pageItems } from './pageNumbers';

const page = (value: number) => ({ kind: 'page', page: value });
const gap = (after: number) => ({ kind: 'gap', after });

describe('pageItems', () => {
  it('shows every page while seven or fewer fit', () => {
    expect(pageItems(1, 1)).toEqual([page(1)]);
    expect(pageItems(5, 7)).toEqual([1, 2, 3, 4, 5, 6, 7].map(page));
  });

  it('keeps the first, the last, the current page and one on each side of it', () => {
    expect(pageItems(6, 12)).toEqual([
      page(1),
      gap(1),
      page(5),
      page(6),
      page(7),
      gap(7),
      page(12),
    ]);
  });

  it('leaves no gap beside the first page and the last', () => {
    expect(pageItems(1, 12)).toEqual([page(1), page(2), gap(2), page(12)]);
    expect(pageItems(2, 12)).toEqual([page(1), page(2), page(3), gap(3), page(12)]);
    expect(pageItems(12, 12)).toEqual([page(1), gap(1), page(11), page(12)]);
  });

  it('shows eight pages with a gap on each side', () => {
    expect(pageItems(4, 8)).toEqual([page(1), gap(1), page(3), page(4), page(5), gap(5), page(8)]);
  });
});
