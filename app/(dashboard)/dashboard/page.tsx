import { prisma } from "@/lib/prisma";
import { safeUserSelect, getSession } from "@/lib/auth";
import { Role, StatMetric, User } from "@/types";
import { ROLE_CONFIG } from "@/lib/constants";
import { DashboardView, RoleDistributionItem, ActivityItem } from "@/components/dashboard/dashboard-view";
import { redirect } from "next/navigation";


export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login?reason=session_expired");
  }

  const [
    totalUsers,
    totalTeams,
    adminCount,
    unassignedCount,
    roleGroups,
    recentUsersList,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.team.count(),
    prisma.user.count({ where: { role: Role.ADMIN } }),
    prisma.user.count({ where: { teamId: null } }),
    prisma.user.groupBy({
      by: ["role"],
      _count: { id: true },
    }),
    prisma.user.findMany({
      select: safeUserSelect,
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const stats: StatMetric[] = [
    {
      title: "Total members",
      value: totalUsers.toString(),
      trend: "neutral",
      description: "All accounts in this workspace",
    },
    {
      title: "Active teams",
      value: totalTeams.toString(),
      trend: "neutral",
      description: "Teams in this workspace",
    },
    {
      title: "Admins",
      value: `${adminCount} / ${totalUsers}`,
      change: adminCount > 1 ? "Safe threshold" : "Minimum threshold",
      trend: "neutral",
      description: "Members with the Admin role",
    },
    {
      title: "Without a team",
      value: unassignedCount.toString(),
      trend: "neutral",
      description: "Members not assigned to a team",
    },
  ];

  const roleDistribution: RoleDistributionItem[] = [
    Role.ADMIN,
    Role.MANAGER,
    Role.USER,
    Role.GUEST,
  ].map((role) => {
    const match = roleGroups.find((g) => g.role === role);
    const count = match ? match._count.id : 0;
    const percentage = totalUsers > 0 ? Math.round((count / totalUsers) * 100) : 0;
    return {
      role,
      count,
      percentage,
      label: ROLE_CONFIG[role].label,
    };
  });

  const recentActivity: ActivityItem[] = recentUsersList.slice(0, 4).map((u, i) => {
    const isNew = i === 0;
    return {
      id: `act_${u.id}`,
      action: isNew ? "Account created" : "Team assignment",
      detail: `${u.name} — ${ROLE_CONFIG[u.role].label} · ${u.team?.name ?? "No team"}`,
      actor: "System",
      time: new Date(u.createdAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
    };
  });

  return (
    <DashboardView
      stats={stats}
      roleDistribution={roleDistribution}
      recentActivity={recentActivity}
      initialUsers={recentUsersList as unknown as User[]}
    />
  );
}
