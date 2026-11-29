"use client";
import { useLayoutEffect, useRef, useState } from "react";

// A summary held to a few lines, with More only when something is actually
// hidden. A resource has no page of its own to read the rest on, and the edit
// dialog was the one place the whole sentence could be seen.
export default function ClampedSummary({ text, className }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const watch = new ResizeObserver(check);
    watch.observe(el);
    return () => watch.disconnect();
  }, [text, open]);

  return (
    <span className="summary-block">
      <span ref={ref} className={`${className}${open ? " is-open" : ""}`}>
        {text}
      </span>
      {(cut || open) && (
        <button
          type="button"
          className="link-btn summary-more"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          {open ? "Less" : "More"}
        </button>
      )}
    </span>
  );
}
