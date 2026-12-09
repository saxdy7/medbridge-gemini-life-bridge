/** Shared Tailwind class strings, so buttons look and behave the same everywhere. */

const PILL = "inline-flex items-center gap-1.5 rounded-full text-xs font-semibold active:scale-95";

/** Dark filled pill (primary action). */
export const PRIMARY_PILL = `${PILL} min-h-[34px] bg-neutral-900 px-3.5 py-1 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950`;

/** Outlined pill (secondary action). */
export const SECONDARY_PILL = `${PILL} min-h-[34px] border border-black/15 bg-white/80 px-3.5 py-1 hover:bg-black/5 dark:border-white/15 dark:bg-white/10`;

/** Red filled pill (destructive action). */
export const DANGER_PILL = `${PILL} min-h-[36px] bg-red-700 px-4 py-1.5 text-white transition-transform hover:bg-red-800`;

/** Card section heading. */
export const CARD_TITLE = "font-heading text-base font-bold";

/** Small uppercase field label. */
export const FIELD_LABEL = "text-[10px] font-bold uppercase tracking-wider text-neutral-500";
