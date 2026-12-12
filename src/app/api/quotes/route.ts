import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import {
  countQuotesThisMonth,
  FREE_QUOTE_ERROR,
  FREE_QUOTE_LIMIT,
} from "@/lib/plan";

const lineItemSchema = z.object({
  description: z.string().min(1, "La description est requise"),
  quantity: z.coerce.number().positive("La quantité doit être positive"),
  unit: z.string().min(1).default("u"),
  unitPrice: z.coerce.number().min(0, "Prix unitaire invalide"),
  vatRate: z.coerce.number().min(0).max(100, "Taux de TVA invalide"),
  needsReview: z.boolean().optional(),
});

const quoteSchema = z.object({
  clientId: z.string().min(1, "Client requis"),
  rawInput: z.string().optional(),
  lineItems: z.array(lineItemSchema).min(1, "Au moins une ligne est requise"),
});

function round2(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Génère une référence unique PAR ORGANISATION (ex. DEV-2026-001).
 * Retry sur collision (contrainte @@unique([organizationId, reference])).
 */
async function generateReference(
  organizationId: string,
): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `DEV-${year}-`;
  for (let attempt = 0; attempt < 10; attempt++) {
    const count = await prisma.quote.count({
      where: { organizationId, reference: { startsWith: prefix } },
    });
    const candidate = `${prefix}${String(count + 1 + attempt).padStart(3, "0")}`;
    const existing = await prisma.quote.findFirst({
      where: { organizationId, reference: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  // Filet de sécurité : suffixe aléatoire
  return `${prefix}${Date.now().toString(36).toUpperCase()}`;
}

/** GET /api/quotes — liste les devis de l'organisation (isolation tenant). */
export async function GET() {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const quotes = await prisma.quote.findMany({
    where: { organizationId: check.context.organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      client: { select: { id: true, name: true } },
      _count: { select: { lineItems: true } },
    },
  });

  // Decimal → number : obligatoire avant de passer aux Client Components
  return NextResponse.json({
    quotes: quotes.map(({ _count, client, ...quote }) => ({
      id: quote.id,
      reference: quote.reference,
      status: quote.status,
      totalHt: Number(quote.totalHt),
      totalVat: Number(quote.totalVat),
      totalTtc: Number(quote.totalTtc),
      createdAt: quote.createdAt.toISOString(),
      client,
      lineItemsCount: _count.lineItems,
    })),
  });
}

/** POST /api/quotes — crée un devis manuel (totaux recalculés côté serveur). */
export async function POST(request: Request) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  // Quota du plan Gratuit : 5 devis par mois calendaire (règle serveur,
  // le plan provient du contexte tenant reloadé depuis la DB).
  if (check.context.organization.plan === "FREE") {
    const used = await countQuotesThisMonth(check.context.organizationId);
    if (used >= FREE_QUOTE_LIMIT) {
      return NextResponse.json(
        { error: FREE_QUOTE_ERROR, code: "QUOTA_EXCEEDED", limit: FREE_QUOTE_LIMIT },
        { status: 403 },
      );
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  const { clientId, rawInput, lineItems } = parsed.data;

  // Le client doit appartenir à l'organisation courante (isolation tenant)
  const client = await prisma.client.findFirst({
    where: { id: clientId, organizationId: check.context.organizationId },
  });
  if (!client) {
    return NextResponse.json(
      { error: "Client introuvable" },
      { status: 404 },
    );
  }

  // Totaux calculés côté serveur avec Decimal (jamais depuis le client)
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

  const reference = await generateReference(check.context.organizationId);

  let quote;
  try {
    quote = await prisma.quote.create({
      data: {
        organizationId: check.context.organizationId,
        clientId,
        reference,
        rawInput: rawInput?.trim() || null,
        totalHt,
        totalVat,
        totalTtc,
        lineItems: {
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
      include: { client: { select: { id: true, name: true } } },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Conflit de référence, réessayez" },
        { status: 409 },
      );
    }
    throw error;
  }

  return NextResponse.json(
    {
      quote: {
        id: quote.id,
        reference: quote.reference,
        status: quote.status,
        totalHt: Number(quote.totalHt),
        totalVat: Number(quote.totalVat),
        totalTtc: Number(quote.totalTtc),
        client: quote.client,
      },
    },
    { status: 201 },
  );
}