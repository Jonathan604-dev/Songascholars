import { useUserId } from "@/features/community/useMyCommunity";
import { studyToolsApi } from "@/lib/api/study-tools-api";
import { useLive } from "@/lib/realtime/useLive";

/** Saved video positions, the learning streak and badges of the signed-in student. */
export function useStudyTools() {
  const userId = useUserId();
  return useLive(userId, (fresh) => studyToolsApi.mine(userId!, fresh), ["learning"]);
}
