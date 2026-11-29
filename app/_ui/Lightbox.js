"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Info, Maximize2, Minimize2, Sparkles, X } from "lucide-react";
import CopyForAI from "./CopyForAI";
import ModalShell from "./ModalShell";
import { useIsDemo } from "./demoState";
import SaveActions from "./SaveActions";
import TagCombobox from "./TagCombobox";
import VisualMedia from "./VisualMedia";
import { platformOf, sourceLabel } from "@/lib/platforms";
import { grabClip } from "@/lib/videoFrame";
import { rankRelated } from "@/lib/related";
import { BUILT_IN_GROUPS, tagRows } from "@/lib/tagGroups";

// A saved visual, opened the way images are meant to be opened: over the
// board, on a dark ground, fitted to the window, with a short caption under
// it -- what it is, who made it, two or three tags. Arrows at the edges (and
// the arrow keys) step through the board in the order it was showing.
//
// Everything else is behind Details, a panel that slides in from the right
// inside the lightbox: the summary, tag editing, notes, the rest of the
// project, similar work, delete. Most visits are looking, not editing, so the
// picture gets the room and the form stays out of the way until asked for.
//
// It goes through ModalShell like every overlay here, made full-screen by
// `.modal.lightbox`.

const DETAILS_KEY = "specimen.visuals.details";
// Matches the close transition in globals.css; the panel stays mounted this
// long after Hide so it can slide out rather than vanish.
const PANEL_EXIT_MS = 380;

// The height of a video's own control bar, measured off iOS Safari's: a swipe
// that starts in it is a scrub, not a step to the next picture.
const VIDEO_BAR_PX = 64;

// `items` is the board's list (for instant image, title and credit while the
// full record loads), `sequence` the ids to walk, `startId` the one opened.
// `onChange(id)` lets the host keep the address bar in step; `onDeleted(id)`
// and `onUpdated(visual)` keep the board in step with edits made here.
// Who made it, the same line in the caption and at the top of Details. The
// name goes to the person where that's known (a LinkedIn post), and otherwise
// to the page, which for a case study is the agency's own.
//
// An upload has no page and may have no maker on record; it says where it came
// from instead, quietly, so the missing credit reads as a fact and not as an
// omission.
function Credit({ visual, withOriginal = false }) {
  const name = visual.agency_name;
  const href = visual.creator_url || visual.url;
  // A page with no maker on record is where it's from, never who it's by.
  const label = name ? `By ${name}` : visual.url ? `From ${platformOf(visual.url)?.name || visual.domain}` : null;
  return (
    <span className="lightbox-caption-credit">
      {!label ? (
        <span className="lightbox-uploaded">Uploaded from your files</span>
      ) : href ? (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {label}
          <ArrowUpRight size={12} />
        </a>
      ) : (
        <span className="lightbox-credit-name">{label}</span>
      )}
      {/* When the name goes to the person, the page needs its own way back. */}
      {withOriginal && visual.url && href !== visual.url && (
        <>
          {" · "}
          <a className="lightbox-original" href={visual.url} target="_blank" rel="noopener noreferrer">
            {sourceLabel(visual.url)}
            <ArrowUpRight size={12} />
          </a>
        </>
      )}
      {/* The maker's own file, often larger than the copy kept here: the
          way to the best version of the image, so it stays, but quietly --
          the same size as the credit and in grey, so the two read as one
          line with the maker first rather than as a footnote beside it. */}
      {withOriginal && visual.source_image_url && (
        <>
          {" · "}
          <a className="lightbox-original" href={visual.source_image_url} target="_blank" rel="noopener noreferrer">
            Original file
            <ArrowUpRight size={12} />
          </a>
        </>
      )}
    </span>
  );
}

