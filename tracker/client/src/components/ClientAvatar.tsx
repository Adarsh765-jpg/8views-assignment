// A small square with a client's initials, e.g. "Crumb & Co Bakery" -> "CC".
// The colour is picked from the client's id, so it stays the same everywhere.

const COLOURS = [
  "bg-accent-soft text-accent",
  "bg-emerald-50 text-emerald-700",
  "bg-amber-50 text-amber-700",
  "bg-sky-50 text-sky-700",
  "bg-rose-50 text-rose-700",
];

export function initials(name: string): string {
  // Only words that start with a letter or digit, so "Crumb & Co" gives "CC", not "C&".
  const words = name.trim().split(/\s+/).filter((word) => /^[\p{L}\p{N}]/u.test(word));
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function ClientAvatar({ id, name, size = "sm" }: { id: number; name: string; size?: "sm" | "lg" }) {
  const sizeClass = size === "lg" ? "h-11 w-11 rounded-xl text-base" : "h-8 w-8 rounded-lg text-xs";
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center font-semibold ${sizeClass} ${COLOURS[id % COLOURS.length]}`}
    >
      {initials(name)}
    </span>
  );
}
