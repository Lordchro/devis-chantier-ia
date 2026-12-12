import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { extractQuoteFromNote } from "@/lib/ai/quote-extractor";

const parseNoteSchema = z.object({
  rawInput: z.string().min(1, "La note terrain est requise"),
  mode: z.enum(["local", "simulation"]).optional(),
});

/**
 * POST /api/ai/parse-note — pipeline IA "note terrain → devis chiffré".
 *
 * Protégée par le contexte tenant : seuls le catalogue et les clients de
 * l'organisation courante sont envoyés au moteur d'extraction
 * (`extractQuoteFromNote`), qui répond en Structured Outputs (mode local)
 * ou en analyse déterministe (mode simulation / fallback).
 */
export async function POST(request: Request) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = parseNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  // Isolation tenant : uniquement les données de l'organisation courante.
  const [catalogItems, clients] = await Promise.all([
    prisma.catalogItem.findMany({
      where: { organizationId: check.context.organizationId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.client.findMany({
      where: { organizationId: check.context.organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  const result = await extractQuoteFromNote(
    parsed.data.rawInput,
    // Decimal → number : le moteur d'extraction est indépendant de Prisma.
    catalogItems.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      unit: item.unit,
      unitPrice: Number(item.unitPrice),
      vatRate: Number(item.vatRate),
    })),
    clients.map((client) => ({
      id: client.id,
      name: client.name,
      address: client.address,
    })),
    { mode: parsed.data.mode },
  );

  return NextResponse.json(result);
}