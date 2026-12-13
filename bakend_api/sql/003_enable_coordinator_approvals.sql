-- Migration 003: Allow program coordinators (Girls' Initiative & Leadership Academy) to approve/accept course applications directly
UPDATE platform_settings
SET coordinators_can_approve_applications = TRUE,
    updated_at = NOW()
WHERE id = 'default';
