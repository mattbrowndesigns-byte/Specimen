"use client";
import { useLayoutEffect, useRef } from "react";

// A record's editable name. A textarea rather than an input, because an input
// can't wrap: on a phone a 28px title like "Tabbed feature split layout" was
// cut off mid-word. It grows to its text and Enter finishes the edit rather
// than adding a line, so it still behaves like the one-line field it was.
export default function TitleField({ value, onChange, onCommit, label = "Name" }) {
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
