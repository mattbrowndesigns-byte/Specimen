// How long a name may be, in one place, read by the form that takes it and the
// route that stores it -- the two have to agree, or an import or an MCP call
// arrives with something the form would never have allowed.
//
// None of these existed until the break-ui pass on 2026-11-30 found that a
// site name, a resource title, a collection name and a tag typed by hand had
// no limit anywhere. The numbers are generous on purpose: a real page title
// runs to about 70 characters, and the point is to stop a pasted paragraph,
// not to make anyone shorten a name they meant.
export const NAME_MAX = 120; // a site's or component's name, a resource's title
export const COLLECTION_NAME_MAX = 80;
export const TAG_LABEL_MAX = 60; // matches the rename field in TagDialogs

// For names the app writes itself (a page's title at save): shortened rather
// than refused, because nobody typed it and nobody can fix it.
export function clip(text, max) {
  if (typeof text !== "string") return text;
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max - 1).join("").trimEnd()}…` : text;
}

export function tooLong(text, max) {
  return typeof text === "string" && [...text].length > max;
}
