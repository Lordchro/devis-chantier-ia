import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import {
  currentMonthStart,
  FREE_QUOTE_LIMIT,
} from "@/lib/plan";

/**
 * GET /api/dashboard/stats — KPI du tableau de bord (isolation tenant) :
 * CA des devis acceptés, devis en attente, clients, utilisation du quota.
 */
export async function GET() {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const organizationId = check.context.organizationId;

  const [accepted, pendingQuotes, clientsCount, quotesThisMonth] =
    await Promise.all([
      prisma.quote.aggregate({
        where: { organizationId, status: "ACCEPTED" },
        _sum: { totalHt: true, totalTtc: true },
        _count: { _all: true },
      }),
      prisma.quote.count({
        where: { organizationId, status: "SENT" },
      }),
      prisma.client.count({ where: { organizationId } }),
      prisma.quote.count({
        where: { organizationId, createdAt: { gte: currentMonthStart() } },
      }),
    ]);

  // Decimal → Number avant JSON (convention Jalons 2-4)
  return NextResponse.json({
    plan: check.context.organization.plan,
    freeLimit: FREE_QUOTE_LIMIT,
    quotesThisMonth,
    acceptedCount: accepted._count._all,
    acceptedRevenueHt: Number(accepted._sum.totalHt ?? 0),
    acceptedRevenueTtc: Number(accepted._sum.totalTtc ?? 0),
    pendingQuotes,
    clientsCount,
  });
}