// Who made it, by hand: for a post Kivli couldn't read, a recording of one, or
// a name the page got wrong. The link is optional.
function CreditForm({ visual, onSave, onClose }) {
  const [name, setName] = useState(visual.agency_name || "");
  const [link, setLink] = useState(visual.creator_url || "");
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="lightbox-credit-form detail-section"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const ok = await onSave({ agency_name: name, creator_url: link });
        setSaving(false);
        if (ok) onClose();
      }}
    >
      <label>
        <span>Made by</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Person or studio" autoFocus />
      </label>
      <label>
        <span>Their link</span>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Profile or portfolio" inputMode="url" />
      </label>
      <div className="section-head-actions">
        <button className="primary" disabled={saving} aria-busy={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// The note at the top of Details when the AI hasn't finished with this
// image, or couldn't: what's happening, why, and what you can do. In place,
// not a pop-up -- it's about the panel you're looking at, and it should
// still be there when you look back.
function AiStatus({ project, working, failure, onRetry }) {
  if (working) {
    return (
      <div className="ai-status ai-status-working" role="status">
        <span className="ai-status-dot" />
        <span>{working}</span>
      </div>
    );
  }
  if (failure) {
    return (
      <div className="ai-status ai-status-failed" role="alert">
        <p>
          <strong>{failure}</strong> Nothing was changed.
        </p>
        <button type="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }
  if (project?.ai_state === "queued" || project?.ai_state === "pending") {
    return (
      <div className="ai-status ai-status-queued" role="status">
        <p>
          <strong>Description and tags are on their way.</strong>{" "}
          {project.error ? `${project.error} ` : "The AI didn't answer when this was saved. "}
          It&rsquo;s trying again on its own and usually fills in within the hour.
        </p>
        <button type="button" onClick={onRetry}>
          Try now
        </button>
      </div>
    );
  }
  if (project?.ai_state === "failed") {
    return (
      <div className="ai-status ai-status-failed" role="alert">
        <p>
          <strong>The AI couldn&rsquo;t describe this project.</strong> {project.error || ""} It has stopped trying
          on its own.
        </p>
        <button type="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }
  return null;
}

export default function Lightbox({ items, sequence, startId, onClose, onChange, onDeleted, onUpdated }) {
  const [id, setId] = useState(startId);
  const [detail, setDetail] = useState(null);
  const [allTags, setAllTags] = useState([]);
  const [groups, setGroups] = useState(BUILT_IN_GROUPS);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const swipe = useRef(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [summaryDraft, setSummaryDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [editingSummary, setEditingSummary] = useState(false);
  const [editingCredit, setEditingCredit] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  // What the AI is doing right now (a sentence), and why the last request
  // failed (a sentence) -- both shown in the AiStatus note.
  const [aiWorking, setAiWorking] = useState(null);
  const [aiFailure, setAiFailure] = useState(null);
  const [failedField, setFailedField] = useState(null);
  const [order, setOrder] = useState(sequence);
  const demo = useIsDemo();
  // The panel outlives detailsOpen by one transition: mounted while it slides
  // out, unmounted once it has. `panelShown` is what the CSS animates on,
  // set a frame after mounting so the opening has a "from" to start at.
  const [panelMounted, setPanelMounted] = useState(false);
  const [panelShown, setPanelShown] = useState(false);
  const exitTimer = useRef(null);

  const byId = useMemo(() => new Map(items.map((v) => [v.id, v])), [items]);

  // Jumping to a sibling or a similar visual that the board wasn't showing
  // adds it to the walk, so the counter and arrows keep working from there.
  const jump = useCallback((target) => {
    setOrder((prev) => (prev.includes(target) ? prev : [...prev, target]));
    setId(target);
  }, []);

  // The thumbnails are links, not buttons: each goes to another image, so
  // Cmd-click opening it in a new tab is right -- and a <button> inside a
  // .detail-section is caught by refined.css's capsule-button rule, which
  // rounded every square thumbnail into a pill.
  function thumbClick(e, target) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    jump(target);
  }

  // Full screen is the screen's, not a bigger image in a new tab: the
  // lightbox fills the display, the arrows and keys still step, and Esc or
  // the same button hands the screen back. The browser owns the state, so
  // it's read from fullscreenchange rather than tracked here.
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
      // Closing the lightbox gives the screen back too.
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  function toggleFullscreen() {
    const root = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    } else {
      const request = root.requestFullscreen || root.webkitRequestFullscreen;
      request?.call(root)?.catch?.(() => {});
    }
  }
  const index = order.indexOf(id);
  const prevId = index > 0 ? order[index - 1] : null;
  const nextId = index >= 0 && index < order.length - 1 ? order[index + 1] : null;

  // What can be shown at once comes from the board's copy; the full record
  // (siblings, project, fresh tags) replaces it when it lands.
  const visual = detail?.visual?.id === id ? detail.visual : byId.get(id);
  const project = detail?.visual?.id === id ? detail.project : null;
  // In the demo, a project's images that weren't picked aren't in the library
  // as far as a visitor can see, so they aren't siblings either.
  const allSiblings = detail?.visual?.id === id ? detail.siblings : [];
  const siblings = demo ? allSiblings.filter((s) => byId.has(s.id)) : allSiblings;

  const loadDetail = useCallback(async (target) => {
    const res = await fetch(`/api/visuals/${target}`);
    if (!res.ok) return null;
    const data = await res.json();
    setDetail(data);
    return data;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setEditingSummary(false);
    setEditingCredit(false);
    loadDetail(id).then((data) => {
      if (cancelled || !data) return;
      setTitleDraft(data.visual.title || "");
      setSummaryDraft(data.visual.summary || "");
      setNotesDraft(data.visual.notes || "");
    });
    const fromBoard = byId.get(id);
    if (fromBoard) setTitleDraft(fromBoard.title || "");
    onChange?.(id);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/tags");
      if (!res.ok) return;
      const data = await res.json();
      setAllTags(data.tags || []);
      setGroups(data.groups || BUILT_IN_GROUPS);
    })();
    try {
      setDetailsOpen(localStorage.getItem(DETAILS_KEY) === "open");
    } catch {
      // Closed by default.
    }
    // The page behind a lightbox shouldn't scroll under it.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    clearTimeout(exitTimer.current);
    if (detailsOpen) {
      setPanelMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setPanelShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setPanelShown(false);
    exitTimer.current = setTimeout(() => setPanelMounted(false), PANEL_EXIT_MS);
    return () => clearTimeout(exitTimer.current);
  }, [detailsOpen]);

  function toggleDetails() {
    setDetailsOpen((open) => {
      try {
        localStorage.setItem(DETAILS_KEY, open ? "closed" : "open");
      } catch {
        // Not remembered, still toggled.
      }
      return !open;
    });
  }

  // Arrow keys step -- except while typing, where they belong to the text.
  // Escape is ModalShell's.
  useEffect(() => {
    function onKey(e) {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) return;
      if (e.key === "ArrowLeft" && prevId) setId(prevId);
      else if (e.key === "ArrowRight" && nextId) setId(nextId);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prevId, nextId]);

  // The neighbours' full images, fetched ahead so stepping is instant.
  useEffect(() => {
    for (const neighbour of [prevId, nextId]) {
      const v = byId.get(neighbour);
      if (v?.image_url) new window.Image().src = v.image_url;
    }
  }, [prevId, nextId, byId]);

  const similar = useMemo(() => {
    if (!visual) return [];
    const pool = items
      .filter((v) => v.project_id !== visual.project_id)
      .map((v) => ({ kind: "visual", item: { ...v, name: v.title } }));
    return rankRelated({ kind: "visual", item: { ...visual, name: visual.title } }, pool, 6);
  }, [visual, items]);

  async function refresh() {
    const data = await loadDetail(id);
    if (data) onUpdated?.(data.visual);
  }

  async function saveFields(fields, label) {
    setBusy(label);
    setError(null);
    const res = await fetch(`/api/visuals/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    setBusy(null);
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error || "Save failed");
      return false;
    }
    await refresh();
    return true;
  }

  const saveField = (field, value) => saveFields({ [field]: value }, field);
  const saveCredit = (fields) => saveFields(fields, "credit");

  async function addTag(tagId) {
    if (!tagId) return;
    const res = await fetch(`/api/visuals/${id}/tags`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tagId }),
    });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || "Failed to add tag");
    await refresh();
  }

  async function removeTag(tagId) {
    const res = await fetch(`/api/visuals/${id}/tags/${tagId}`, { method: "DELETE" });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || "Failed to remove tag");
    await refresh();
  }

  async function createTag(facet, label) {
    const res = await fetch("/api/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ facet, label }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create tag");
      return;
    }
    setAllTags((prev) => [...prev, data.tag]);
    await addTag(data.tag.id);
  }

  // The whole project again, in one request; only fills what's empty.
  // `field` is "summary" or "tags" for one image's Regenerate -- each
  // section has its own, so a description you like survives re-picking the
  // tags -- or null for the whole project (the status note's Try now).
  async function regenerate(field) {
    setBusy(field ? `regenerate-${field}` : "regenerate");
    setAiFailure(null);
    setFailedField(field);
    // A clip the AI has only ever seen the cover of: one saved before clips
    // were looked through, or sorted with no browser open to do it.
    if (visual.video_url && !visual.video_frames?.length && !demo) {
      setAiWorking("Looking through the clip…");
      const { moments } = await grabClip(visual.video_url);
      if (moments.length) {
        const form = new FormData();
        moments.forEach((blob, i) => form.append("moment", blob, `${i}.jpg`));
        await fetch(`/api/visuals/${id}/frames`, { method: "POST", body: form }).catch(() => {});
      }
    }
    setAiWorking(
      field === "summary"
        ? "Writing a new description…"
        : field === "tags"
          ? "Picking new tags…"
          : "Writing descriptions and tags for this project…"
    );
    const res = await fetch(`/api/visuals/projects/${visual.project_id}/describe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(field ? { visualId: id, field } : {}),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    setAiWorking(null);
    // A one-image failure is shown here; a whole-project one is recorded on
    // the project, and the note reads that once the detail reloads.
    if ((!res.ok || !data.ok) && field) setAiFailure(data.error || "The AI couldn't describe this.");
    const detailData = await loadDetail(id);
    if (detailData) {
      setTitleDraft(detailData.visual.title || "");
      setSummaryDraft(detailData.visual.summary || "");
      onUpdated?.(detailData.visual);
    }
  }

  // While a project is waiting in the queue, look again every minute, so the
  // note gives way to the description without anyone refreshing.
  useEffect(() => {
    if (!detailsOpen || detail?.project?.ai_state !== "queued") return undefined;
    const timer = setInterval(() => loadDetail(id), 60000);
    return () => clearInterval(timer);
  }, [detailsOpen, detail?.project?.ai_state, id, loadDetail]);

  async function handleDelete() {
    if (!confirm("Delete this visual? The image is removed from your library and from storage.")) return;
    const res = await fetch(`/api/visuals/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    onDeleted?.(id);
    // On to the next one, the way deleting in a photo viewer works.
    const next = nextId || prevId;
    setOrder((prev) => prev.filter((v) => v !== id));
    if (next) setId(next);
    else onClose();
  }

  if (!visual) return null;

  const tagsByFacet = tagRows(groups, "visual", visual.tags, allTags);

  return (
    <ModalShell label={visual.title || "Visual"} className={`lightbox${panelShown ? " lightbox-with-details" : ""}`} onClose={onClose}>
      <div className="lightbox-view">
        <div className="lightbox-top">
          {/* Tooltips are data-tip rather than title: a native title waits a
              second and a half and can't be styled, and these icons need
              naming the first time you look at them. */}
          <div className="lightbox-top-actions">
            <button
              type="button"
              className="lightbox-icon"
              onClick={toggleDetails}
              aria-pressed={detailsOpen}
              aria-label={detailsOpen ? "Hide details" : "Details"}
              data-tip={detailsOpen ? "Hide details" : "Details"}
            >
              <Info size={17} />
            </button>
            <button
              type="button"
              className="lightbox-icon"
              onClick={toggleFullscreen}
              aria-label={fullscreen ? "Exit full screen" : "Full screen"}
              data-tip={fullscreen ? "Exit full screen" : "Full screen"}
            >
              {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            {/* No tooltip: an X says what it does. */}
            <button type="button" className="lightbox-icon" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* A click on the dark ground around the picture closes it, as in
            every lightbox; clicks on the picture and its caption don't. */}
        <div
          className="lightbox-stage"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          /* A sideways swipe is the phone's way between pictures. Only a
             clearly horizontal one, so scrolling a tall caption doesn't flip
             the picture. A video counts too -- most of what gets opened here
             is a clip, and ignoring the whole of one meant the swipe didn't
             work at all on them -- except a touch that starts on its control
             bar, where a sideways drag is scrubbing. */
          onTouchStart={(e) => {
            const t = e.touches[0];
            const video = e.target.closest?.("video");
            if (video && t.clientY > video.getBoundingClientRect().bottom - VIDEO_BAR_PX) {
              swipe.current = null;
              return;
            }
            swipe.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const start = swipe.current;
            swipe.current = null;
            if (!start) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            if (dx < 0 && nextId) setId(nextId);
            if (dx > 0 && prevId) setId(prevId);
          }}
        >
          <figure className="lightbox-figure">
            {/* A video plays as the case study played it: muted, looping,
                inline. It keeps the browser's controls here and nowhere
                else -- this is where you'd want to pause on a frame or
                scrub back, and they're the only way to start it for
                someone whose system asks for less motion. */}
            <VisualMedia
              key={visual.id}
              className="lightbox-image"
              visual={visual}
              src={visual.image_url}
              alt={visual.title || "Visual"}
              playInView={false}
              controls
            />
            <figcaption className="lightbox-caption">
              <span className="lightbox-caption-title">{visual.title || "Untitled"}</span>
              <Credit visual={visual} />
            </figcaption>
          </figure>

          {/* Both are always drawn and the missing one disabled: on a phone
              they sit side by side under the picture, and a lone arrow would
              move each time the other one came and went. Over the picture's
              edges a disabled one is hidden instead. */}
          <button
            type="button"
            className="lightbox-nav lightbox-prev"
            onClick={() => prevId && setId(prevId)}
            disabled={!prevId}
            aria-label="Previous visual"
            data-tip="Previous (←)"
          >
            <ChevronLeft size={24} />
          </button>
          <button
            type="button"
            className="lightbox-nav lightbox-next"
            onClick={() => nextId && setId(nextId)}
            disabled={!nextId}
            aria-label="Next visual"
            data-tip="Next (→)"
          >
            <ChevronRight size={24} />
          </button>
        </div>
      </div>

      {/* The holder's width eases open and shut, so the picture resizes with
          it instead of jumping; the panel inside slides in from the right
          and fades, on the same curve. */}
      {panelMounted && (
        <div className={`lightbox-panel-holder${panelShown ? " is-shown" : ""}`}>
        <aside className="lightbox-panel" aria-label="Details" inert={!panelShown}>
          {/* Its own row above the title, in a holding shape like the
              lightbox's buttons, rather than floating beside the heading. */}
          <div className="lightbox-panel-bar">
            <button type="button" className="lightbox-panel-close" onClick={toggleDetails} aria-label="Hide details">
              <X size={18} />
            </button>
          </div>

          {error && <p className="error">{error}</p>}

          <section className="lightbox-panel-section lightbox-panel-head">
            <input
              className="lightbox-title"
              value={titleDraft}
              placeholder="Untitled"
              aria-label="Title"
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => titleDraft !== (visual.title || "") && saveField("title", titleDraft)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
            {editingCredit ? (
              <CreditForm key={visual.id} visual={visual} onSave={saveCredit} onClose={() => setEditingCredit(false)} />
            ) : (
              <p className="lightbox-panel-credit">
                <Credit visual={visual} withOriginal />
                <button type="button" className="link-btn" onClick={() => setEditingCredit(true)}>
                  {visual.agency_name ? "Edit Credit" : "Add Credit"}
                </button>
              </p>
            )}
            {/* What you do with the picture rather than to its record: keep
                it, file it, carry it into an AI. Copy for AI lived on the
                dark bar over the image, where it was one more unlabelled
                circle; here it has its words, beside the two it belongs
                with, the way a site's header has them. Keyed on the visual
                because the heart holds its own state. */}
            <div className="detail-actions lightbox-panel-actions">
              <SaveActions
                key={visual.id}
                className="detail-save-actions"
                kind="visual"
                id={visual.id}
                name={visual.title || "Visual"}
                isFavorite={visual.is_favorite}
                onFavoriteChange={(next) => onUpdated?.({ ...visual, is_favorite: next })}
              />
              <CopyForAI url={`/api/export/visual/${visual.id}`} />
            </div>
          </section>

          <AiStatus
            project={project}
            working={aiWorking}
            failure={aiFailure}
            onRetry={() => regenerate(aiFailure ? failedField : null)}
          />

          <section className="lightbox-panel-section detail-section">
            <h2 className="ai-heading">
              <Sparkles size={15} />
              AI Summary
            </h2>
            {editingSummary ? (
              <>
                <textarea value={summaryDraft} onChange={(e) => setSummaryDraft(e.target.value)} rows={4} />
                <div className="section-head-actions">
                  <button
                    className="primary"
                    disabled={busy === "summary"}
                    aria-busy={busy === "summary"}
                    onClick={async () => {
                      await saveField("summary", summaryDraft);
                      setEditingSummary(false);
                    }}
                  >
                    {busy === "summary" ? "Saving…" : "Save"}
                  </button>
                  <button
                    onClick={() => {
                      setSummaryDraft(visual.summary || "");
                      setEditingSummary(false);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="summary-text">
                  {visual.summary || (
                    <span className="summary-empty">No description yet.</span>
                  )}
                </p>
                {/* The image's own sentence above, the project's paragraph
                    here -- once, not copied onto every image. */}
                {project?.summary && project.summary !== visual.summary && (
                  <div className="lightbox-about">
                    <span className="lightbox-about-label">About the project</span>
                    <p>{project.summary}</p>
                  </div>
                )}
                <div className="section-head-actions section-actions-below">
                  <button onClick={() => setEditingSummary(true)}>Edit</button>
                  <button className="link-btn" onClick={() => regenerate("summary")} disabled={Boolean(busy)}>
                    {busy === "regenerate-summary" ? "Regenerating…" : "Regenerate"}
                  </button>
                </div>
              </>
            )}
          </section>

          <section className="lightbox-panel-section detail-section">
            <h2>Tags</h2>
            {tagsByFacet.map(({ facet, label, assigned, available }) => (
              <div className="facet-row" key={facet}>
                <span className="facet-name">{label}</span>
                <TagCombobox
                  assigned={assigned}
                  available={available}
                  onAdd={(tagId) => addTag(tagId)}
                  onRemove={removeTag}
                  onCreate={(name) => createTag(facet, name)}
                />
              </div>
            ))}
            {/* Its own Regenerate, so re-picking tags never costs a
                description you liked. Under the last field and on the left,
                where the summary's sits: it was at the right of the heading,
                which put it a few pixels under the summary's own Regenerate
                and read as belonging to that section instead. */}
            <div className="section-head-actions section-actions-below">
              <button
                className="link-btn"
                onClick={() => regenerate("tags")}
                disabled={Boolean(busy)}
                data-tip="Replaces the tags the AI chose for this image"
              >
                {busy === "regenerate-tags" ? "Regenerating…" : "Regenerate"}
              </button>
            </div>
          </section>

          <section className="lightbox-panel-section detail-section">
            <h2>Notes</h2>
            <textarea value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} rows={3} />
            <button disabled={busy === "notes"} aria-busy={busy === "notes"} onClick={() => saveField("notes", notesDraft)}>
              {busy === "notes" ? "Saving…" : "Save Notes"}
            </button>
          </section>

          {siblings.length > 1 && (
            <section className="lightbox-panel-section detail-section">
              <h2>More from this project</h2>
              <div className="lightbox-thumbs">
                {siblings.map((s) => (
                  <a
                    key={s.id}
                    href={`/visuals/${s.id}`}
                    className={`lightbox-thumb${s.id === id ? " current" : ""}`}
                    onClick={(e) => thumbClick(e, s.id)}
                    data-tip={s.title || undefined}
                    aria-current={s.id === id ? "true" : undefined}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.thumb_url} alt={s.title || "Visual"} loading="lazy" />
                  </a>
                ))}
              </div>
            </section>
          )}

          {similar.length > 0 && (
            <section className="lightbox-panel-section detail-section">
              <h2>Similar</h2>
              <div className="lightbox-thumbs">
                {similar.map(({ item }) => (
                  <a
                    key={item.id}
                    href={`/visuals/${item.id}`}
                    className="lightbox-thumb"
                    onClick={(e) => thumbClick(e, item.id)}
                    data-tip={[item.title || "Untitled", item.agency_name || item.domain].filter(Boolean).join(" · ")}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.thumb_url} alt={item.title || "Visual"} loading="lazy" />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="lightbox-panel-section lightbox-panel-foot">
            <span className="meta-line">Saved {new Date(visual.saved_at).toLocaleDateString()}</span>
            <div className="lightbox-detail-actions">
              <button className="danger-btn" onClick={handleDelete}>
                Delete Visual
              </button>
            </div>
          </section>
        </aside>
        </div>
      )}
    </ModalShell>
  );
}
