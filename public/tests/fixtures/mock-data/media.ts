import { subDays } from "date-fns";
import type { MediaItem } from "@/types";

const CATEGORIES = [
  "Leadership",
  "Tech Sisters",
  "Career Compass",
  "Community",
  "Scrunchies",
  "Events",
];

// Clean SVG data-free local placeholder images or stock references labelled clearly
export function createSeedMedia(now: Date = new Date()): MediaItem[] {
  const items: MediaItem[] = [];
  for (let i = 1; i <= 30; i++) {
    const category = CATEGORIES[(i - 1) % CATEGORIES.length];
    items.push({
      id: `med_${String(i).padStart(3, "0")}`,
      fileName: `songa-stock-${category.toLowerCase().replace(/\s+/g, "-")}-${i}.svg`,
      url: "/images/placeholder-program.svg",
      alt: `Stock illustration representing ${category} youth learning in Kigali`,
      category,
      sizeBytes: 42000 + i * 1850,
      uploadedAt: subDays(now, i * 2).toISOString(),
      source: "stock",
      attribution: "Stock – replace with Songa photo",
    });
  }
  return items;
}
