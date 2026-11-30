"use client";
import { useLayoutEffect, useRef } from "react";
import { NAME_MAX } from "@/lib/textLimits";

// A record's editable name. A textarea rather than an input, because an input
// can't wrap: on a phone a 28px title like "Tabbed feature split layout" was
// cut off mid-word. It grows to its text and Enter finishes the edit rather
// than adding a line, so it still behaves like the one-line field it was.
// `placeholder` is what the record is called when it has no name of its own --
// a site's domain -- so a save whose page fetch failed, or whose name was
// cleared, still has a heading instead of an empty line.
export default function TitleField({ value, onChange, onCommit, label = "Name", placeholder }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    function fit() {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      className="name-input"
      rows={1}
      aria-label={label}
      placeholder={placeholder}
      maxLength={NAME_MAX}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={onCommit}
    />
  );
}
