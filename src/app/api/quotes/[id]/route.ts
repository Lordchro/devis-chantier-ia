import { Prisma } from "@prisma/client";
import type { QuoteStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

type RouteContext = { params: Promise<{ id: string }> };

const QUOTE_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "IN_PROGRESS", "DONE"] as const;

/** Transitions autorisées du workflow : DRAFT → SENT → ACCEPTED → IN_PROGRESS → DONE */
const ALLOWED_TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  DRAFT: ["SENT"],
  SENT: ["ACCEPTED"],
  ACCEPTED: ["IN_PROGRESS"],
  IN_PROGRESS: ["DONE"],
  DONE: [],
};

const lineItemSchema = z.object({
  description: z.string().min(1, "La description est requise"),
  quantity: z.coerce.number().positive("La quantité doit être positive"),
  unit: z.string().min(1).default("u"),
  unitPrice: z.coerce.number().min(0, "Prix unitaire invalide"),
  vatRate: z.coerce.number().min(0).max(100, "Taux de TVA invalide"),
  needsReview: z.boolean().optional(),
});

const patchSchema = z
  .object({
    status: z.enum(QUOTE_STATUSES).optional(),
    rawInput: z.string().nullable().optional(),
    lineItems: z.array(lineItemSchema).min(1).optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.rawInput !== undefined ||
      data.lineItems !== undefined,
    { message: "Aucun champ à mettre à jour" },
  );

function round2(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

const quoteInclude = {
  client: {
    select: { id: true, name: true, address: true, phone: true, email: true },
  },
  organization: {
    select: { id: true, name: true, vatNumber: true },
  },
  lineItems: {
    orderBy: { id: "asc" },
  },
} satisfies Prisma.QuoteInclude;

type QuoteFull = Prisma.QuoteGetPayload<{ include: typeof quoteInclude }>;

/** Sérialise un devis complet (Decimal → number, Date → ISO). */
function serializeQuote(quote: QuoteFull) {
  return {
    id: quote.id,
    reference: quote.reference,
    status: quote.status,
    rawInput: quote.rawInput,
    totalHt: Number(quote.totalHt),
    totalVat: Number(quote.totalVat),
    totalTtc: Number(quote.totalTtc),
    createdAt: quote.createdAt.toISOString(),
    updatedAt: quote.updatedAt.toISOString(),
    client: quote.client,
    organization: quote.organization,
    lineItems: quote.lineItems.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: Number(line.quantity),
      unit: line.unit,
      unitPrice: Number(line.unitPrice),
      vatRate: Number(line.vatRate),
      needsReview: line.needsReview,
    })),
  };
}

/** GET /api/quotes/[id] — devis complet (Client, Organization, LineItem). */
export async function GET(_request: Request, ctx: RouteContext) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const { id } = await ctx.params;

  // Isolation tenant : findFirst avec organizationId → 404 cross-org
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId: check.context.organizationId },
    include: quoteInclude,
  });
  if (!quote) {
    return NextResponse.json({ error: "Devis introuvable" }, { status: 404 });
  }

  return NextResponse.json({ quote: serializeQuote(quote) });
}

/**
 * PATCH /api/quotes/[id] — changement de statut (transitions validées)
 * + édition des lignes / notes uniquement si le devis est encore DRAFT.
 */
export async function PATCH(request: Request, ctx: RouteContext) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  const quote = await prisma.quote.findFirst({
    where: { id, organizationId: check.context.organizationId },
  });
  if (!quote) {
    return NextResponse.json({ error: "Devis introuvable" }, { status: 404 });
  }

  const { status, rawInput, lineItems } = parsed.data;

  // Édition des lignes / notes interdite hors DRAFT
  if (
    (lineItems !== undefined || rawInput !== undefined) &&
    quote.status !== "DRAFT"
  ) {
    return NextResponse.json(
      {
        error:
          "Seules les lignes et notes d'un devis au statut Brouillon peuvent être modifiées.",
      },
      { status: 409 },
    );
  }

  // Transition de statut validée côté serveur (workflow linéaire)
  if (status && status !== quote.status) {
    if (!ALLOWED_TRANSITIONS[quote.status].includes(status)) {
      return NextResponse.json(
        {
          error: `Transition de statut impossible : ${quote.status} → ${status}.`,
        },
        { status: 409 },
      );
    }
  }

  // Si édition des lignes (DRAFT uniquement) : deleteMany + recréation,
  // totaux recalculés côté serveur (jamais depuis le client)
  let updated;
  if (lineItems !== undefined) {
    let totalHt = new Prisma.Decimal(0);
    let totalVat = new Prisma.Decimal(0);
    for (const line of lineItems) {
      const lineHt = round2(
        new Prisma.Decimal(line.quantity).times(line.unitPrice),
      );
      const lineVat = round2(lineHt.times(line.vatRate).div(100));
      totalHt = totalHt.plus(lineHt);
      totalVat = totalVat.plus(lineVat);
    }
    totalHt = round2(totalHt);
    totalVat = round2(totalVat);
    const totalTtc = round2(totalHt.plus(totalVat));

    updated = await prisma.quote.update({
      where: { id },
      data: {
        status: status ?? quote.status,
        rawInput:
          rawInput !== undefined ? rawInput?.trim() || null : quote.rawInput,
        totalHt,
        totalVat,
        totalTtc,
        lineItems: {
          deleteMany: {},
          create: lineItems.map((line) => ({
            description: line.description.trim(),
            quantity: line.quantity,
            unit: line.unit,
            unitPrice: line.unitPrice,
            vatRate: line.vatRate,
            needsReview: line.needsReview ?? false,
          })),
        },
      },
      include: quoteInclude,
    });
  } else {
    updated = await prisma.quote.update({
      where: { id },
      data: {
        status: status ?? quote.status,
        rawInput:
          rawInput !== undefined ? rawInput?.trim() || null : quote.rawInput,
      },
      include: quoteInclude,
    });
  }

  return NextResponse.json({ quote: serializeQuote(updated) });
}

/** DELETE /api/quotes/[id] — suppression uniquement si le devis est DRAFT. */
export async function DELETE(_request: Request, ctx: RouteContext) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const { id } = await ctx.params;

  const quote = await prisma.quote.findFirst({
    where: { id, organizationId: check.context.organizationId },
    select: { id: true, status: true },
  });
  if (!quote) {
    return NextResponse.json({ error: "Devis introuvable" }, { status: 404 });
  }

  if (quote.status !== "DRAFT") {
    return NextResponse.json(
      { error: "Seul un devis au statut Brouillon peut être supprimé." },
      { status: 409 },
    );
  }

  await prisma.quote.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}