"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { PagePagination } from "@/components/shared/PagePagination";
import { EmptyState } from "@/components/shared/States";
import { ArticleCard } from "@/components/public/PublicCards";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";

const CATEGORIES = [
  "All",
  "Announcements",
  "Programs",
  "Opportunities",
  "Stories",
  "Tech Sisters",
  "Leadership",
];

export default function NewsPage() {
  const articles = useDemoStore((s) => s.db.articles);
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("All");
  const [page, setPage] = React.useState(1);
  const pageSize = 9;

  const [nowMs] = React.useState(() => Date.now());

  const published = React.useMemo(() => {
    return articles.filter((a) => {
      if (a.status === "published") return true;
      if (a.status === "scheduled" && a.publishAt) {
        return new Date(a.publishAt).getTime() <= nowMs;
      }
      return false;
    });
  }, [articles, nowMs]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return published.filter((a) => {
      if (category !== "All" && a.category !== category) return false;
      if (
        q &&
        !a.title.toLowerCase().includes(q) &&
        !a.excerpt.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [published, category, search]);

  const featured = filtered[0];
  const rest = filtered.slice(1);
  const totalPages = Math.max(1, Math.ceil(rest.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = rest.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
        <PageHeader
          title="News & Stories"
          description="Sample editorial updates, program announcements, and stories from Songa Scholars Foundation."
        />

        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer",
                  category === cat
                    ? "border-[#14265B] bg-[#14265B] text-white"
                    : "border-[#E5E7EB] bg-white text-[#1E293B] hover:bg-[#E6EAF4]"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search articles..."
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No articles found"
            description="Try selecting another category or clearing your search."
          />
        ) : (
          <>
            {featured && (
              <section className="grid overflow-hidden rounded-[16px] border border-[#E5E7EB] bg-[#F5F6FA] lg:grid-cols-2">
                <div className="relative min-h-[240px] bg-[#14265B]">
                  <Image
                    src={featured.coverImage || "/images/placeholder-program.svg"}
                    alt={featured.title}
                    fill
                    className="object-cover"
                  />
                  <span className="absolute bottom-3 left-3 rounded bg-[#0E1B42]/85 px-2.5 py-1 text-xs font-bold text-[#FDEEE3]">
                    Stock – replace with Songa photo
                  </span>
                </div>
                <div className="flex flex-col justify-center space-y-4 p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="orange">{featured.category}</Badge>
                    {featured.isDemo && <Badge variant="outline">Sample</Badge>}
                    <span className="text-xs text-[#64748B]">
                      {featured.publishAt ? formatDate(featured.publishAt) : ""}
                    </span>
                  </div>
                  <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                    {featured.title}
                  </h2>
                  <p className="text-sm text-[#64748B]">{featured.excerpt}</p>
                  <div>
                    <SecondaryButton asChild>
                      <Link href={`/news/${featured.slug}`}>Read article</Link>
                    </SecondaryButton>
                  </div>
                </div>
              </section>
            )}

            {paginated.length > 0 && (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {paginated.map((article) => (
                  <ArticleCard key={article.id} article={article} />
                ))}
              </div>
            )}

            {rest.length > pageSize && (
              <PagePagination
                page={currentPage}
                pageSize={pageSize}
                total={rest.length}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
