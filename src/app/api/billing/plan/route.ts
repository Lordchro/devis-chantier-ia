import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

/**
 * POST /api/billing/plan — bascule instantanée FREE ⇄ PRO en base.
 * Bouton « Simuler le passage en Pro (Démo Portfolio) » : permet de tester
 * le quota sans clé Stripe externe. Le plan reste relu serveur à chaque
 * requête métier (getTenantContext), donc la bascule est effective partout.
 */
export async function POST() {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const nextPlan =
    check.context.organization.plan === "PRO" ? "FREE" : "PRO";

  const organization = await prisma.organization.update({
    where: { id: check.context.organizationId },
    data: { plan: nextPlan },
    select: { plan: true },
  });

  return NextResponse.json({ ok: true, plan: organization.plan });
}