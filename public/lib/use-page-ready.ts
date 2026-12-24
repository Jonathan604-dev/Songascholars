"use client";

import * as React from "react";

const neverChanges = () => () => {};

/**
 * False until the page's own code is running. Submitting a form before then
 * makes the browser reload the page and put the typed values in the address.
 */
export function usePageReady() {
  return React.useSyncExternalStore(
    neverChanges,
    () => true,
    () => false
  );
}
