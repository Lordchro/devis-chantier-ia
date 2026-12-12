import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

/**
 * POST /api/catalog/seed — insère 6 prestations types (VRD / travaux)
 * dans le catalogue de l'organisation. Les prestations dont le nom
 * existe déjà sont ignorées (le bouton peut être cliqué plusieurs fois).
 */
const SAMPLE_ITEMS = [
  {
    name: "Pavés autobloquants 15x15",
    description:
      "Fourniture et pose de pavés autobloquants 15x15 sur lit de sable et dalle de gravillon.",
    category: "VRD",
    unit: "m²",
    unitPrice: 32.5,
    vatRate: 20,
  },
  {
    name: "Gravier concassé 0/20",
    description:
      "Fourniture et épandage de gravier concassé 0/20 pour couche de forme.",
    category: "VRD",
    unit: "m³",
    unitPrice: 24,
    vatRate: 20,
  },
  {
    name: "Main-d'œuvre terrassier",
    description:
      "Intervention d'un terrassier qualifié, engin de chantier compris.",
    category: "Main-d'œuvre",
    unit: "h",
    unitPrice: 45,
    vatRate: 10,
  },
  {
    name: "Enrobé à chaud",
    description:
      "Fourniture et pose d'enrobé bitumineux à chaud, épaisseur 5 cm.",
    category: "VRD",
    unit: "tonne",
    unitPrice: 145,
    vatRate: 20,
  },
  {
    name: "Bordure béton T2",
    description:
      "Fourniture et pose de bordure béton type T2 scellée dans un béton d'appui.",
    category: "VRD",
    unit: "ml",
    unitPrice: 18.75,
    vatRate: 20,
  },
  {
    name: "Évacuation gravats",
    description:
      "Enlèvement et évacuation des gravats en décharge agréée (conteneur compris).",
    category: "Déblayage",
    unit: "forfait",
    unitPrice: 350,
    vatRate: 20,
  },
];

export async function POST() {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const existing = await prisma.catalogItem.findMany({
    where: { organizationId: check.context.organizationId },
    select: { name: true },
  });
  const existingNames = new Set(existing.map((i) => i.name));

  const toCreate = SAMPLE_ITEMS.filter(
    (item) => !existingNames.has(item.name),
  );

  if (toCreate.length > 0) {
    await prisma.catalogItem.createMany({
      data: toCreate.map((item) => ({
        organizationId: check.context.organizationId,
        ...item,
      })),
    });
  }

  return NextResponse.json({ inserted: toCreate.length });
}