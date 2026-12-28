/**
 * Runs `work` right after the current render, and returns a function that cancels it.
 * For effects that load data or reset a form: `useEffect(() => runSoon(() => void load()), [load])`.
 * The page is drawn once first, and an effect that is replaced at once never does its work twice.
 */
export function runSoon(work: () => void): () => void {
  const timer = setTimeout(work, 0);
  return () => clearTimeout(timer);
}
