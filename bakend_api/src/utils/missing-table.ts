import { ConflictError } from "./errors.js";

/** Lets a feature stay switched off, instead of failing, until its SQL file is applied. */
export async function orIfNotInstalled<T, F>(work: Promise<T>, fallback: F): Promise<T | F> {
  try {
    return await work;
  } catch (err) {
    if ((err as { code?: string }).code === "42P01") return fallback;
    throw err;
  }
}

/** For actions that cannot work without the tables: explains that instead of a server error. */
export async function installed<T>(work: Promise<T>): Promise<T> {
  const result = await orIfNotInstalled(
    work.then((value) => ({ value })),
    null
  );
  if (!result) throw new ConflictError("This feature is not switched on yet.");
  return result.value;
}
