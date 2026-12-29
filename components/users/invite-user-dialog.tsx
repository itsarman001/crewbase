"use client";

import { useState, type FormEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { User, Role, Team } from "@/types";
import { createUserSchema } from "@/lib/validations/user";
import { ROLE_CONFIG } from "@/lib/constants";
import { Loader2, Lock, Mail, User as UserIcon } from "lucide-react";
import { toast } from "sonner";

interface InviteUserDialogProps {
  open: boolean;
  teams: Team[];
  onOpenChange: (open: boolean) => void;
  onUserInvited?: (newUser: User) => void;
}

export function InviteUserDialog({
  open,
  teams,
  onOpenChange,
  onUserInvited,
}: InviteUserDialogProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>(Role.USER);
  const [teamId, setTeamId] = useState<string>("none");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = createUserSchema.safeParse({
      name: name.trim(),
      email: email.trim(),
      password,
      role,
      teamId: teamId === "none" ? null : teamId,
    });

    if (!validation.success) {
      toast.error("Invalid member details", {
        description: validation.error.issues[0]?.message ?? "Please fill in all required fields.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });

      const json = await res.json();

      if (!res.ok) {
        toast.error("Could not create user", {
          description: json.error?.message ?? "Could not create user account.",
        });
        setIsSubmitting(false);
        return;
      }

      const createdUser = json.data?.user;
      onUserInvited?.(createdUser);

      toast.success("User created", {
        description: `Created account for ${name} as ${ROLE_CONFIG[role].label}.`,
      });

      // Reset form
      setName("");
      setEmail("");
      setPassword("");
      setRole(Role.USER);
      setTeamId("none");
      onOpenChange(false);
    } catch {
      toast.error("Network error", {
        description: "Failed to connect to the server.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            Invite member
          </DialogTitle>
          <DialogDescription>
            Create a user account with an email and password. They can sign in right away.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Member Name */}
          <div className="space-y-1.5">
            <label htmlFor="invite-name" className="text-sm font-medium text-foreground">
              Full name <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                id="invite-name"
                placeholder="Elena Rostova"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="h-10 pl-10 text-sm"
              />
            </div>
          </div>

          {/* Member Email */}
          <div className="space-y-1.5">
            <label htmlFor="invite-email" className="text-sm font-medium text-foreground">
              Email <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                id="invite-email"
                type="email"
                placeholder="name@crewbase.dev"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-10 pl-10 text-sm"
              />
            </div>
          </div>

          {/* Initial Password */}
          <div className="space-y-1.5">
            <label htmlFor="invite-password" className="text-sm font-medium text-foreground">
              Initial password <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                id="invite-password"
                type="password"
                placeholder="Set a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                className="h-10 pl-10 text-sm"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              At least 8 characters, with letters and numbers.
            </p>
          </div>

          {/* Role */}
          <div className="space-y-1.5">
            <label htmlFor="invite-role" className="text-sm font-medium text-foreground">
              Role <span className="text-destructive">*</span>
            </label>
            <Select
              items={{
                [Role.ADMIN]: ROLE_CONFIG[Role.ADMIN].label,
                [Role.MANAGER]: ROLE_CONFIG[Role.MANAGER].label,
                [Role.USER]: ROLE_CONFIG[Role.USER].label,
                [Role.GUEST]: ROLE_CONFIG[Role.GUEST].label,
              }}
              value={role}
              onValueChange={(val) => setRole(val as Role)}
            >
              <SelectTrigger id="invite-role" className="h-10 w-full text-sm">
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={Role.ADMIN} className="text-xs">
                  Admin — Full control of the workspace
                </SelectItem>
                <SelectItem value={Role.MANAGER} className="text-xs">
                  Manager — Manages members of their own team
                </SelectItem>
                <SelectItem value={Role.USER} className="text-xs">
                  User — Regular member
                </SelectItem>
                <SelectItem value={Role.GUEST} className="text-xs">
                  Guest — Read-only
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Team */}
          <div className="space-y-1.5">
            <label htmlFor="invite-team" className="text-sm font-medium text-foreground">
              Team (optional)
            </label>
            <Select
              items={{ none: "No team", ...Object.fromEntries(teams.map((t) => [t.id, `${t.name} (${t.code})`])) }}
              value={teamId}
              onValueChange={(val) => setTeamId(val ?? "none")}
            >
              <SelectTrigger id="invite-team" className="h-10 w-full text-sm">
                <SelectValue placeholder="Select a team" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none" className="text-xs">
                  No team
                </SelectItem>
                {teams.map((t) => (
                  <SelectItem key={t.id} value={t.id} className="text-xs">
                    {t.name} ({t.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-1.5" />
                  <span>Creating user...</span>
                </>
              ) : (
                <span>Create user</span>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
