import { describe, expect, it } from "vitest";
import {
  extractItems,
  mergePublicPrograms,
  normalizeArticle,
  normalizeEvent,
  normalizeOpportunity,
  normalizeProduct,
} from "@/lib/api/public-normalizers";
import type { Program } from "@/types";

describe("public API normalizers", () => {
  it("extracts lists from every envelope shape the API uses", () => {
    expect(extractItems([{ id: 1 }])).toHaveLength(1);
    expect(extractItems({ items: [{ id: 1 }] })).toHaveLength(1);
    expect(extractItems({ data: { items: [{ id: 1 }] } })).toHaveLength(1);
    expect(extractItems({ data: [{ id: 1 }] })).toHaveLength(1);
    expect(extractItems(null)).toEqual([]);
  });

  it("maps camelCase event rows with differently named fields", () => {
    const e = normalizeEvent({
      id: "e1",
      slug: "s",
      title: "T",
      date: "2026-12-27T00:00:00.000Z",
      registrationsCount: 4,
      coverImageUrl: "https://img",
      capacity: null,
      status: "upcoming",
    });
    expect(e).toMatchObject({
      date: "2026-12-27",
      registrations: 4,
      coverImage: "https://img",
      capacity: undefined,
    });
  });

  it("treats public news rows as published and keeps snake_case fields", () => {
    const a = normalizeArticle({
      id: "a1",
      slug: "s",
      title: "T",
      excerpt: "E",
      author_public_title: "Comms",
      publish_at: "2026-12-01",
      cover_image_url: "https://img",
    });
    expect(a).toMatchObject({
      status: "published",
      body: "",
      authorPublicTitle: "Comms",
      publishAt: "2026-12-01",
      coverImage: "https://img",
    });
  });

  it("is idempotent on already-normalized opportunities and products", () => {
    const raw = normalizeOpportunity({ id: "o", program_id: "p", age_min: 16, status: "open" });
    expect(normalizeOpportunity(raw as unknown as Record<string, unknown>)).toEqual(raw);
    expect(normalizeProduct({ id: "x", price_rwf: "2500", stock: 3, image_url: "u" })).toMatchObject({
      priceRwf: 2500,
      image: "u",
    });
  });

  it("keeps staff assignment fields when merging public programs", () => {
    const existing = [
      { id: "p1", name: "Old", coordinatorIds: ["c1"], managerId: "m1", activityIds: ["a1"] },
    ] as Program[];
    const incoming = [
      { id: "p1", name: "New", coordinatorIds: [], activityIds: ["a1", "a2"] },
      { id: "p2", name: "Other", coordinatorIds: [], activityIds: [] },
    ] as unknown as Program[];
    const merged = mergePublicPrograms(existing, incoming);
    expect(merged[0]).toMatchObject({ name: "New", coordinatorIds: ["c1"], managerId: "m1" });
    expect(merged).toHaveLength(2);
  });
});
