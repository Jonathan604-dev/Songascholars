"use client";

import * as React from "react";
import { siteConfig } from "@/lib/config/site.config";
import { useDemoStore } from "@/lib/store/demo-store";
import type { Article, Event, Opportunity } from "@/types";
import { livePublicApi } from "./live-services";
import {
  normalizeArticle,
  normalizeEvent,
  normalizeOpportunity,
} from "./public-normalizers";

type Kind = "articles" | "events" | "opportunities";
type ItemOf<K extends Kind> = K extends "articles"
  ? Article
  : K extends "events"
    ? Event
    : Opportunity;

/**
 * Returns a public item by slug from the store. In live mode, if it is missing
 * (direct visit before the background sync finished) or incomplete (article list
 * entries have no body), it is fetched by slug and upserted into the store.
 * `loading` is true while that fetch is in flight, so pages can avoid flashing
 * "not found".
 */
export function usePublicItemBySlug<K extends Kind>(
  kind: K,
  slug: string | undefined
): { item: ItemOf<K> | undefined; loading: boolean } {
  const items = useDemoStore((s) => s.db[kind]) as ItemOf<K>[];
  const item = slug ? items.find((i) => i.slug === slug) : undefined;
  const needsFetch =
    !siteConfig.demoMode &&
    Boolean(slug) &&
    (!item || (kind === "articles" && !(item as Article).body));

  const [settledSlug, setSettledSlug] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!needsFetch || !slug) return;
    let cancelled = false;
    const request =
      kind === "articles"
        ? livePublicApi.getNewsBySlug(slug).then(normalizeArticle)
        : kind === "events"
          ? livePublicApi.getEventBySlug(slug).then(normalizeEvent)
          : livePublicApi.getOpportunityBySlug(slug).then(normalizeOpportunity);

    request
      .then((fetched) => {
        if (cancelled) return;
        setSettledSlug(slug);
        useDemoStore.getState().updateDb((prev) => {
          const list = prev[kind] as Array<{ id: string }>;
          const exists = list.some((i) => i.id === fetched.id);
          return {
            ...prev,
            [kind]: exists
              ? list.map((i) => (i.id === fetched.id ? fetched : i))
              : [fetched, ...list],
          };
        });
      })
      .catch(() => {
        if (!cancelled) setSettledSlug(slug);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, slug, needsFetch]);

  return { item, loading: needsFetch && settledSlug !== slug };
}
