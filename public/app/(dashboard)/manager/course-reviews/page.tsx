import { Suspense } from "react";
import { CourseReviewsView } from "@/features/oversight/CourseReviewsView";

export default function CourseReviewsPage() {
  return (
    <Suspense>
      <CourseReviewsView role="manager" />
    </Suspense>
  );
}
