"use client";
import { useEffect, useState } from "react";

// Worst-case data, for the dev server only. Never ships: the root layout mounts
// this only when NODE_ENV is "development", and the wrapper below checks again.
//
// The worst case enters where the real data does -- the API responses -- so
// what breaks is the component and not a hand-edited copy of it. Rather than
// invent a fixture shaped like each route (and drift from it), this takes the
// real response and rewrites the first few rows of it, one failure per row, the
// way real data mixes them. A record keeps its id, so its own page gets the
// same treatment as its card.
//
// States: demo (untouched), worst, empty, one, huge (1,284 rows). Chosen with
// ?data=worst on any URL, or the switch at the foot of the screen, and kept in
// sessionStorage so client navigation and reloads keep it.

const KEY = "specimen.dev.data";
const STATES = [
  ["demo", "Demo data"],
  ["worst", "Worst case"],
  ["empty", "Empty"],
  ["one", "One"],
  ["huge", "1,284 rows"],
];

const LONG_SUMMARY =
  "A Warsaw-based architecture and interiors practice whose homepage opens on a full-bleed slideshow of residential projects, then steps through a services grid, a press strip of nine publication logos, a long-form studio history with pull quotes, a team section of thirty-two portraits with hover bios, a project archive filterable by city and year, a newsletter sign-up, and a mega footer carrying addresses for three offices in Warsaw, Kraków and Gdańsk. ".repeat(4);

const BROKEN_ICON = "https://example.com/this-icon-does-not-exist-404.png";

function tag(id, label, facet = "block_pattern", group = "Block / Pattern") {
  return { id: `worst-tag-${id}`, facet, label, is_approved: true, group, slug: `worst-${id}` };
}

const LONG_TAG = tag("long", "Customer Feedback From Enterprise Onboarding Flows");
const GERMAN_GROUP = {
  key: "g_worstcas",
  label: "Benachrichtigungseinstellungen", // 30 characters: LABEL_MAX exactly
  question: null,
  kinds: ["site", "component", "visual", "resource"],
  all_kinds: ["site", "component", "visual", "resource"],
  built_in: false,
  hidden: false,
  filled_by: "ai",
};
const GERMAN_TAG = tag("german", "Benachrichtigungseinstellungen", "g_worstcas", GERMAN_GROUP.label);
const PENDING_TAG = { ...tag("pending", "Paramètres de confidentialité et de sécurité", "aesthetic", "Aesthetic"), is_approved: false };
const MANY_TAGS = [
  "Hero Carousel", "Logo Strip", "Card Bento", "Stat Strip", "Testimonial Carousel",
  "Tab Vertical", "Accordion FAQ", "CTA Band", "Table Pricing", "Footer Mega",
  "Marquee", "Timeline",
].map((l, i) => tag(`many-${i}`, l));

// One failure per row, spread across the rows a screen shows first.
// The first is empty on purpose: the newest site in the demo is the one the
// staged Add holds back, so whatever lands on it is never seen.
const SITE_PATCHES = [
  {},
  { name: "Aleksandra Wiśniewska-Kowalczyk Architekci — Pracownia Projektowa", summary: LONG_SUMMARY, tags: [...MANY_TAGS, LONG_TAG, GERMAN_TAG, PENDING_TAG], needs_review: true },
  { name: null, domain: "bartholomew-fitzgerald-northwind-industries-holdings.example.com", url: "https://bartholomew-fitzgerald-northwind-industries-holdings.example.com/en-gb/workspaces/acme/projects/q3-launch?tab=comments", needs_review: true },
  { name: "J", summary: null, tags: [], favicon_url: null, needs_review: true },
  { name: "王秀英設計事務所｜ブランディングとウェブデザインの専門スタジオ", domain: "xn--wgv71a119e.example.jp" },
  { name: "نور الهدى عبد الرحمن للتصميم", domain: "noor.example.sa" },
  { name: "🦊 Fox & Friends <script>alert(1)</script> &amp; **bold**", favicon_url: null },
  { name: "Đặng Thị Ngọc Hân Studio", favicon_url: BROKEN_ICON, favicon_fills: true },
  { name: "Benachrichtigungseinstellungenverwaltungsgesellschaft", tags: [LONG_TAG] },
  { name: "Line one\nLine two", capture: [], capture_state: null, capture_error: null },
  { name: "Christopher Alexander Montgomery III", capture: [], capture_state: "failed", capture_error: "page.goto: net::ERR_NAME_NOT_RESOLVED at https://example.test/" },
];

