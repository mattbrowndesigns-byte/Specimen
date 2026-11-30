// A count as a person reads it: 1,284, not 1284. Every number here comes from
// a fetch, so it renders in the browser and takes the reader's own locale.
const formatter = typeof Intl !== "undefined" ? new Intl.NumberFormat() : null;

export function formatCount(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return n ?? "";
  return formatter ? formatter.format(n) : String(n);
}
