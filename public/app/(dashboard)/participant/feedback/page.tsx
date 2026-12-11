"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { EmptyState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";

export default function ParticipantFeedbackPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [cohortId, setCohortId] = React.useState(
    scope.cohorts[0]?.id ?? ""
  );
  const [sessionId, setSessionId] = React.useState("none");
  const [rating, setRating] = React.useState(5);
  const [wentWell, setWentWell] = React.useState("");
  const [couldImprove, setCouldImprove] = React.useState("");
  const [anonymous, setAnonymous] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const effectiveCohortId = cohortId || scope.cohorts[0]?.id || "";
  const myFeedback = state.db.sessionFeedback.filter(
    (f) => f.participantId === user?.id
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !effectiveCohortId) {
      toast.error("Please select an enrolled cohort.");
      return;
    }
    if (!wentWell.trim() || !couldImprove.trim()) {
      toast.error("Please complete both feedback fields.");
      return;
    }
    setSubmitting(true);
    try {
      await learningService.submitFeedback({
        participantId: user.id,
        cohortId: effectiveCohortId,
        sessionId: sessionId === "none" ? undefined : sessionId,
        rating,
        wentWell: wentWell.trim(),
        couldImprove: couldImprove.trim(),
        anonymous,
      });
      setWentWell("");
      setCouldImprove("");
      setAnonymous(false);
      setRating(5);
      toast.success("Feedback recorded in this demo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Feedback">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Share Session &amp; Program Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <FormField id="fb-cohort" label="Cohort" required>
                  <Select
                    value={effectiveCohortId}
                    onValueChange={setCohortId}
                  >
                    <SelectTrigger id="fb-cohort">
                      <SelectValue placeholder="Select cohort" />
                    </SelectTrigger>
                    <SelectContent>
                      {scope.cohorts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="fb-session" label="Training session (optional)">
                  <Select value={sessionId} onValueChange={setSessionId}>
                    <SelectTrigger id="fb-session">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General program feedback</SelectItem>
                      {scope.sessions
                        .filter((s) => s.cohortId === effectiveCohortId)
                        .map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.title}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <div className="space-y-1.5">
                  <span className="text-sm font-bold text-[#14265B]">
                    Rating (1–5)
                  </span>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`Rate ${star} out of 5`}
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-[8px] border transition-colors cursor-pointer",
                          star <= rating
                            ? "border-[#EF863E] bg-[#FDEEE3] text-[#D9702A]"
                            : "border-[#E5E7EB] bg-white text-[#64748B]"
                        )}
                      >
                        <Star
                          className={cn(
                            "h-4 w-4",
                            star <= rating && "fill-[#EF863E]"
                          )}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <FormField id="fb-well" label="What went well?" required>
                  <Textarea
                    id="fb-well"
                    rows={3}
                    value={wentWell}
                    onChange={(e) => setWentWell(e.target.value)}
                    placeholder="Share highlights from your learning experience..."
                  />
                </FormField>

                <FormField id="fb-improve" label="What could improve?" required>
                  <Textarea
                    id="fb-improve"
                    rows={3}
                    value={couldImprove}
                    onChange={(e) => setCouldImprove(e.target.value)}
                    placeholder="Suggestions for future sessions..."
                  />
                </FormField>

                <div className="flex items-center gap-2">
                  <Checkbox
                    id="fb-anon"
                    checked={anonymous}
                    onCheckedChange={(v) => setAnonymous(Boolean(v))}
                  />
                  <label
                    htmlFor="fb-anon"
                    className="text-xs font-medium text-[#1E293B] cursor-pointer"
                  >
                    Submit anonymously in cohort summaries
                  </label>
                </div>

                <PrimaryButton type="submit" loading={submitting}>
                  Submit Feedback (Demo)
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your Submitted Feedback ({myFeedback.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {myFeedback.length === 0 ? (
                <EmptyState
                  title="No feedback submitted yet"
                  description="Your submitted feedback history will appear here."
                />
              ) : (
                <ul className="space-y-3">
                  {myFeedback.map((fb) => (
                    <li
                      key={fb.id}
                      className="rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="orange">{fb.rating} / 5</Badge>
                        <span className="text-[#64748B]">
                          {fb.anonymous ? "Anonymous" : user?.firstName} ·{" "}
                          {formatDateTime(fb.createdAt)}
                        </span>
                      </div>
                      <p>
                        <strong className="text-[#14265B]">Went well:</strong>{" "}
                        {fb.wentWell}
                      </p>
                      <p>
                        <strong className="text-[#14265B]">Could improve:</strong>{" "}
                        {fb.couldImprove}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