const FOLDER_FR = tag("folder-fr", "Paramètres de confidentialité", "resource_type", "Folders");
const FOLDER_DE = tag("folder-de", "Benachrichtigungseinstellungen", "resource_type", "Folders");
const RESOURCE_PATCHES = [
  { title: "Aleksandra Wiśniewska-Kowalczyk's Complete Icon Library for Product Design Engineers", summary: LONG_SUMMARY, tags: [FOLDER_FR, FOLDER_DE], needs_review: true },
  { title: null, domain: "bartholomew-fitzgerald-northwind-industries-holdings.example.com", url: "https://bartholomew-fitzgerald-northwind-industries-holdings.example.com/docs/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f" },
  { title: "J", summary: null, tags: [], favicon_url: null },
  { title: "王秀英のデザインリソース集", favicon_url: BROKEN_ICON },
  { title: "🦊 <script>alert(1)</script> &amp;", favicon_url: null },
  { title: "IMG_20250914_183022_HDR_portrait_edited_edited.HEIC" },
];

const COLLECTION_PATCHES = [
  { name: "Aleksandra's Transportation, Wayfinding and Civic Signage Brand Research (2026)", item_count: 1284 },
  { name: "J", item_count: 1, preview: [] },
  { name: "Benachrichtigungseinstellungenverwaltungsgesellschaft", item_count: 0, preview: [] },
  { name: "🦊 <b>Fox</b>", item_count: 2 },
];

function readState() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("data");
    if (fromUrl && STATES.some(([k]) => k === fromUrl)) {
      sessionStorage.setItem(KEY, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(KEY) || "demo";
  } catch {
    return "demo";
  }
}

// Which id gets which patch is decided once per list and remembered, so a
// record's own page (a fresh load, a different route) matches its card.
function assignments(kind, rows, patches) {
  const storeKey = `${KEY}.ids.${kind}`;
  let map = {};
  try {
    map = JSON.parse(sessionStorage.getItem(storeKey) || "{}");
  } catch {}
  if (Object.keys(map).length === 0 && rows.length) {
    const sorted = [...rows].sort(
      (a, b) => String(b.saved_at || b.created_at).localeCompare(String(a.saved_at || a.created_at)) || String(a.id).localeCompare(String(b.id)),
    );
    sorted.slice(0, patches.length).forEach((row, i) => { map[row.id] = i; });
    try { sessionStorage.setItem(storeKey, JSON.stringify(map)); } catch {}
  }
  return map;
}

function patchRows(kind, rows, patches) {
  const map = assignments(kind, rows, patches);
  return rows.map((row) => (row.id in map ? { ...row, ...patches[map[row.id]] } : row));
}

function patchOne(kind, row, patches) {
  if (!row) return row;
  let map = {};
  try { map = JSON.parse(sessionStorage.getItem(`${KEY}.ids.${kind}`) || "{}"); } catch {}
  return row.id in map ? { ...row, ...patches[map[row.id]] } : row;
}

function resize(rows, state) {
  if (state === "empty") return [];
  // The oldest, not the newest: the demo holds its newest site back.
  if (state === "one") return rows.slice(-1);
  if (state === "huge" && rows.length) {
    return Array.from({ length: 1284 }, (_, i) => {
      const src = rows[i % rows.length];
      return i < rows.length ? src : { ...src, id: `${src.id}-copy-${i}` };
    });
  }
  return rows;
}

const LIST_ROUTES = {
  "/api/sites": ["sites", "site", SITE_PATCHES],
  "/api/resources": ["resources", "resource", RESOURCE_PATCHES],
  "/api/collections": ["collections", "collection", COLLECTION_PATCHES],
};

