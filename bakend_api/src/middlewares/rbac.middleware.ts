// Phase 3: Fine-grained default-deny RBAC & object/program-scope authorization middleware.
// Enforces 9-role PermissionMatrix (module, action, scope: own | assigned | all)
// and prevents privilege escalation (e.g. Admin cannot edit/promote Super Admin).
import type { NextFunction, Request, Response } from "express";
import { getPool, type QueryExecutor } from "../config/database.js";
import { DEFAULT_PERMISSION_MATRIX } from "../db/seed-data.js";
import type {
  PermissionAction,
  PermissionModule,
  PermissionScope,
  RoleKey,
} from "../types/index.js";
import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";
import type { AuthenticatedRequest } from "./auth.middleware.js";

export interface PermissionRule {
  actions: PermissionAction[];
  scope: PermissionScope;
}

export type RolePermissionMap = Partial<Record<PermissionModule, PermissionRule>>;

export interface AuthorizedRequest extends AuthenticatedRequest {
  permissionScope?: PermissionScope;
}

export interface RbacDeps {
  query: QueryExecutor["query"];
}

let customDeps: RbacDeps | null = null;
let cachedMatrix: Record<RoleKey, RolePermissionMap> | null = null;
let cacheLoadedAt = 0;
const CACHE_TTL_MS = 60_000;

export function setRbacDeps(deps: RbacDeps | null): void {
  customDeps = deps;
  invalidatePermissionCache();
}

export function invalidatePermissionCache(): void {
  cachedMatrix = null;
  cacheLoadedAt = 0;
}

async function loadPermissionMatrix(): Promise<Record<RoleKey, RolePermissionMap>> {
  if (cachedMatrix && Date.now() - cacheLoadedAt < CACHE_TTL_MS) {
    return cachedMatrix;
  }

  // SECURITY: query errors propagate so requests fail closed; falling back to defaults
  // could restore permissions a Super Admin has removed.
  const executor: QueryExecutor = customDeps ?? getPool();
  const res = await executor.query<{
    role: RoleKey;
    module: PermissionModule;
    actions: PermissionAction[];
    scope: PermissionScope;
  }>("SELECT role, module, actions, scope FROM role_permissions");

  if (res.rows.length > 0) {
    const built: Record<RoleKey, RolePermissionMap> = {
      applicant: {},
      participant: {},
      mentor: {},
      coordinator: {},
      manager: {},
      content_editor: {},
      finance: {},
      admin: {},
      super_admin: {},
    };

    for (const row of res.rows) {
      built[row.role][row.module] = {
        actions: row.actions,
        scope: row.scope,
      };
    }

    cachedMatrix = built;
    cacheLoadedAt = Date.now();
    return built;
  }

  // Table not seeded yet: use the canonical defaults.
  cachedMatrix = DEFAULT_PERMISSION_MATRIX;
  cacheLoadedAt = Date.now();
  return cachedMatrix;
}

export async function getEffectivePermissionsForRole(
  role: RoleKey
): Promise<RolePermissionMap> {
  const matrix = await loadPermissionMatrix();
  const own = matrix[role] ?? {};
  // Joining a first course turns an applicant into a participant. They keep the same
  // rights on their own applications, so they can apply for more courses.
  if (role === "participant" && !own.applications && matrix.applicant?.applications) {
    return { ...own, applications: matrix.applicant.applications };
  }
  return own;
}

export function authorize(
  module: PermissionModule,
  action: PermissionAction
) {
  return authorizeAny([[module, action]]);
}

/**
 * Allows the request when the role holds at least one of the listed permissions.
 * The scope of the first permission that matches is applied to the request.
 */
export function authorizeAny(
  options: ReadonlyArray<readonly [PermissionModule, PermissionAction]>
) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    const authReq = req as AuthorizedRequest;
    if (!authReq.user) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    try {
      const rolePerms = await getEffectivePermissionsForRole(authReq.user.role);
      const match = options.find(([module, action]) =>
        rolePerms[module]?.actions.includes(action)
      );
      const rule = match ? rolePerms[match[0]] : undefined;

      if (!rule) {
        const wanted = options
          .map(([module, action]) => `'${action}' on '${module}'`)
          .join(" or ");
        next(
          new ForbiddenError(
            `Role '${authReq.user.role}' is not permitted to ${wanted}`
          )
        );
        return;
      }

      authReq.permissionScope = rule.scope;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Object-level BOLA/IDOR guard: enforces `own` scope ownership check.
 */
export function assertOwnershipOrScope(
  req: AuthorizedRequest,
  ownerUserId: string
): void {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }
  if (req.permissionScope === "all") return;
  if (req.permissionScope === "own" && req.user.id !== ownerUserId) {
    throw new ForbiddenError("You can only access your own records");
  }
}

/**
 * Program-level scope guard: enforces `assigned` scope check against `program_staff_assignments`.
 */
export function assertProgramScope(
  req: AuthorizedRequest,
  programId: string
): void {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }
  if (req.permissionScope === "all") return;
  if (
    req.permissionScope === "assigned" &&
    !req.user.assignedProgramIds.includes(programId)
  ) {
    throw new ForbiddenError(
      "You are not assigned to this program"
    );
  }
}

/**
 * Privilege escalation guard: `admin` role CANNOT view, modify, deactivate, or promote `super_admin`.
 */
export function assertNotSuperAdminTarget(
  actorRole: RoleKey,
  targetRole: RoleKey
): void {
  if (targetRole === "super_admin" && actorRole !== "super_admin") {
    throw new ForbiddenError(
      "Only a Super Admin can view, modify, or assign Super Admin accounts"
    );
  }
}
