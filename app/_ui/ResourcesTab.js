"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp,
  Check,
  Folder,
  FolderOpen,
  Pencil,
  Inbox,
  List,
  AlignJustify,
  Share2,
  SlidersHorizontal,
  LayoutGrid,
} from "lucide-react";
import Favicon from "./Favicon";
import SaveActions from "./SaveActions";
import AddMenu from "./AddMenu";
import ResourceModal from "./ResourceModal";
import FilterModal from "./FilterModal";
import Notice from "./Notice";
import ClampedSummary from "./ClampedSummary";
import ResourceProgress from "./ResourceProgress";
import ShareModal from "./ShareModal";
import FeatureRotator from "./FeatureRotator";
import SearchField from "./SearchField";
import SearchElsewhere from "./SearchElsewhere";
import ResultCount from "./ResultCount";
import NoMatches from "./NoMatches";
import LibrarySkeleton from "./LibrarySkeleton";
import useEdgeFade from "./useEdgeFade";
import { useDemoHold } from "./demoState";
import { displayDomain } from "@/lib/displayDomain";
import { formatCount } from "@/lib/formatCount";

// A resource whose title was cleared, or never found, is called by its domain
// -- and then the domain isn't printed a second time beside itself.
function resourceName(resource) {
  return resource.title || displayDomain(resource.domain);
}
function hasOwnTitle(resource) {
  return Boolean(resource.title) && resource.title !== resource.domain;
}

// The library's three views, in the same order. A resource card has no
// picture and doesn't pretend to: it is the brand mark, the name, where it
// lives, a short description and its folders, laid out as a tile so a
// screenful of tools reads as a set rather than as a list.
const VIEWS = [
  { id: "cards", label: "Cards", Icon: LayoutGrid },
  { id: "list", label: "List", Icon: List },
  { id: "headlines", label: "Headlines", Icon: AlignJustify },
];

const SORTS = [
  { id: "newest", label: "Newest First" },
  { id: "oldest", label: "Oldest First" },
  { id: "az", label: "Name A–Z" },
  { id: "za", label: "Name Z–A" },
];

// Rows are cheap to render next to a card, but a library of several hundred
// links still shouldn't all arrive to show you the newest twenty.
const PAGE_SIZE = 40;

// The sentinel for "no type tag yet". It's a folder in the strip rather than a
// state you have to go looking for: the whole point of the strip is that
// everything is somewhere, and the things that are nowhere are the ones that
// need you.
// The group the folder strip is drawn from.
const FOLDER = "resource_type";
const UNSORTED = "__unsorted__";

