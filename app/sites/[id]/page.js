"use client";
import { useEffect, useRef, useState, use as usePromise } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import TagCombobox from "../../_ui/TagCombobox";
import UtilityBar from "../../_ui/UtilityBar";
import RelatedSection from "../../_ui/RelatedSection";
import SaveActions from "../../_ui/SaveActions";
import Favicon from "../../_ui/Favicon";
import TitleField from "../../_ui/TitleField";
import DiscoveredPages from "../../_ui/DiscoveredPages";
import SiteStyle from "../../_ui/SiteStyle";
import FeatureRotator from "../../_ui/FeatureRotator";
import SiteFooter from "../../_ui/SiteFooter";
import InspectorPanes, { Pane } from "../../_ui/InspectorPanes";
import useVariant from "../../_ui/useVariant";
import { archiveUrl, captureTimeline, formatCaptureDate } from "@/lib/captures";
import { explainCaptureFailure } from "@/lib/captureFailure";
import CopyForAI from "../../_ui/CopyForAI";
import { BUILT_IN_GROUPS, tagRows } from "@/lib/tagGroups";

// Observed Actions round trip is roughly 60-75s: install deps, run Playwright
// across both viewports, upload, call back. Used only to pace the progress
// estimate -- completion is detected from new capture rows, not this clock.
const CAPTURE_ESTIMATE_SECONDS = 75;

