import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

type RouteContext = { params: Promise<{ id: string }> };

/** DELETE /api/clients/[id] — suppression refusée si le client a des devis. */
export async function DELETE(_request: Request, ctx: RouteContext) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const { id } = await ctx.params;

  // findFirst avec organizationId : un client d'une autre org → 404
  const client = await prisma.client.findFirst({
    where: { id, organizationId: check.context.organizationId },
    include: { _count: { select: { quotes: true } } },
  });
  if (!client) {
    return NextResponse.json({ error: "Client introuvable" }, { status: 404 });
  }

  if (client._count.quotes > 0) {
    return NextResponse.json(
      {
        error:
          "Impossible de supprimer ce client : il est associé à au moins un devis.",
      },
      { status: 409 },
    );
  }

  await prisma.client.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}