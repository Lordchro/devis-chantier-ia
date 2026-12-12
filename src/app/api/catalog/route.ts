import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

export const CATALOG_UNITS = [
  "m²",
  "m³",
  "ml",
  "tonne",
  "h",
  "forfait",
  "u",
] as const;

const catalogItemSchema = z.object({
  name: z.string().min(2, "Le nom doit contenir au moins 2 caractères"),
  description: z.string().optional(),
  category: z.string().optional(),
  unit: z.enum(CATALOG_UNITS).default("u"),
  unitPrice: z.coerce
    .number()
    .positive("Le prix unitaire doit être positif"),
  vatRate: z.coerce
    .number()
    .min(0, "Taux de TVA invalide")
    .max(100, "Taux de TVA invalide"),
});

/** GET /api/catalog — liste les prestations du catalogue (isolation tenant). */
export async function GET() {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const items = await prisma.catalogItem.findMany({
    where: { organizationId: check.context.organizationId },
    orderBy: { createdAt: "desc" },
  });

  // Decimal → number : obligatoire avant de passer aux Client Components
  return NextResponse.json({
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      unit: item.unit,
      unitPrice: Number(item.unitPrice),
      vatRate: Number(item.vatRate),
      createdAt: item.createdAt.toISOString(),
    })),
  });
}

/** POST /api/catalog — crée une prestation/materialium au catalogue. */
export async function POST(request: Request) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = catalogItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  const { name, description, category, unit, unitPrice, vatRate } =
    parsed.data;
  const item = await prisma.catalogItem.create({
    data: {
      organizationId: check.context.organizationId,
      name: name.trim(),
      description: description?.trim() || null,
      category: category?.trim() || null,
      unit,
      unitPrice,
      vatRate,
    },
  });

  return NextResponse.json(
    {
      item: {
        id: item.id,
        name: item.name,
        description: item.description,
        category: item.category,
        unit: item.unit,
        unitPrice: Number(item.unitPrice),
        vatRate: Number(item.vatRate),
        createdAt: item.createdAt.toISOString(),
      },
    },
    { status: 201 },
  );
}