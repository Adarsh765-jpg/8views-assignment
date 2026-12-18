// The three states every list page needs: loading, empty and error.

export function LoadingView({ label }: { label: string }) {
  return (
    <p role="status" className="py-8 text-center text-slate-500">
      {label}
    </p>
  );
}

export function EmptyView({ message }: { message: string }) {
  return <p className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-slate-500">{message}</p>;
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 rounded-md bg-red-700 px-3 py-1 text-sm text-white hover:bg-red-800">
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
    <p role="alert" className="mt-1 text-sm text-red-700">
      {message}
    </p>
  );
}
