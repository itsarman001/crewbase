"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserMenuSections } from "@/components/layout/user-nav";
import { useAuth } from "@/components/auth/auth-provider";
import { NAV_ITEMS, ROLE_CONFIG } from "@/lib/constants";
import { canAccessRoute } from "@/lib/permissions";
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  ChevronsUpDown,
} from "lucide-react";
import { Role } from "@/types";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Users,
  FolderKanban,
  ShieldAlert,
};

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const { user } = useAuth();

  const currentRole = user?.role ?? Role.USER;

  // Filter navigation items based on current user's role and permission checks
  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.allowedRoles.includes(currentRole) && canAccessRoute(currentRole, item.href)
  );

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "CB";

  return (
    <Sidebar collapsible="icon" className="border-r border-border bg-sidebar" {...props}>
      <SidebarHeader className="border-b border-border/70 p-4">
        <Link href="/dashboard" className="flex items-center gap-3 group">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground font-semibold">
            <span className="text-base">CB</span>
          </div>
          <div className="flex flex-col truncate group-data-[collapsible=icon]:hidden">
            <span className="font-semibold text-sm tracking-tight text-foreground">
              Crewbase
            </span>
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-emerald-500 inline-block" />
              RBAC Platform
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2 py-3">
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs font-semibold text-muted-foreground px-2 mb-1 group-data-[collapsible=icon]:hidden">
            Workspace
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleNavItems.map((item) => {
                const IconComponent = ICON_MAP[item.icon] ?? LayoutDashboard;
                const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={isActive}
                      tooltip={item.title}
                      className="gap-2.5 h-9 rounded-md font-medium text-sm transition-colors text-muted-foreground hover:text-foreground data-[active=true]:bg-primary/10 data-[active=true]:text-primary"
                    >
                      <IconComponent className="size-4 shrink-0" />
                      <span className="truncate">{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="mt-4">
          <SidebarGroupLabel className="text-xs font-semibold text-muted-foreground px-2 mb-1 group-data-[collapsible=icon]:hidden">
            Account and system
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/profile" />}
                  isActive={pathname === "/profile"}
                  tooltip="Profile"
                  className="gap-2.5 h-9 rounded-md font-medium text-sm text-muted-foreground hover:text-foreground data-[active=true]:bg-primary/10 data-[active=true]:text-primary"
                >
                  <UserIcon className="size-4 shrink-0" />
                  <span className="truncate">Profile</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/system-states" />}
                  isActive={pathname === "/system-states"}
                  tooltip="System states"
                  className="gap-2.5 h-9 rounded-md font-medium text-sm text-muted-foreground hover:text-foreground data-[active=true]:bg-primary/10 data-[active=true]:text-primary"
                >
                  <ShieldCheck className="size-4 shrink-0" />
                  <span className="truncate">System states</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-border/70 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label="Account menu"
                className="flex w-full items-center gap-3 rounded-lg border border-border bg-card/60 p-2 text-left transition-colors hover:bg-muted/60 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-none group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-1"
              />
            }
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
              {initials}
            </div>
            <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="truncate text-sm font-medium text-foreground">
                {user?.name ?? "Guest user"}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {user?.email ?? ROLE_CONFIG[currentRole]?.label ?? currentRole}
              </span>
            </div>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-72 p-0">
            <UserMenuSections />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
