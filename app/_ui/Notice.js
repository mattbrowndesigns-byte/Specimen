"use client";
import { CircleAlert, X } from "lucide-react";

// Something worth knowing that isn't an error: the soft amber shape with its
// icon held in the top-left corner. `onClose` adds an X in the opposite
// corner. Margins belong to the caller.
export default function Notice({ children, onClose, className = "" }) {
  return (
    <div className={`notice${onClose ? " notice-closable" : ""} ${className}`.trim()} role="status">
      <span className="notice-icon" aria-hidden="true">
        <CircleAlert size={16} />
      </span>
      <span className="notice-text">{children}</span>
      {onClose && (
        <button type="button" className="icon-btn notice-close" onClick={onClose} aria-label="Dismiss">
          <X size={16} />
        </button>
      )}
    </div>
  );
}
