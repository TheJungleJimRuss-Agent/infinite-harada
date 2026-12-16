import { useEffect, useRef, type ReactNode } from "react";

export function Dialog({ title, onClose, children, className = "", focusFields = true }: { title: string; onClose: () => void; children: ReactNode; className?: string; focusFields?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Parents pass a fresh onClose on every render (and the soft keyboard resizes the window, which re-renders
  // the canvas). Reading it through a ref keeps the effect below from re-running and stealing focus mid-typing.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    // Sheets pass focusFields={false} so touch keyboards do not open on their own.
    if (focusFields) ref.current?.querySelector<HTMLElement>("textarea, input, button")?.focus();
    else ref.current?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} className={`dialog ${className}`.trim()} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
