"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { ArticleCard } from "@/components/public/PublicCards";
import { Badge } from "@/components/ui/badge";
import { usePublicItemBySlug } from "@/lib/api/use-public-item";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function ArticleDetailPage() {
  const params = useParams<{ slug: string }>();
  const articles = useDemoStore((s) => s.db.articles);

  const { item: article, loading } = usePublicItemBySlug("articles", params.slug);

  if (!article && loading) {
    return (
      <main id="main-content" className="mx-auto max-w-[1280px] px-4 py-16 text-center text-sm text-[#64748B] sm:px-6">
        Loading article…
      </main>
    );
  }

  if (!article) {
    return (
      <main id="main-content" className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6">
        <EmptyState
          title="Article not found"
          description="This article could not be found in the platform CMS."
          action={
            <SecondaryButton asChild>
              <Link href="/news">Back to News & Stories</Link>
            </SecondaryButton>
          }
        />
      </main>
    );
  }

  const related = articles
    .filter((a) => a.id !== article.id && a.status === "published")
    .slice(0, 3);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Article link copied to clipboard.");
    } catch {
      toast.info("Copy the URL from your browser address bar to share.");
    }
  };

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-12 px-4 sm:px-6">
        <article className="mx-auto max-w-3xl space-y-6">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "News & Stories", href: "/news" },
              { label: article.title },
            ]}
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="orange">{article.category}</Badge>
              {article.isDemo && <Badge variant="outline">Sample</Badge>}
            </div>
            <h1 className="font-serif text-3xl font-bold text-[#14265B] sm:text-4xl">
              {article.title}
            </h1>
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
              <span>
                By{" "}
                <strong className="text-[#14265B]">
                  {article.authorPublicTitle ?? "Songa Communications"}
                </strong>{" "}
                · {article.publishAt ? formatDate(article.publishAt) : "Recent"}
              </span>
              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => void handleShare()}
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </SecondaryButton>
            </div>
          </div>

          <CoverFlyerBanner
            src={article.coverImage}
            alt={article.title}
            size="hero"
          />

          <div className="space-y-4 text-base leading-relaxed text-[#1E293B]">
            {(article.body || article.excerpt).split("\n\n").map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>
        </article>

        {related.length > 0 && (
          <section className="space-y-6 border-t border-[#E5E7EB] pt-10">
            <h2 className="font-serif text-2xl font-bold text-[#14265B]">
              Related Updates
            </h2>
            <div className="grid gap-6 md:grid-cols-3">
              {related.map((item) => (
                <ArticleCard key={item.id} article={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