export default function SiteDetailPage({ params }) {
  const { id } = usePromise(params);

  const [site, setSite] = useState(null);
  const [allTags, setAllTags] = useState([]);
  const [groups, setGroups] = useState(BUILT_IN_GROUPS);
  const [components, setComponents] = useState([]);
  const [viewport, setViewport] = useState("desktop");
  const [summaryDraft, setSummaryDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [savingField, setSavingField] = useState(null);
  const [recapturing, setRecapturing] = useState(false);
  const [error, setError] = useState(null);
  const [promoting, setPromoting] = useState(null);
  const [rediscovering, setRediscovering] = useState(false);
  const [promoted, setPromoted] = useState({});
  const [selectedRun, setSelectedRun] = useState(null);
  const [deletingCapture, setDeletingCapture] = useState(false);
  const [captureElapsed, setCaptureElapsed] = useState(0);
  const [captureDone, setCaptureDone] = useState(false);
  const [editingSummary, setEditingSummary] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [wayback, setWayback] = useState({ state: "idle" });
  const [expandedCapture, setExpandedCapture] = useState(false);
  const timelineRef = useRef(null);
  const captureBaseline = useRef(0);
  const variant = useVariant();

  async function load() {
    const res = await fetch(`/api/sites/${id}`);
    if (res.ok) {
      const data = await res.json();
      setSite(data.site);
      setSummaryDraft(data.site.summary || "");
      setNotesDraft(data.site.notes || "");
      setNameDraft(data.site.name || "");
    }
  }

  async function loadTags() {
    const res = await fetch("/api/tags");
    if (res.ok) {
      const data = await res.json();
      setAllTags(data.tags || []);
      setGroups(data.groups || BUILT_IN_GROUPS);
    }
  }

  async function loadComponents() {
    const res = await fetch(`/api/components?siteId=${id}`);
    if (res.ok) {
      const data = await res.json();
      setComponents(data.components || []);
    }
  }

  useEffect(() => {
    load();
    loadTags();
    loadComponents();
  }, [id]);

  useEffect(() => {
    if (!recapturing) return;
    const poll = setInterval(load, 4000);
    const tick = setInterval(() => setCaptureElapsed((s) => s + 1), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [recapturing]);

  // A capture run finishing is what ends the progress state -- new capture rows
  // land only once the Actions job has uploaded and called back.
  useEffect(() => {
    if (!recapturing || !site) return;
    if ((site.capture || []).length > captureBaseline.current) {
      setRecapturing(false);
      setCaptureDone(true);
      setSelectedRun(null);
    }
  }, [site, recapturing]);

  // Resolve the real archived snapshot for whichever capture is on screen.
  useEffect(() => {
    if (!site) return;
    const runs = captureTimeline(site.capture);
    const run = runs.find((r) => r.capturedAt === selectedRun) || runs[0];
    if (!run) return;

    let cancelled = false;
    setWayback({ state: "loading" });

    const stamp = new Date(run.capturedAt);
    const timestamp = `${stamp.getFullYear()}${String(stamp.getMonth() + 1).padStart(2, "0")}${String(
      stamp.getDate()
    ).padStart(2, "0")}`;

    fetch(`/api/wayback?url=${encodeURIComponent(site.url)}&timestamp=${timestamp}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setWayback(data.available ? { state: "found", url: data.url } : { state: "none" });
      })
      .catch(() => !cancelled && setWayback({ state: "none" }));

    return () => {
      cancelled = true;
    };
  }, [site, selectedRun]);

  // The strip runs oldest-to-newest, so start it scrolled to the newest end.
  useEffect(() => {
    const strip = timelineRef.current;
    if (strip) strip.scrollLeft = strip.scrollWidth;
  }, [site?.capture?.length]);

  async function saveField(field, value) {
    setSavingField(field);
    setError(null);
    const res = await fetch(`/api/sites/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    });
    setSavingField(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Save failed");
      return;
    }
    await load();
  }

  async function addTag(facet, tagId) {
    if (!tagId) return;
    setError(null);
    const res = await fetch(`/api/sites/${id}/tags`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tagId }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to add tag");
      return;
    }
    await load();
  }

  async function removeTag(tagId) {
    setError(null);
    const res = await fetch(`/api/sites/${id}/tags/${tagId}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to remove tag");
      return;
    }
    await load();
  }

  async function createTag(facet, label) {
    setError(null);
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
    await addTag(facet, data.tag.id);
    await loadTags();
  }

  async function markReviewed() {
    await saveField("needs_review", false);
  }

  async function deleteCaptureRun(run) {
    const when = formatCaptureDate(run.capturedAt);
    if (!confirm(`Delete the capture from ${when}? The screenshots from that day are removed for good.`)) return;

    setDeletingCapture(true);
    setError(null);
    const res = await fetch(`/api/sites/${id}/captures?ids=${run.ids.join(",")}`, { method: "DELETE" });
    setDeletingCapture(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to delete that capture");
      return;
    }
    setSelectedRun(null);
    await load();
  }

  async function handleDelete() {
    if (!confirm(`Delete "${site.name || site.domain}" and all of its captures? This can't be undone.`)) return;
    const res = await fetch(`/api/sites/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to delete");
      return;
    }
    window.location.href = "/";
  }

  async function promotePage(page) {
    setPromoting(page.id);
    setError(null);
    try {
      const res = await fetch("/api/sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: page.url }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to promote page");
        return;
      }
      setPromoted((prev) => ({ ...prev, [page.id]: data.site.id }));
    } finally {
      setPromoting(null);
    }
  }

  async function recapture() {
    setError(null);
    setCaptureDone(false);
    setCaptureElapsed(0);
    captureBaseline.current = (site?.capture || []).length;
    setRecapturing(true);

    const res = await fetch(`/api/sites/${id}/recapture`, { method: "POST" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to start re-capture");
      setRecapturing(false);
    }
  }

  async function regenerateSummary() {
    setRegenerating(true);
    setError(null);
    const res = await fetch(`/api/sites/${id}/enrich`, { method: "POST" });
    setRegenerating(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Couldn't regenerate the summary");
      return;
    }
    setEditingSummary(false);
    await load();
  }

  if (!site) {
    return (
      <>
        <UtilityBar onError={setError} />
        <main className="page detail-page">
          <p>Loading…</p>
        </main>
      </>
    );
  }

  // Link extraction has improved since some of these sites were saved, and the
  // page rows were written once, at save. This re-reads the homepage.
  async function rediscoverPages() {
    setRediscovering(true);
    setError(null);
    try {
      const res = await fetch(`/api/sites/${id}/rediscover`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Couldn't refresh those pages");
        return;
      }
      if (data.enrichmentError) {
        setError("Pages refreshed, but the AI pass didn't finish, so they're all showing for now.");
      }
      await load();
    } catch {
      setError("Couldn't reach the server");
    } finally {
      setRediscovering(false);
    }
  }

  const timeline = captureTimeline(site.capture);
  const activeRun = timeline.find((r) => r.capturedAt === selectedRun) || timeline[0];
  const capture = activeRun?.byViewport[viewport] || null;
  const hasMobile = Boolean(activeRun?.byViewport.mobile);
  const tagsByFacet = tagRows(groups, "site", site.tags, allTags);

  return (
    <>
      <UtilityBar onError={setError} />

      <main className="page detail-page">
        {error && <p className="error">{error}</p>}

        <div className="detail-header">
          <Favicon
            url={site.url}
            faviconUrl={site.favicon_url}
            fills={site.favicon_fills !== false}
            alt={site.name}
          />
          <TitleField
            placeholder={site.domain}
            value={nameDraft}
            onChange={setNameDraft}
            onCommit={() => nameDraft !== site.name && saveField("name", nameDraft)}
          />
          <div className="detail-actions">
            <SaveActions className="detail-save-actions" kind="site" id={site.id} name={site.name || site.domain} isFavorite={site.is_favorite} />
            {site.needs_review && <button onClick={markReviewed}>Mark Reviewed</button>}
            <button onClick={recapture} disabled={recapturing} aria-busy={recapturing}>
              {recapturing ? "Re-capturing…" : "Re-capture"}
            </button>
            <CopyForAI url={`/api/export/site/${site.id}`} />
            {/* Last, and the only filled control here: going to the real site is
                what you came for, everything left of it acts on the record. */}
            <a className="visit-btn" href={site.url} target="_blank" rel="noopener noreferrer">
              Visit site
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>

        <p className="meta-line">Saved {formatCaptureDate(site.saved_at)}</p>

        {/* Not an error, and not something to act on -- the queue drains
            itself. It's here so a site with no tags reads as "not yet" rather
            than as something that quietly went wrong. */}
        {site.enrichment_state === "queued" && (
          <p className="queued-note">
            Tags and summary are queued. The AI hit its rate limit while this was saving. They&rsquo;ll
            fill in within the hour without you doing anything.
          </p>
        )}
        {site.enrichment_state === "failed" && (
          <p className="queued-note queued-note-failed">
            The AI pass didn&rsquo;t finish for this one. Re-read Pages will try again.
          </p>
        )}

        {/* The one place with room for the whole sentence, and the one place
            with the button that acts on it. A card can only say that a capture
            failed; this says why, and Re-capture is directly above it. */}
        {site.capture_error && !recapturing && (
          <p className="queued-note queued-note-failed">
            {explainCaptureFailure(site.capture_error)} Re-capture will try again.
          </p>
        )}

        {recapturing && (
          <div className="capture-status">
            <div className="capture-status-bar">
              <div
                className="capture-status-fill"
                style={{ width: `${Math.min(95, (captureElapsed / CAPTURE_ESTIMATE_SECONDS) * 100)}%` }}
              />
            </div>
            <div className="capture-status-row">
              <p>
                Capturing this site:{" "}
                {captureElapsed < CAPTURE_ESTIMATE_SECONDS
                  ? `about ${CAPTURE_ESTIMATE_SECONDS - captureElapsed}s remaining`
                  : "finishing up, any moment now"}
                . Safe to leave this page.
              </p>
              <span className="capture-status-aside">
                <FeatureRotator className="capture-status-rotator" />
                <a className="feature-rotator-more" href="/features">
                  All features
                </a>
              </span>
            </div>
          </div>
        )}

        {captureDone && (
          <div className="capture-status capture-status-done">
            <p>
              ✓ New capture complete. Added to the timeline below.
              <button onClick={() => setCaptureDone(false)}>Dismiss</button>
            </p>
          </div>
        )}

        {/* Capture on the left, everything you'd edit about the record on the
            right, so the tags and summary are readable without scrolling past a
            full-page screenshot. Collapses to one column on a narrow window. */}
        <div className="detail-columns">
          <div className="detail-main">
            <div className="capture-panel">
              {timeline.length > 1 && (
                <div className="capture-timeline" ref={timelineRef}>
                  {timeline
                    .slice()
                    .reverse()
                    .map((run, i, arr) => {
                      const isLatest = i === arr.length - 1;
                      return (
                        <button
                          key={run.capturedAt}
                          className={run.capturedAt === activeRun?.capturedAt ? "active" : ""}
                          onClick={() => setSelectedRun(run.capturedAt)}
                          data-tip={new Date(run.capturedAt).toLocaleString()}
                        >
                          {formatCaptureDate(run.capturedAt)}
                          {isLatest && <span className="timeline-latest">Latest</span>}
                        </button>
                      );
                    })}
                </div>
              )}

              {activeRun && (
                <p className="capture-meta">
                  {/* The date only when it says something the title's "Saved"
                      line doesn't: a capture taken the day the site was saved
                      repeated the same date twice, a few lines apart. A
                      re-capture, or an older one picked in the timeline, is a
                      different day and keeps its date. */}
                  {formatCaptureDate(activeRun.capturedAt) !== formatCaptureDate(site.saved_at) && (
                    <>Captured {formatCaptureDate(activeRun.capturedAt)} · </>
                  )}
                  {wayback.state === "found" ? (
                    <a href={wayback.url} target="_blank" rel="noopener noreferrer">
                      View on the Wayback Machine
                    </a>
                  ) : wayback.state === "loading" ? (
                    <span>Checking the Wayback Machine…</span>
                  ) : (
                    <span data-tip="archive.org has no snapshot near this date">No Wayback snapshot</span>
                  )}{" "}
                  ·{" "}
                  <button
                    className="danger-btn capture-delete"
                    onClick={() => deleteCaptureRun(activeRun)}
                    disabled={deletingCapture}
                    aria-busy={deletingCapture}
                  >
                    {deletingCapture ? "Deleting…" : "Delete This Capture"}
                  </button>
                </p>
              )}

              {hasMobile && (
                <div className="view-switch viewport-toggle">
                  <button className={viewport === "desktop" ? "active" : ""} onClick={() => setViewport("desktop")}>
                    Desktop
                  </button>
                  <button className={viewport === "mobile" ? "active" : ""} onClick={() => setViewport("mobile")}>
                    Mobile
                  </button>
                </div>
              )}

              <div
                className={`detail-capture${expandedCapture ? "" : " detail-capture-collapsed"}${
                  viewport === "mobile" ? " detail-capture-mobile" : ""
                }`}
              >
                {capture?.full_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={capture.full_url} alt={site.name} />
                ) : (
                  <div className="placeholder">{recapturing ? "Capturing…" : "No capture yet"}</div>
                )}
                {!expandedCapture && capture?.full_url && <div className="capture-fade" />}
              </div>

              {capture?.full_url && (
                <button className="capture-expand" onClick={() => setExpandedCapture((v) => !v)}>
                  {expandedCapture ? "Collapse Screenshot" : "Expand Full Screenshot"}
                </button>
              )}
            </div>
          </div>

          {/* Each block names the pane the Elevated inspector files it under.
              Everywhere else Pane and InspectorPanes render nothing of their
              own, so this is the same panel in the same order it always was. */}
          <aside className="detail-side">
            <InspectorPanes enabled={variant === "elevated"}>
            <Pane id="overview">
            <section className="detail-section">
              {/* The sparkle marks the copy below as the model's rather than
                  yours -- the same mark the review queue uses for AI tags. */}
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
                      disabled={savingField === "summary"}
                      aria-busy={savingField === "summary"}
                      onClick={async () => {
                        await saveField("summary", summaryDraft);
                        setEditingSummary(false);
                      }}
                    >
                      {savingField === "summary" ? "Saving…" : "Save"}
                    </button>
                    <button
                      onClick={() => {
                        setSummaryDraft(site.summary || "");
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
                    {site.summary || <span className="summary-empty">No summary yet.</span>}
                  </p>
                  {/* Under the summary, not beside the heading: both act on the
                      text, and you decide to rewrite it after reading it.
                      Edit is the bordered one and Regenerate steps back --
                      correcting a sentence is the ordinary move, throwing the
                      whole thing away and paying for a new one is not. */}
                  <div className="section-head-actions section-actions-below">
                    <button onClick={() => setEditingSummary(true)}>Edit</button>
                    <button className="link-btn" onClick={regenerateSummary} disabled={regenerating} aria-busy={regenerating}>
                      {regenerating ? "Regenerating…" : "Regenerate"}
                    </button>
                    {site.enriched_at && !regenerating && (
                      <span className="style-read-at">Written {formatCaptureDate(site.enriched_at)}</span>
                    )}
                  </div>
                </>
              )}
            </section>

            <section className="detail-section">
              <h2>Tags</h2>
              {tagsByFacet.map(({ facet, label, assigned, available }) => (
                <div className="facet-row" key={facet}>
                  <span className="facet-name">{label}</span>
                  <TagCombobox
                    assigned={assigned}
                    available={available}
                    onAdd={(tagId) => addTag(facet, tagId)}
                    onRemove={removeTag}
                    onCreate={(name) => createTag(facet, name)}
                  />
                </div>
              ))}
            </section>
            </Pane>

            <Pane id="style">
            <SiteStyle site={site} onRefresh={load} />
            </Pane>

            <Pane id="overview">
            <section className="detail-section">
              <h2>Notes</h2>
              <textarea value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} rows={4} />
              <button disabled={savingField === "notes"} aria-busy={savingField === "notes"} onClick={() => saveField("notes", notesDraft)}>
                {savingField === "notes" ? "Saving…" : "Save Notes"}
              </button>
            </section>
            </Pane>

            <Pane id="pages">
            <DiscoveredPages
              pages={site.pages || []}
              siteUrl={site.url}
              promoted={promoted}
              promoting={promoting}
              onPromote={promotePage}
              onRefresh={rediscoverPages}
              refreshing={rediscovering}
              readAt={site.pages_read_at}
            />
            </Pane>

            <Pane id="overview">
            {/* Bottom of the panel, on its own: deleting the record isn't a
                sibling of Re-capture, and putting it last means you scroll past
                everything you'd lose before you reach it. */}
            {/* The two controls that act on the record rather than on its
                contents. Hiding is reversible and sits above the one that
                isn't. */}
            <div className="detail-danger">
              <button
                className="hide-btn"
                onClick={() => saveField("is_hidden", !site.is_hidden)}
                disabled={savingField === "is_hidden"}
              >
                {site.is_hidden ? "Show On Dashboard" : "Hide From Dashboard"}
              </button>
              <button className="danger-btn" onClick={handleDelete}>
                Delete Site
              </button>
            </div>
            </Pane>
            </InspectorPanes>
          </aside>
        </div>


        {components.length > 0 && (
          <section className="detail-section page-band">
            <h2>Components From This Site</h2>
            <div className="grid">
              {components.map((c) => (
                <a className="card component-card" key={c.id} href={`/components/${c.id}`}>
                  <div className="thumb">
                    {c.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.image_url} alt={c.name || "Component"} />
                    ) : (
                      <div className="placeholder">Processing…</div>
                    )}
                  </div>
                  <div className="card-footer">
                    <span className="name">{c.name || "Untitled component"}</span>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}
        <RelatedSection kind="site" item={site} />
      </main>
      <SiteFooter />
    </>
  );
}
