import { useDemoStore } from "@/lib/store/demo-store";
import type { ListParams, Paginated } from "@/types";

export class SimulatedServiceError extends Error {
  constructor(
    message = "Simulated network or service error enabled in developer controls."
  ) {
    super(message);
    this.name = "SimulatedServiceError";
  }
}

export async function simulateLatency(): Promise<void> {
  const { simulateError, simulateSlowNetwork } = useDemoStore.getState();

  const urlHasError =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("simulateError") === "1";

  const minMs = simulateSlowNetwork ? 1200 : 300;
  const maxMs = simulateSlowNetwork ? 1800 : 600;
  const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;

  await new Promise((resolve) => setTimeout(resolve, delay));

  if (simulateError || urlHasError) {
    throw new SimulatedServiceError();
  }
}

export function paginateList<T>(
  items: T[],
  params: ListParams = {}
): Paginated<T> {
  const pageSize = Math.max(1, params.pageSize ?? 10);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, params.page ?? 1), totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}
