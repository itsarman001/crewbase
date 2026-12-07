import { Role } from "@/types";

export type AppAction =
  | "dashboard:view"
  | "users:view"
  | "users:view_all"
  | "users:create"
  | "users:edit"
  | "users:change_password"
  | "users:change_team"
  | "users:delete"
  | "users:change_role"
  | "teams:view"
  | "teams:view_all"
  | "teams:create"
  | "teams:delete"
  | "teams:edit"
  | "teams:manage_members"
  | "roles:view"
  | "roles:manage";

export interface PermissionContext {
  userId?: string;
  userTeamId?: string | null;
  targetUserId?: string;
  targetUserRole?: Role;
  targetUserTeamId?: string | null;
  targetTeamId?: string | null;
  destinationTeamId?: string | null;
  isSelf?: boolean;
}

export interface PermissionActor {
  id?: string;
  role: Role;
  teamId?: string | null;
}

export const ROLE_HIERARCHY: Record<Role, number> = {
  [Role.GUEST]: 0,
  [Role.USER]: 1,
  [Role.MANAGER]: 2,
  [Role.ADMIN]: 3,
};

export function hasMinimumRole(userRole: Role, minimumRole: Role): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[minimumRole];
}

function isProtectedFromManager(targetUserRole?: Role): boolean {
  return targetUserRole === Role.ADMIN || targetUserRole === Role.MANAGER;
}

function resolveIsSelf(actorId: string | undefined, context?: PermissionContext): boolean {
  return Boolean(
    context?.isSelf ||
      (Boolean(context?.targetUserId) && Boolean(actorId) && context?.targetUserId === actorId),
  );
}

function canManagerChangeMemberTeam(
  actorTeamId: string | null | undefined,
  context?: PermissionContext,
): boolean {
  // A manager without a team has no management rights.
  if (!actorTeamId) return false;

  // Managers may never move an ADMIN or another MANAGER.
  if (isProtectedFromManager(context?.targetUserRole)) return false;

  // Managers may never pull in or modify members belonging to another team.
  if (
    context?.targetUserTeamId !== undefined &&
    context.targetUserTeamId !== null &&
    context.targetUserTeamId !== actorTeamId
  ) {
    return false;
  }

  if (context?.destinationTeamId !== undefined) {
    const dest = context.destinationTeamId;
    if (dest !== actorTeamId && dest !== null) {
      return false;
    }
    const involvesOwnTeam =
      context.targetUserTeamId === actorTeamId || dest === actorTeamId;
    if (!involvesOwnTeam) {
      return false;
    }
  }

  return true;
}

/**
 * Single source of truth for all RBAC checks in Crewbase.
 * Strictly implements the permission matrix in docs/SPEC.md.
 * Must NOT query the database.
 */
export function can(
  actor: PermissionActor | Role,
  action: AppAction,
  context?: PermissionContext,
): boolean {
  const role: Role = typeof actor === "string" ? actor : actor.role;
  const actorId: string | undefined = typeof actor === "object" ? actor.id : context?.userId;
  const actorTeamId: string | null | undefined =
    typeof actor === "object" ? actor.teamId : context?.userTeamId;
  const isTargetSelf = resolveIsSelf(actorId, context);

  // 1. Dashboard
  if (action === "dashboard:view") {
    return true; // All authenticated roles can view dashboard (Guest is limited)
  }

  // 2. Roles & RBAC (Admin only)
  if (action === "roles:view" || action === "roles:manage") {
    return role === Role.ADMIN;
  }

  // 3. User operations
  if (
    action === "users:view_all" ||
    action === "users:create" ||
    action === "users:delete" ||
    action === "users:change_role"
  ) {
    return role === Role.ADMIN;
  }

  if (action === "users:view") {
    if (role === Role.GUEST) return false;
    if (role === Role.ADMIN) return true;
    if (isTargetSelf) return true;

    // MANAGER and USER: own team only or general scoped view
    if (context?.targetUserTeamId !== undefined) {
      if (!context.targetUserTeamId || !actorTeamId) return false;
      return context.targetUserTeamId === actorTeamId;
    }
    return true;
  }

  if (action === "users:edit") {
    if (role === Role.ADMIN) return true;
    if (role === Role.GUEST) return false;
    if (isTargetSelf) return true;
    if (role === Role.USER) return false;

    if (role === Role.MANAGER) {
      if (!actorTeamId) return false;
      if (isProtectedFromManager(context?.targetUserRole)) return false;
      if (context?.targetUserTeamId) {
        return context.targetUserTeamId === actorTeamId;
      }
      return false;
    }

    return false;
  }

  if (action === "users:change_password") {
    if (role === Role.ADMIN) return true;
    if (role === Role.GUEST) return false;
    return isTargetSelf;
  }

  if (action === "users:change_team") {
    if (role === Role.ADMIN) return true;
    if (role === Role.MANAGER) {
      return canManagerChangeMemberTeam(actorTeamId, context);
    }
    return false;
  }

  // 4. Team operations
  if (action === "teams:view_all" || action === "teams:create" || action === "teams:delete") {
    return role === Role.ADMIN;
  }

  if (action === "teams:view") {
    if (role === Role.GUEST) return false;
    if (role === Role.ADMIN) return true;

    // MANAGER / USER can view their own team
    if (context?.targetTeamId !== undefined) {
      if (!context.targetTeamId || !actorTeamId) return false;
      return context.targetTeamId === actorTeamId;
    }
    return true;
  }

  if (action === "teams:edit") {
    if (role === Role.ADMIN) return true;
    if (role === Role.MANAGER) {
      return Boolean(actorTeamId && context?.targetTeamId && context.targetTeamId === actorTeamId);
    }
    return false;
  }

  if (action === "teams:manage_members") {
    if (role === Role.ADMIN) return true;
    if (role === Role.MANAGER) {
      if (!actorTeamId || !context?.targetTeamId || context.targetTeamId !== actorTeamId) {
        return false;
      }
      const hasTargetUserContext =
        context.targetUserRole !== undefined ||
        context.targetUserTeamId !== undefined ||
        context.destinationTeamId !== undefined;
      if (hasTargetUserContext) {
        return canManagerChangeMemberTeam(actorTeamId, context);
      }
      return true;
    }
    return false;
  }

  return false;
}

/**
 * Check whether a role has access to a top-level page route.
 * Matches SPEC.md Section 5:
 * /dashboard: Any signed-in user
 * /users: ADMIN, MANAGER, USER (scoped), not GUEST
 * /teams: ADMIN, MANAGER, USER (scoped), not GUEST
 * /roles: ADMIN only
 * /profile: Any signed-in user
 */
export function canAccessRoute(role: Role, pathname: string): boolean {
  if (pathname.startsWith("/roles")) {
    return role === Role.ADMIN;
  }
  if (pathname.startsWith("/users") || pathname.startsWith("/teams")) {
    return role !== Role.GUEST;
  }
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/system-states")
  ) {
    return true;
  }
  return true;
}
