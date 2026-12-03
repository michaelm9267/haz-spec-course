// Paging for search dropdowns: a page holds 20% of the matches, at least 10 and at most 50.
// When there are more matches than one page holds, the dropdown shows Prev / Next.

export const PAGE_MIN = 10;
export const PAGE_MAX = 50;
export const PAGE_SHARE = 0.2;

/** Results per page for `total` matches: 20% of them, between 10 and 50. */
export const pageSizeFor = (total) => Math.min(PAGE_MAX, Math.max(PAGE_MIN, Math.ceil(total * PAGE_SHARE)));

/** Where page `page` (1-based, clamped) of `total` matches falls. */
export function pageOf(total, page) {
  const size = pageSizeFor(total);
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(Math.max(1, page), pages);
  const offset = (p - 1) * size;
  return { page: p, pages, size, total, offset, from: total ? offset + 1 : 0, to: Math.min(total, offset + size) };
}

/** One page of an array of matches, with the paging details. */
export function paginate(list, page) {
  const info = pageOf(list.length, page);
  return { ...info, rows: list.slice(info.offset, info.offset + info.size) };
}
