import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * A centered dialog over the page. Closes on Escape, the ✕ button or a click outside it.
 * Rendered into <body> so it sits above the sticky header and the install bar.
 */
const Modal = ({ title, onClose, children, className = "" }) => {
  const titleId = useId();
  const boxRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // once, when the dialog opens: focus it, close on Escape, and give focus back when it closes
  useEffect(() => {
    const before = document.activeElement;
    boxRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // the page behind doesn't scroll
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={boxRef}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
