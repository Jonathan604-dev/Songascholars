// Sample people, programs and records for tests only. The site itself never loads them.
import { DEFAULT_PUBLIC_CONTENT } from "@/lib/content/public-copy";
import { DEFAULT_PERMISSION_MATRIX } from "@/lib/permissions/permission-matrix";
import { useDemoStore } from "@/lib/store/demo-store";
import type { DemoDatabase } from "@/lib/types/live-database";
import { createSeedApplications } from "./applications";
import { createSeedCms } from "./cms";
import { createSeedFinance } from "./finance";
import { createSeedLearning } from "./learning";
import { createSeedMedia } from "./media";
import {
  createSeedActivities,
  createSeedBudgets,
  createSeedCohorts,
  createSeedOpportunities,
  createSeedPrograms,
} from "./programs";
import { createSeedSystem } from "./system";
import { createSeedUsers } from "./users";

export function createSeedDatabase(now: Date = new Date()): DemoDatabase {
  const users = createSeedUsers(now);
  const programs = createSeedPrograms();
  const activities = createSeedActivities();
  const cohorts = createSeedCohorts(now);
  const opportunities = createSeedOpportunities(now);
  const budgets = createSeedBudgets(now);
  const applications = createSeedApplications(now);
  const learning = createSeedLearning(now);
  const cms = createSeedCms(now);
  const finance = createSeedFinance(now);
  const mediaItems = createSeedMedia(now);
  const system = createSeedSystem(now);

  return {
    users,
    programs,
    activities,
    cohorts,
    opportunities,
    applications,
    ...learning,
    ...cms,
    ...finance,
    budgets,
    mediaItems,
    ...system,
    publicContent: DEFAULT_PUBLIC_CONTENT,
    permissionMatrix: DEFAULT_PERMISSION_MATRIX,
    platformSettings: {
      coordinatorsCanApproveApplications: false,
      organizationContactEmail: "songascholars@gmail.com",
      defaultPageSize: 10,
      applicationReminderDays: 7,
      passwordMinLength: 8,
      sessionLengthDays: 30,
      lockoutAttempts: 5,
    },
    notifyWaitlist: [],
  };
}

/** Signs everyone out and starts the store with fresh sample records. */
export function loadSampleData(): void {
  useDemoStore.getState().resetDemoData();
  useDemoStore.setState({ db: createSeedDatabase() });
}
