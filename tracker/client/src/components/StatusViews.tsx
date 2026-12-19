// The three states every list page needs: loading, empty and error.

export function LoadingView({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center justify-center gap-3 py-12 text-sm text-ink-muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
      {label}
    </p>
  );
}

/**
 * Grey placeholder shapes in the layout of the content that is loading, so the
 * page does not jump when the data arrives. Screen readers hear `label` instead.
 */
export function SkeletonView({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        {children}
      </div>
    </div>
  );
}

/** One grey bar of a skeleton. Size it with Tailwind classes, e.g. "h-4 w-40". */
export function Bone({ className }: { className: string }) {
  return <div className={`rounded-md bg-line ${className}`} />;
}

export function EmptyView({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-dashed border-line-strong bg-white/60 px-6 py-10 text-center text-sm text-ink-muted">
      {message}
    </p>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-medium">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800"
        >
          Try again
        </button>
      )}
    </div>
  );
}

/** A small error line shown next to a form or a row. */
export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-red-700">
      {message}
    </p>
  );
}