export default function ResourcesTab({
  allTags,
  groups,
  refreshKey,
  onAdd,
  newResource,
  describeId,
  onResourceHandled,
  incomingQuery,
  onIncomingUsed,
  onSearchElsewhere,
}) {
  const [loadedResources, setResources] = useState([]);
  const [query, setQuery] = useState("");
  // A set rather than one id: the strip opens one folder at a time, the
  // Filters modal can tick several. Several are an OR -- "Icons or
  // Illustration" -- because a folder is one answer to one question.
  const [selected, setSelected] = useState(() => new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState("newest");
  const [view, setView] = useState("list");
  const [progress, setProgress] = useState(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [editing, setEditing] = useState(null);
  const [sharingFolder, setSharingFolder] = useState(null);
  const [describing, setDescribing] = useState(new Set());
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const sortRef = useRef(null);

  // In the demo, the Lucide row the staged Add replays arrives as a new row,
  // undescribed while it runs, the way a real save looks before the model
  // has answered.
  const resources = useDemoHold("resource", loadedResources, {
    dateField: "saved_at",
    inFlight: (r) => ({ ...r, summary: null, tags: [], demoDescribing: true }),
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/resources");
    if (res.ok) {
      const data = await res.json();
      setResources(data.resources || []);
    } else {
      setError("Couldn't load your resources");
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // A query handed over from another tab's dead end. It arrives once, is
  // applied once, and is cleared by the parent so switching back later doesn't
  // re-run a search you have since moved on from.
  useEffect(() => {
    if (incomingQuery == null) return;
    setQuery(incomingQuery);
    onIncomingUsed?.();
  }, [incomingQuery, onIncomingUsed]);

  useEffect(() => {
    try {
      const savedSort = localStorage.getItem("specimen.sort.resources");
      if (savedSort && SORTS.some((o) => o.id === savedSort))
        setSort(savedSort);
      const savedView = localStorage.getItem("specimen.view.resources");
      if (savedView && VIEWS.some((o) => o.id === savedView))
        setView(savedView);
    } catch {
      // localStorage can be unavailable; the defaults are fine.
    }
  }, []);

  useEffect(() => {
    function onDocClick(e) {
      if (sortRef.current && !sortRef.current.contains(e.target))
        setSortOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setSortOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // A saved resource is shown the instant its row exists and is described
  // afterwards, because there's no capture to wait on — the only slow part is
  // the model, and a row with a title and a favicon is already useful.
  const describe = useCallback(async (id, label) => {
    setDescribing((prev) => new Set(prev).add(id));
    // Only an Add shows the bar. A Regenerate from the modal has its own
    // spinner and shouldn't put a progress panel at the top of the page.
    if (label) setProgress({ label, done: false, queued: false });
    try {
      const res = await fetch(`/api/resources/${id}/enrich`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        setResources((prev) =>
          prev.map((r) => (r.id === id ? data.resource : r)),
        );
        if (label) {
          setProgress({
            label: data.resource.title || label,
            done: true,
            queued: Boolean(data.queued),
          });
          // A queued result is the only place that message appears and it asks
          // the reader to do nothing, so it sits longer than a clean finish.
          setTimeout(() => setProgress(null), data.queued ? 9000 : 2500);
        } else if (!data.described) {
          setError(
            data.queued
              ? "Saved. The AI was busy, so its summary will fill in within the hour."
              : "Saved, but the AI couldn't describe it. Open it and hit Regenerate.",
          );
        }
      }
    } catch {
      setProgress(null);
      setError("Saved, but the AI couldn't be reached.");
    } finally {
      setDescribing((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  // Two ways in, one effect. Saving from the dashboard hands over the whole row
  // so it can be shown before any request finishes; saving from another page
  // hands over only an id, and the row arrives with the list. Either way the
  // id is what says "this one still needs describing".
  useEffect(() => {
    if (!describeId) return;
    if (newResource) {
      setResources((prev) =>
        prev.some((r) => r.id === newResource.id)
          ? prev
          : [newResource, ...prev],
      );
    }
    onResourceHandled?.();
    describe(
      describeId,
      newResource?.title || newResource?.domain || "that link",
    );
  }, [describeId, newResource, describe, onResourceHandled]);

  const folders = useMemo(() => {
    const types = allTags.filter((t) => t.facet === FOLDER);
    const counts = new Map();
    let unsorted = 0;
    for (const resource of resources) {
      const tags = (resource.tags || []).filter((t) => t.facet === FOLDER);
      if (!tags.length) unsorted += 1;
      for (const tag of tags) counts.set(tag.id, (counts.get(tag.id) || 0) + 1);
    }
    // A folder nobody has put anything in is clutter, not an invitation —
    // the vocabulary ships with thirteen and most libraries will use six.
    const used = types
      .map((tag) => ({ ...tag, count: counts.get(tag.id) || 0 }))
      .filter((tag) => tag.count > 0)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    return { used, unsorted };
  }, [allTags, resources]);

  // Folders lead, ranked by how full they are, then titles, then domains. A
  // domain is worth offering here and isn't on the other tabs: half of what a
  // resource is remembered by is where it lives -- you look for "figma", not
  // for the title of the page.
  const searchTerms = useMemo(() => {
    const labels = folders.used.map((tag) => tag.label);
    const titles = resources.map((r) => r.title).filter(Boolean);
    const domains = resources.map((r) => r.domain).filter(Boolean);
    const seen = new Set();
    return [...labels, ...titles, ...domains].filter((label) => {
      const key = label.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [folders, resources]);

  // Redraw the edge fade when a folder appears or disappears: that changes how
  // far the strip scrolls without changing its box, so the ResizeObserver
  // alone would never hear about it.
  const [folderRef, folderFade] = useEdgeFade([
    folders.used.length,
    folders.unsorted,
  ]);

  // Only one real folder can be shared at a time, so the share control appears
  // only while exactly one is open.
  const openFolder = useMemo(() => {
    if (selected.size !== 1) return null;
    const [only] = selected;
    return only === UNSORTED ? null : folders.used.find((t) => t.id === only) || null;
  }, [selected, folders]);

  // The strip switches folders: pressing one opens it alone, pressing an open
  // one closes it. After the modal has ticked three, pressing one of them
  // takes just that one away rather than throwing the other two out with it.
  function pressFolder(id) {
    setSelected((prev) => {
      if (prev.has(id)) {
        const next = new Set(prev);
        next.delete(id);
        return next;
      }
      return new Set([id]);
    });
  }

  // The modal is a picture of the same strip: every folder that has anything
  // in it, Unsorted last, counts from this library rather than from the tag
  // table, which can't see an edit made a moment ago.
  const filterOptions = useMemo(() => {
    const options = folders.used.map((tag) => ({
      id: tag.id,
      label: tag.label,
      facet: FOLDER,
      usage_count: tag.count,
    }));
    if (folders.unsorted > 0) {
      options.push({ id: UNSORTED, label: "Unsorted", facet: FOLDER, usage_count: folders.unsorted });
    }
    // Any group the owner made, after the folders.
    return [...options, ...allTags.filter((t) => t.facet !== FOLDER)];
  }, [folders, allTags]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = resources;

    if (selected.size > 0) {
      // Folders are an OR, and so is any other group; between them it's an AND,
      // the same as every other tab.
      const byFacet = {};
      for (const tag of allTags) if (selected.has(tag.id)) (byFacet[tag.facet] ||= new Set()).add(tag.id);
      if (selected.has(UNSORTED)) byFacet[FOLDER] ||= new Set();
      list = list.filter((r) => {
        const ids = new Set((r.tags || []).map((t) => t.id));
        return Object.entries(byFacet).every(([facet, wanted]) => {
          if (facet === FOLDER && selected.has(UNSORTED) && !(r.tags || []).some((t) => t.facet === FOLDER)) return true;
          return [...wanted].some((tagId) => ids.has(tagId));
        });
      });
    }

    if (q) {
      list = list.filter((r) =>
        [
          r.title,
          r.summary,
          r.notes,
          r.url,
          ...(r.tags || []).map((t) => t.label),
        ]
          .filter(Boolean)
          .some((field) => field.toLowerCase().includes(q)),
      );
    }

    const byName = (a, b) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    const byDate = (a, b) => new Date(b.saved_at) - new Date(a.saved_at);
    const sorted = [...list];
    if (sort === "az") return sorted.sort(byName);
    if (sort === "za") return sorted.sort((a, b) => byName(b, a));
    if (sort === "oldest") return sorted.sort((a, b) => byDate(b, a));
    return sorted.sort(byDate);
  }, [resources, query, selected, sort]);

  useEffect(() => {
    setShown(PAGE_SIZE);
  }, [query, selected, sort]);

  function remember(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Not being able to remember a preference is not worth an error.
    }
  }

  function chooseSort(id) {
    setSort(id);
    setSortOpen(false);
    remember("specimen.sort.resources", id);
  }

  function chooseView(id) {
    setView(id);
    remember("specimen.view.resources", id);
  }

  function applyEdit(updated) {
    setResources((prev) =>
      prev.map((r) => (r.id === updated.id ? updated : r)),
    );
  }

  function removeResource(id) {
    setResources((prev) => prev.filter((r) => r.id !== id));
    setEditing(null);
  }

  const page = filtered.slice(0, shown);
  const remaining = filtered.length - page.length;

  return (
    <>
      {/* A save that half-worked is news, not a failure: the row is there.
          Only a library that wouldn't load is an error. */}
      {error &&
        (error.startsWith("Saved") ? (
          <Notice className="page-notice" onClose={() => setError(null)}>
            {error}
          </Notice>
        ) : (
          <p className="error">
            {error} <button onClick={() => setError(null)}>Dismiss</button>
          </p>
        ))}

      {progress && (
        <ResourceProgress
          label={progress.label}
          done={progress.done}
          queued={progress.queued}
        />
      )}

      <div className="toolbar">
        <SearchField
          placeholder="Search resources by name, summary, notes or tag…"
          value={query}
          onChange={setQuery}
          historyKey="specimen.recent.resources"
          terms={searchTerms}
        />
        {/* The strip is a quick way in; this is the whole list at once, so a
            library with more folders than fit on one line doesn't make you
            scroll sideways to find out what's there. */}
        {/* On a phone it is always there, because sort and view live in it. */}
        <button
          className={`filters-btn${filterOptions.length ? "" : " filters-btn-phone"}`}
          onClick={() => setFiltersOpen(true)}
        >
          <SlidersHorizontal size={15} />
          Filters{selected.size > 0 ? ` (${selected.size})` : ""}
        </button>
      </div>

      {/* The folders get their own line, like the tag strip on the other
          tabs, and the view and sort controls sit on the count's row below it
          -- the same arrangement Websites, Components and Visuals have. They
          used to share the folders' line, which made Resources the one tab
          whose controls moved. The strip fades at whichever edge still has
          folders past it, exactly as the dashboard's tag strip does. */}
      <div className="folder-bar">
        {(folders.used.length > 0 || folders.unsorted > 0) && (
          <div className={`folder-strip${folderFade}`} ref={folderRef}>
            {folders.used.map((tag) => {
              const on = selected.has(tag.id);
              return (
                <button
                  key={tag.id}
                  className={`folder${on ? " folder-on" : ""}`}
                  onClick={() => pressFolder(tag.id)}
                  aria-pressed={on}
                >
                  {on ? <FolderOpen size={17} /> : <Folder size={17} />}
                  <span className="folder-name">{tag.label}</span>
                  <span className="folder-count">{formatCount(tag.count)}</span>
                </button>
              );
            })}
            {folders.unsorted > 0 && (
              <button
                className={`folder folder-unsorted${selected.has(UNSORTED) ? " folder-on" : ""}`}
                onClick={() => pressFolder(UNSORTED)}
                aria-pressed={selected.has(UNSORTED)}
              >
                <Inbox size={17} />
                <span className="folder-name">Unsorted</span>
                <span className="folder-count">{folders.unsorted}</span>
              </button>
            )}
          </div>
        )}

      </div>

      <div className="results-bar">
        {loaded ? (
          <ResultCount
            count={filtered.length}
            noun="resource"
            query={query}
            onClear={() => setQuery("")}
          />
        ) : (
          <span className="result-count result-count-loading">Loading resources…</span>
        )}
        <div className="results-controls">
          {/* An icon, not a labelled button: sharing is an occasional aside and
            a third button beside List / Headlines / Newest First competed
            with the controls you actually reach for. Same treatment as the
            share control on a collection's page.

            Only a real folder can be shared. "Unsorted" is the absence of a
            tag rather than a tag, so there's nothing for a link to resolve
            to -- and a link whose contents change every time you file
            something would be a strange thing to have sent. */}
          {openFolder && (
            <button
              className="icon-btn"
              onClick={() => setSharingFolder(openFolder)}
              data-tip={`Share the ${openFolder.label} folder`}
              aria-label={`Share the ${openFolder.label} folder`}
            >
              <Share2 size={16} />
            </button>
          )}

          <div className="view-switch">
            {VIEWS.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={view === id ? "active" : ""}
                onClick={() => chooseView(id)}
                data-tip={label}
                aria-label={label}
                aria-pressed={view === id}
              >
                <Icon size={15} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="sort-menu" ref={sortRef}>
            <button
              className="sort-btn"
              onClick={() => setSortOpen((v) => !v)}
              aria-expanded={sortOpen}
            >
              <ArrowDownUp size={14} />
              {SORTS.find((o) => o.id === sort)?.label}
            </button>
            {sortOpen && (
              <div className="sort-pop">
                <span className="sort-pop-head">Sort By</span>
                {SORTS.map((option) => (
                  <button
                    key={option.id}
                    className={`sort-option${sort === option.id ? " sort-option-on" : ""}`}
                    onClick={() => chooseSort(option.id)}
                  >
                    <span className="sort-check">
                      {sort === option.id && <Check size={13} />}
                    </span>
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Same rule as LibraryBrowser: nothing is "empty" before the first
          answer, so the wait gets rows in the shape of the view you are in. */}
      {!loaded && (
        <LibrarySkeleton
          view={view === "list" ? "resources" : view === "cards" ? "resourceCards" : "headlines"}
          noun="resource"
        />
      )}

      {loaded && resources.length === 0 && (
        <div className="empty-state">
          <h2 className="empty-state-headline">
            The tools, not the inspiration.
          </h2>
          <p className="empty-state-body">
            An icon set, a stock library, an AI product. The links you save for
            what they do rather than how they look. No screenshot, no detail
            page. Just a title, a sentence and a folder.
          </p>
          {onAdd && <AddMenu onSubmit={onAdd} variant="hero" />}
          <FeatureRotator className="empty-state-rotator" />
        </div>
      )}
      {resources.length > 0 && filtered.length === 0 && (
        <NoMatches noun="resource" query={query}>
          {onSearchElsewhere && query.trim() && (
            <SearchElsewhere
              query={query}
              kind="resource"
              onGo={onSearchElsewhere}
            />
          )}
        </NoMatches>
      )}

      {view === "cards" && page.length > 0 && (
        <div className="grid grid-medium resource-grid">
          {page.map((resource) => (
            <div className="card resource-card" key={resource.id}>
              <div className="resource-card-top">
                <Favicon
                  url={resource.url}
                  faviconUrl={resource.favicon_url}
                  fills={resource.favicon_fills !== false}
                  alt={resource.title}
                />
                <span className="resource-actions">
                  <button
                    className="icon-btn"
                    onClick={() => setEditing(resource)}
                    data-tip="Edit"
                    aria-label={`Edit ${resource.title}`}
                  >
                    <Pencil size={15} />
                  </button>
                  <SaveActions
                    kind="resource"
                    id={resource.id}
                    name={resource.title}
                    isFavorite={resource.is_favorite}
                  />
                </span>
              </div>

              {/* The whole card opens the site, like a row does; the
                  controls and chips sit above the overlay. */}
              <a
                className="resource-card-title stretch-link"
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {resourceName(resource)}
              </a>
              {hasOwnTitle(resource) && <span className="resource-domain">{displayDomain(resource.domain)}</span>}

              {describing.has(resource.id) || resource.demoDescribing ? (
                <span className="resource-card-summary resource-summary-pending">Describing…</span>
              ) : (
                resource.summary && <ClampedSummary className="resource-card-summary" text={resource.summary} />
              )}

              {(resource.tags || []).length > 0 && (
                <span className="resource-tags">
                  {resource.tags.map((tag) => (
                    <button
                      key={tag.id}
                      className={`chip chip-filter${tag.is_approved ? "" : " chip-pending"}`}
                      onClick={() => setSelected(new Set([tag.id]))}
                    >
                      {tag.label}
                    </button>
                  ))}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {view === "list" && page.length > 0 && (
        <div className="resource-list">
          {page.map((resource) => (
            <div className="resource-row" key={resource.id}>
              <Favicon
                url={resource.url}
                faviconUrl={resource.favicon_url}
                fills={resource.favicon_fills !== false}
                alt={resource.title}
              />

              <div className="resource-body">
                <span className="resource-head">
                  {/* `stretch-link` grows this anchor's hit area to the whole
                      row. It stays one real link -- middle-click, right-click
                      and the focus order are unchanged -- and the edit,
                      favourite and collection controls sit above the overlay,
                      so the row opens the site and the controls still act on
                      the record. */}
                  <a
                    className="resource-title stretch-link"
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {resourceName(resource)}
                  </a>
                  {hasOwnTitle(resource) && <span className="resource-domain">{displayDomain(resource.domain)}</span>}
                </span>

                {describing.has(resource.id) || resource.demoDescribing ? (
                  <span className="resource-summary resource-summary-pending">
                    Describing…
                  </span>
                ) : (
                  resource.summary && (
                    <ClampedSummary className="resource-summary" text={resource.summary} />
                  )
                )}

                {(resource.tags || []).length > 0 && (
                  <span className="resource-tags">
                    {resource.tags.map((tag) => (
                      <button
                        key={tag.id}
                        className={`chip chip-filter${tag.is_approved ? "" : " chip-pending"}`}
                        onClick={() => setSelected(new Set([tag.id]))}
                      >
                        {tag.label}
                      </button>
                    ))}
                  </span>
                )}
              </div>

              <span className="resource-actions">
                <button
                  className="icon-btn"
                  onClick={() => setEditing(resource)}
                  data-tip="Edit"
                  aria-label={`Edit ${resource.title}`}
                >
                  <Pencil size={15} />
                </button>
                <SaveActions
                  kind="resource"
                  id={resource.id}
                  name={resource.title}
                  isFavorite={resource.is_favorite}
                />
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Title only: the favicon, the name, where it lives, and nothing else.
          For when you know what you're looking for and want forty of them on
          screen rather than eight. */}
      {view === "headlines" && page.length > 0 && (
        <div className="headline-list">
          {page.map((resource) => (
            <div className="headline-item" key={resource.id}>
              <Favicon
                url={resource.url}
                faviconUrl={resource.favicon_url}
                fills={resource.favicon_fills !== false}
                alt={resource.title}
              />
              <a
                className="row-name stretch-link"
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {resourceName(resource)}
              </a>
              {hasOwnTitle(resource) && <span className="row-domain">{displayDomain(resource.domain)}</span>}
              <span className="resource-actions headline-actions">
                <button
                  className="icon-btn"
                  onClick={() => setEditing(resource)}
                  data-tip="Edit"
                  aria-label={`Edit ${resource.title}`}
                >
                  <Pencil size={15} />
                </button>
                <SaveActions
                  kind="resource"
                  id={resource.id}
                  name={resource.title}
                  isFavorite={resource.is_favorite}
                />
              </span>
            </div>
          ))}
        </div>
      )}

      {remaining > 0 && (
        <div className="load-more-row">
          <button
            className="load-more"
            onClick={() => setShown((n) => n + PAGE_SIZE)}
          >
            Load More
          </button>
          <span className="load-more-count">
            Showing {formatCount(page.length)} of {formatCount(filtered.length)}
          </span>
        </div>
      )}

      {sharingFolder && (
        <ShareModal
          kind="folder"
          targetId={sharingFolder.id}
          title={`the ${sharingFolder.label} folder`}
          onClose={() => setSharingFolder(null)}
        />
      )}

      {filtersOpen && (
        <FilterModal
          allTags={filterOptions}
          groups={groups}
          selectedTagIds={selected}
          choices={[
            { key: "sort", label: "Sort By", value: sort, options: SORTS },
            { key: "view", label: "View", value: view, options: VIEWS },
          ]}
          onClose={() => setFiltersOpen(false)}
          onApply={(next, picked) => {
            setSelected(next);
            if (picked.sort !== sort) chooseSort(picked.sort);
            if (picked.view !== view) chooseView(picked.view);
            setFiltersOpen(false);
          }}
        />
      )}

      {editing && (
        <ResourceModal
          resource={editing}
          allTags={allTags}
          groups={groups}
          onSaved={applyEdit}
          onDeleted={removeResource}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
