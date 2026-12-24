// Phase 9: Canonical Socket.IO real-time sync & cache-invalidation event names.
export const SOCKET_EVENTS = {
  CACHE_INVALIDATE: "cache:invalidate",
  NOTIFICATION_NEW: "notification:new",
  APPLICATION_UPDATED: "application:updated",
  EVENT_UPDATED: "event:updated",
  OPPORTUNITY_UPDATED: "opportunity:updated",
  CMS_UPDATED: "cms:updated",
  /** Tells program staff that a number on their home page may have changed. Carries no data. */
  STAFF_ACTIVITY: "staff:activity",
  LEARNING_UPDATED: "learning:updated",
  FINANCE_UPDATED: "finance:updated",
  PERMISSIONS_UPDATED: "permissions:updated",
} as const;
