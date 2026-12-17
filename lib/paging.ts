export const MAX_PAGE = 10_000;

/** Reads `?page=` from the address. Anything odd means the first page. */
export function pageNumber(input: unknown): number {
  const page = Number(input);
  return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
}
