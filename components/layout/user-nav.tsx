"use client";

import { useState } from "react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { RoleBadge } from "@/components/shared/role-badge";
import { useAuth } from "@/components/auth/auth-provider";
import { ROLE_CONFIG } from "@/lib/constants";
import { User as UserIcon, LogOut, ShieldCheck, ChevronDown, Loader2 } from "lucide-react";
import { Role } from "@/types";

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Popup body shared by the header avatar chip and the sidebar account footer. */
export function UserMenuSections() {
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  const handleSignOut = async () => {
    setSigningOut(true);
    await logout();
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-3 py-3">
        <Avatar className="size-10 shrink-0">
          <AvatarFallback className="bg-primary/10 text-sm font-medium text-primary">
            {initialsOf(user.name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <RoleBadge role={user.role} size="sm" className="shrink-0" />
      </div>

      <div className="p-1.5">
        <DropdownMenuItem render={<Link href="/profile" className="flex w-full cursor-pointer items-center gap-2" />}>
          <UserIcon className="size-4 text-muted-foreground" />
          <span>Profile</span>
        </DropdownMenuItem>
        {user.role === Role.ADMIN && (
          <DropdownMenuItem render={<Link href="/roles" className="flex w-full cursor-pointer items-center gap-2" />}>
            <ShieldCheck className="size-4 text-muted-foreground" />
            <span>Roles and permissions</span>
          </DropdownMenuItem>
        )}
      </div>

      <DropdownMenuSeparator />

      <div className="p-1.5">
        <DropdownMenuItem
          onClick={handleSignOut}
          disabled={signingOut}
          className="cursor-pointer text-destructive focus:text-destructive"
        >
          {signingOut ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <LogOut className="mr-2 size-4" />
          )}
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </DropdownMenuItem>
      </div>
    </>
  );
}

export function UserNav() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex size-9 items-center justify-center rounded-full bg-muted" aria-label="Loading account">
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return (
      <Button variant="outline" size="sm" render={<Link href="/login" />}>
        Sign in
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            className="h-10 gap-2 rounded-full border border-border bg-card px-1.5 pr-2.5 transition-colors hover:bg-muted/60"
          />
        }
      >
        <Avatar className="size-8 shrink-0">
          <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
            {initialsOf(user.name)}
          </AvatarFallback>
        </Avatar>
        <span className="hidden max-w-36 flex-col items-start leading-tight sm:flex">
          <span className="w-full truncate text-left text-sm font-medium text-foreground">{user.name}</span>
          <span className="text-xs text-muted-foreground">{ROLE_CONFIG[user.role]?.label ?? user.role}</span>
        </span>
        <ChevronDown className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72 p-0" align="end" sideOffset={8}>
        <UserMenuSections />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
