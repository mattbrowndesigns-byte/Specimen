"use client";
import { useState } from "react";
import { X } from "lucide-react";
import ModalShell from "./ModalShell";

// `groups` is the sections, in order: what the caller's kind of save is tagged
// with, from groupsFor.
//
// Edits a draft copy so closing without applying leaves the grid untouched.
//
// `choices` are the controls a phone has no room for beside the search -- sort,
// view, tile size -- as { key, label, value, options: [{ id, label }] }. They
// render only at phone width (`.filter-choices`), where the strips and
// switches above the grid are hidden, and come back as the second argument
// to onApply, applied with the tags so the one button means one thing.
export default function FilterModal({ allTags, selectedTagIds, onApply, onClose, groups, choices = [] }) {
  const [draft, setDraft] = useState(new Set(selectedTagIds));
  const [picked, setPicked] = useState(() => Object.fromEntries(choices.map((c) => [c.key, c.value])));

  function toggle(id) {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <ModalShell label="Filters" onClose={onClose}>
      <div className="modal-head">
        <h2>Filters</h2>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>

      <div className="modal-body">
        {choices.length > 0 && (
          <div className="filter-choices">
            {choices.map((choice) => (
              <section key={choice.key}>
                <h3>{choice.label}</h3>
                <div className="modal-options">
                  {choice.options.map((option) => (
                    <label key={option.id}>
                      <input
                        type="radio"
                        name={`filter-${choice.key}`}
                        checked={picked[choice.key] === option.id}
                        onChange={() => setPicked((prev) => ({ ...prev, [choice.key]: option.id }))}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
        {!allTags.some((t) => t.usage_count > 0) && (
          <p className="empty-small">Nothing to filter by yet. Tags appear here as you save things.</p>
        )}
        {groups.map((group) => {
          // A word nothing is filed under can only filter the grid down to
          // nothing, so it isn't offered. It stays in the vocabulary -- the AI
          // still picks from it -- it just has no business in a filter yet.
          // One that is already applied stays, or there'd be no way to lift it.
          const tags = allTags.filter(
            (t) => t.facet === group.key && ((t.usage_count || 0) > 0 || selectedTagIds.has(t.id))
          );
          if (!tags.length) return null;
          return (
            <section key={group.key}>
              <h3>{group.label}</h3>
              <div className="modal-options">
                {tags.map((tag) => (
                  <label key={tag.id}>
                    <input type="checkbox" checked={draft.has(tag.id)} onChange={() => toggle(tag.id)} />
                    <span>{tag.label}</span>
                    <span className="modal-count">{tag.usage_count || 0}</span>
                  </label>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className="modal-foot">
        <button onClick={() => setDraft(new Set())}>Clear</button>
        <button className="modal-apply" onClick={() => onApply(draft, picked)}>
          Apply filters{draft.size > 0 ? ` (${draft.size})` : ""}
        </button>
      </div>
    </ModalShell>
  );
}
