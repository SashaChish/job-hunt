export type PageItem =
  | { readonly kind: 'page'; readonly page: number }
  | { readonly kind: 'gap'; readonly after: number };

const FIRST_PAGE = 1;
const PAGES_SHOWN_WITHOUT_GAPS = 7;

const withGaps = (pages: readonly number[]): PageItem[] =>
  pages.flatMap((page, index): PageItem[] => {
    const previous = index > 0 ? pages[index - 1] : undefined;
    if (previous === undefined || page - previous === 1) return [{ kind: 'page', page }];
    return [
      { kind: 'gap', after: previous },
      { kind: 'page', page },
    ];
  });

export const pageItems = (current: number, pageCount: number): PageItem[] => {
  if (pageCount <= PAGES_SHOWN_WITHOUT_GAPS) {
    return withGaps(Array.from({ length: pageCount }, (_, index) => index + FIRST_PAGE));
  }
  const kept = [FIRST_PAGE, current - 1, current, current + 1, pageCount].filter(
    (page) => page >= FIRST_PAGE && page <= pageCount,
  );
  return withGaps([...new Set(kept)].toSorted((first, second) => first - second));
};
