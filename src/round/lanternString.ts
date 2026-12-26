export const LANTERNS = 10;

/** Ten lanterns to a string, one per card cleared. The last string holds whatever is left. */
export function strings(done: number, total: number) {
  const filled = done >= total ? Math.ceil(total / LANTERNS) : Math.floor(done / LANTERNS);
  return {
    /** Full strings so far. Each one has floated off into the sky. */
    filled,
    /** Lit lanterns on the string that's hanging now. */
    lit: Math.max(0, done - filled * LANTERNS),
    size: sizeOf(filled, total),
  };
}

export const sizeOf = (string: number, total: number) => Math.min(LANTERNS, Math.max(0, total - string * LANTERNS));