function transform(path, data, state) {
  if (!data || typeof data !== "object") return data;

  const list = LIST_ROUTES[path];
  if (list) {
    const [key, kind, patches] = list;
    if (!Array.isArray(data[key])) return data;
    let rows = data[key];
    if (state === "worst") rows = patchRows(kind, rows, patches);
    return { ...data, [key]: resize(rows, state) };
  }

  if (path === "/api/tags") {
    if (state === "empty") return { ...data, tags: [] };
    if (state !== "worst") return data;
    const tags = (data.tags || []).map((t, i) =>
      i === 0 ? { ...t, usage_count: 1284 } : i === 1 ? { ...t, usage_count: 1, counts: { site: 1 } } : t,
    );
    const extra = [
      ...[LONG_TAG, GERMAN_TAG, PENDING_TAG].map((t) => ({ ...t, counts: { site: 1 }, usage_count: 1 })),
      ...[FOLDER_FR, FOLDER_DE].map((t) => ({ ...t, counts: { resource: 1 }, usage_count: 1 })),
    ];
    return { ...data, tags: [...tags, ...extra], groups: [...(data.groups || []), GERMAN_GROUP] };
  }

  if (state !== "worst") return data;
  let m;
  if ((m = path.match(/^\/api\/sites\/([^/]+)$/)) && data.site) {
    return { ...data, site: patchOne("site", data.site, SITE_PATCHES) };
  }
  if ((m = path.match(/^\/api\/collections\/([^/]+)$/)) && data.collection) {
    return { ...data, collection: patchOne("collection", data.collection, COLLECTION_PATCHES) };
  }
  if (path.startsWith("/api/shared/") && Array.isArray(data.sites)) {
    return {
      ...data,
      owner: data.owner ? { ...data.owner, name: "Christopher Alexander Montgomery III" } : data.owner,
      ownerName: data.ownerName ? "Christopher Alexander Montgomery III" : data.ownerName,
      sites: patchRows("site", data.sites, SITE_PATCHES),
      resources: Array.isArray(data.resources) ? patchRows("resource", data.resources, RESOURCE_PATCHES) : data.resources,
    };
  }
  return data;
}

// Installed when the module loads rather than in an effect, so it is in place
// before the first fetch any page makes on mount.
if (typeof window !== "undefined" && process.env.NODE_ENV === "development" && !window.__kivliDevFixtures) {
  window.__kivliDevFixtures = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await original(input, init);
    const state = readState();
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (state === "demo" || method !== "GET" || !res.ok) return res;
    let url;
    try {
      url = new URL(typeof input === "string" ? input : input.url, window.location.origin);
    } catch {
      return res;
    }
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return res;
    if (!(res.headers.get("content-type") || "").includes("application/json")) return res;
    const data = await res.clone().json().catch(() => null);
    if (!data) return res;
    const next = transform(url.pathname, data, state);
    if (next === data) return res;
    return new Response(JSON.stringify(next), { status: res.status, headers: res.headers });
  };
}

// Plain chrome, inline, so nothing about it reaches the app's stylesheets. It
// takes the app's tokens only so it stays legible in both themes.
const TRACK = {
  position: "fixed", bottom: 12, left: "50%", transform: "translateX(-50%)", zIndex: 2147483000,
  display: "flex", gap: 2, padding: 3, borderRadius: 999,
  background: "var(--field-bg)", border: "1px solid var(--border-strong)",
  font: "12px/1 -apple-system, system-ui, sans-serif", boxShadow: "0 2px 8px rgba(0,0,0,.12)",
};
const PILL = {
  font: "inherit", padding: "6px 10px", borderRadius: 999, border: 0,
  background: "transparent", color: "var(--text-muted)", cursor: "pointer", whiteSpace: "nowrap",
};
const PILL_ON = { background: "var(--surface)", color: "var(--text)" };

export default function DevFixtures() {
  const [state, setState] = useState(null);
  useEffect(() => setState(readState()), []);
  if (!state) return null;

  function choose(next) {
    try {
      sessionStorage.setItem(KEY, next);
      if (next === "demo") {
        Object.keys(sessionStorage).filter((k) => k.startsWith(`${KEY}.ids.`)).forEach((k) => sessionStorage.removeItem(k));
      }
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.set("data", next);
    window.location.href = url.toString();
  }

  return (
    <div role="group" aria-label="Dev data" style={TRACK}>
      {STATES.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={state === key}
          onClick={() => choose(key)}
          style={state === key ? { ...PILL, ...PILL_ON } : PILL}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
