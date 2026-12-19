// A styled "are you sure?" box, used instead of the browser's window.confirm.
// It is built on the browser's own <dialog> element: showModal() already keeps
// keyboard focus inside the box, dims the page behind it, and closes on Esc.

import { useEffect, useId, useRef } from "react";
import { primaryButtonClass, secondaryButtonClass } from "../ui";

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId(); // unique per dialog: every client row has its own

  // Keep the real <dialog> in step with the `open` prop.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onCancel} // Esc, or closed by the effect above (then onCancel just confirms "closed")
      aria-labelledby={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-line bg-white p-6 text-ink shadow-xl backdrop:bg-ink/30 open:motion-safe:animate-fade-in"
    >
      <h2 id={titleId} className="font-serif text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <p className="mt-2 text-sm text-ink-soft">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        {/* autoFocus on Cancel: pressing Enter by accident never archives anything. */}
        <button type="button" onClick={onCancel} autoFocus className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="button" onClick={onConfirm} className={primaryButtonClass}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
