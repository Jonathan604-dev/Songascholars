"use client";

import * as React from "react";

/** The current time, updated every half minute, so a page left open stays right. */
export function useNow(everyMs = 30_000): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
