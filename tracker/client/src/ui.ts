// Shared Tailwind class lists, so every page's inputs, buttons and cards look the same.

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export const inputClass =
  "rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink shadow-xs placeholder:text-ink-muted " +
  "focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:bg-sidebar disabled:text-ink-muted";

export const primaryButtonClass =
  `rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-black active:scale-[0.97] disabled:opacity-50 ${focusRing}`;

export const secondaryButtonClass =
  "rounded-lg border border-line-strong bg-white px-3 py-1.5 text-sm font-medium text-ink-soft shadow-xs " +
  `transition hover:bg-sidebar hover:text-ink active:scale-[0.97] disabled:opacity-50 ${focusRing}`;

export const cardClass = "rounded-xl border border-line bg-white shadow-xs";

// Every page's outer <main>: a short fade-in when the page appears.
export const pageClass = "motion-safe:animate-fade-in";

/** For the nth item of a list that fades in one after another (see .stagger-in in index.css). */
export function staggerStyle(index: number): React.CSSProperties {
  return { "--i": index } as React.CSSProperties;
}

export const pageTitleClass = "font-serif text-3xl font-semibold tracking-tight text-ink";

export const linkClass = "font-medium text-ink hover:text-accent hover:underline underline-offset-4";
