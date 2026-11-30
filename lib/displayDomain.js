// A domain as a person would read it. An international domain is stored and
// sent in its ASCII form -- `xn--wgv71a119e.jp` -- because that is what a URL's
// hostname always is, and that form is what every row was showing. This turns
// each `xn--` label back into its own script for display only; the stored
// value, the link and every comparison keep the ASCII form.
//
// The decoder is RFC 3492's, about thirty lines, rather than a dependency for
// one function. Anything it can't decode is shown as it came.
const BASE = 36, TMIN = 1, TMAX = 26, SKEW = 38, DAMP = 700, INITIAL_BIAS = 72, INITIAL_N = 128;

function adapt(delta, points, first) {
  delta = first ? Math.floor(delta / DAMP) : delta >> 1;
  delta += Math.floor(delta / points);
  let k = 0;
  while (delta > ((BASE - TMIN) * TMAX) >> 1) {
    delta = Math.floor(delta / (BASE - TMIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - TMIN + 1) * delta) / (delta + SKEW));
}

function digit(cp) {
  if (cp >= 48 && cp <= 57) return cp - 22; // 0-9 -> 26-35
  if (cp >= 65 && cp <= 90) return cp - 65; // A-Z
  if (cp >= 97 && cp <= 122) return cp - 97; // a-z
  return BASE;
}

function decodeLabel(input) {
  const out = [];
  const cut = input.lastIndexOf("-");
  for (let j = 0; j < Math.max(cut, 0); j++) out.push(input.charCodeAt(j));
  let n = INITIAL_N, bias = INITIAL_BIAS, i = 0;
  for (let index = cut > 0 ? cut + 1 : 0; index < input.length; ) {
    const oldi = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      if (index >= input.length) throw new Error("bad input");
      const d = digit(input.charCodeAt(index++));
      if (d >= BASE) throw new Error("bad digit");
      i += d * w;
      const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
      if (d < t) break;
      w *= BASE - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

export function displayDomain(domain) {
  if (typeof domain !== "string" || !domain.includes("xn--")) return domain;
  return domain
    .split(".")
    .map((label) => {
      if (!label.toLowerCase().startsWith("xn--")) return label;
      try {
        return decodeLabel(label.slice(4));
      } catch {
        return label;
      }
    })
    .join(".");
}
