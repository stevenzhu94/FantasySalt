import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

/** A dialog that is a bottom sheet on phones and a centered panel on wider screens. */
export function Sheet({
  label, title, onClose, children,
}: { label: string; title: ReactNode; onClose: () => void; children: ReactNode }) {
  // Callers pass inline arrows; keep the latest in a ref so the listener and
  // scroll lock are set up once per open, not on every parent render.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grabber" aria-hidden="true" />
        <div className="sheet-head">
          {title}
          <button className="icon-btn" onClick={onClose} aria-label="Close" autoFocus>
            <Icon name="close" />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
