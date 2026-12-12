import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

type RouteContext = { params: Promise<{ id: string }> };

/** DELETE /api/catalog/[id] — suppression d'une prestation du catalogue. */
export async function DELETE(_request: Request, ctx: RouteContext) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const { id } = await ctx.params;

  // findFirst avec organizationId : une prestation d'une autre org → 404
  const item = await prisma.catalogItem.findFirst({
    where: { id, organizationId: check.context.organizationId },
  });
  if (!item) {
    return NextResponse.json(
      { error: "Prestation introuvable" },
      { status: 404 },
    );
  }

  await prisma.catalogItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}