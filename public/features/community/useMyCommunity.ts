import { communityApi } from "@/lib/api/community-api";
import { useLive } from "@/lib/realtime/useLive";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export function useUserId(): string | null {
  const state = useDemoStore();
  return getActiveDemoUser(state)?.id ?? null;
}

/** The learner's own class feedback, skill marks and course reviews. */
export function useMyCommunity() {
  const userId = useUserId();
  return useLive(userId, (fresh) => communityApi.mine(userId!, fresh), ["community"]);
}
