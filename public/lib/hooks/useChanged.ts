import * as React from "react";

/**
 * True in the one render where `value` is different from the render before (never in the first).
 * Lets state follow a value without an effect: `if (useChanged(id)) setOpen(false);`
 */
export function useChanged(value: string | null | undefined): boolean {
  const [before, setBefore] = React.useState(value);
  if (before === value) return false;
  setBefore(value);
  return true;
}
