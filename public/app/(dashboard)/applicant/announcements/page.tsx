"use client";

import * as React from "react";
import { Clock, Megaphone } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSeenUntil } from "@/features/student/useSeenUntil";
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";
import { formatDateTime, formatPersonName } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

export default function ApplicantAnnouncementsPage() {
  const { t } = useLanguage();
  const { user, data, loading, error, reload } = useStudentWorkspace();
  const [search, setSearch] = React.useState("");
  const [from, setFrom] = React.useState<string[]>([]);

  const all = React.useMemo(
    () =>
      (data?.announcements ?? []).map((a) => ({
        ...a,
        source: a.cohortName || a.programName || "Everyone",
      })),
    [data?.announcements]
  );
  const seenUntil = useSeenUntil(
    user?.id ? `announcements:${user.id}` : null,
    data ? (all[0]?.publishedAt ?? "") : null
  );
  const isNew = (publishedAt: string) => seenUntil !== null && publishedAt > seenUntil;
  const newCount = all.filter((a) => isNew(a.publishedAt)).length;

  const sources = [...new Set(all.map((a) => a.source))].sort();
  const q = search.trim().toLowerCase();
  const items = all.filter(
    (a) =>
      (from.length === 0 || from.includes(a.source)) &&
      (!q || `${a.title} ${a.body} ${a.source} ${a.authorName}`.toLowerCase().includes(q))
  );

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Announcements")}>
        {loading && !data ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-10 w-72 rounded-[8px]" />
            <Skeleton className="h-28 w-full rounded-[12px]" />
            <Skeleton className="h-28 w-full rounded-[12px]" />
          </div>
        ) : !data ? (
          <ErrorState
            title={t("Could not load the announcements")}
            message={t(error ?? "Please try again.")}
            onRetry={() => void reload(true)}
          />
        ) : all.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-5 w-5" />}
            title={t("No announcements yet")}
            description={t("News from the Songa team and about your courses will show here.")}
          />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={t("Search announcements...")}
              />
              {sources.length > 1 && (
                <FilterDropdown
                  label={t("From")}
                  options={sources.map((s) => ({ value: s, label: s }))}
                  selected={from}
                  onChange={setFrom}
                />
              )}
              <p className="text-sm text-[#64748B]">
                {all.length} {all.length === 1 ? t("announcement") : t("announcements")}
                {newCount > 0 && t(", {0} new", newCount)}
              </p>
            </div>

            {items.length === 0 ? (
              <EmptyState
                title={t("Nothing matches your search")}
                description={t("Try another word or choose another sender.")}
              />
            ) : (
              <ul className="space-y-3">
                {items.map((an) => (
                  <li key={an.id}>
                    <Card className={isNew(an.publishedAt) ? "border-l-4 border-l-[#EF863E]" : ""}>
                      <CardContent className="space-y-2 pt-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="neutral">{an.source}</Badge>
                            {isNew(an.publishedAt) && <Badge variant="orange">{t("New")}</Badge>}
                            <span className="text-xs text-[#64748B]">
                              {t("By")}{" "}{formatPersonName(an.authorName) || t("Songa team")}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                            <Clock className="h-3.5 w-3.5" />
                            {formatDateTime(an.publishedAt)}
                          </span>
                        </div>
                        <h2 className="font-serif text-lg font-bold text-[#14265B]">{an.title}</h2>
                        <p className="whitespace-pre-line break-words text-sm text-[#475569]">
                          {an.body}
                        </p>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
