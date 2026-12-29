import { Role, NavItem, RoleEntitlement } from "@/types";

export const NAV_ITEMS: NavItem[] = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: "LayoutDashboard",
    allowedRoles: [Role.ADMIN, Role.MANAGER, Role.USER, Role.GUEST],
  },
  {
    title: "Users",
    href: "/users",
    icon: "Users",
    allowedRoles: [Role.ADMIN, Role.MANAGER, Role.USER],
  },
  {
    title: "Teams",
    href: "/teams",
    icon: "FolderKanban",
    allowedRoles: [Role.ADMIN, Role.MANAGER, Role.USER],
  },
  {
    title: "Roles and permissions",
    href: "/roles",
    icon: "ShieldAlert",
    allowedRoles: [Role.ADMIN],
  },
];

export const ROLE_CONFIG: Record<
  Role,
  {
    label: string;
    description: string;
    badgeClass: string;
    level: number;
  }
> = {
  [Role.ADMIN]: {
    label: "Admin",
    description: "Can manage users, teams and roles",
    badgeClass: "bg-role-admin-bg text-role-admin border-role-admin-border border font-medium",
    level: 3,
  },
  [Role.MANAGER]: {
    label: "Manager",
    description: "Can manage members of their own teams",
    badgeClass: "bg-role-manager-bg text-role-manager border-role-manager-border border font-medium",
    level: 2,
  },
  [Role.USER]: {
    label: "User",
    description: "Can view their profile and their team's members",
    badgeClass: "bg-role-user-bg text-role-user border-role-user-border border font-medium",
    level: 1,
  },
  [Role.GUEST]: {
    label: "Guest",
    description: "Read-only access to what an admin allows",
    badgeClass: "bg-role-guest-bg text-role-guest border-dashed border-role-guest-border border font-medium",
    level: 0,
  },
};

export const PERMISSION_MATRIX: RoleEntitlement[] = [
  {
    category: "Workspace",
    permission: "View Dashboard Overview",
    description: "View counts and recent members on the dashboard",
    admin: true,
    manager: true,
    user: true,
    guest: true,
  },
  {
    category: "Workspace",
    permission: "Manage roles and permissions",
    description: "Change roles and review who has which role",
    admin: true,
    manager: false,
    user: false,
    guest: false,
  },
  {
    category: "Users",
    permission: "View users",
    description: "Search users and view their profiles",
    admin: true,
    manager: true,
    user: true,
    guest: false,
  },
  {
    category: "Users",
    permission: "Invite user",
    description: "Create a user account",
    admin: true,
    manager: false,
    user: false,
    guest: false,
  },
  {
    category: "Users",
    permission: "Change user role",
    description: "Promote or demote a member (the last admin cannot be demoted)",
    admin: true,
    manager: false,
    user: false,
    guest: false,
  },
  {
    category: "Users",
    permission: "Delete user",
    description: "Remove a user and end their sessions",
    admin: true,
    manager: false,
    user: false,
    guest: false,
  },
  {
    category: "Teams",
    permission: "Create and delete teams",
    description: "Create a team and generate its join code, or delete it",
    admin: true,
    manager: false,
    user: false,
    guest: false,
  },
  {
    category: "Teams",
    permission: "Manage team members",
    description: "Add or remove members",
    admin: true,
    manager: true,
    user: false,
    guest: false,
  },
  {
    category: "Teams",
    permission: "Edit team details",
    description: "Change a team's name, code or description",
    admin: true,
    manager: true,
    user: false,
    guest: false,
  },
];
