import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";

/**
 * Organisation de démonstration (Jalon 5) — idempotent.
 * `seedDemoOrganization()` crée ou récupère l'org « Rheinland VRD &
 * Travaux SAS » et pré-peuple clients, catalogue VRD et 2 devis
 * (ACCEPTED + SENT) uniquement s'ils sont absents. Le plan existant
 * est conservé (la bascule FREE⇄PRO de la page Abonnement persiste).
 */

const DEMO = {
  orgName: "Rheinland VRD & Travaux SAS",
  orgSlug: "demo-rheinland-vrd",
  vatNumber: "DE812345678",
  userEmail: "demo@rheinland-vrd.fr",
  userName: "Visiteur Démo",
};

const DEMO_CLIENTS = [
  {
    name: "M. Weber",
    address: "12 rue de la Gare, Düren",
    phone: "+49 2421 55678",
    email: "m.weber@example.de",
  },
  {
    name: "Mairie de Düren",
    address: "Place de l'Hôtel de Ville, Düren",
    phone: "+49 2421 250-0",
    email: "bauhof@dueren.de",
  },
  {
    name: "SCI Les Tilleuls",
    address: "8 avenue des Tilleuls, Jülich",
    phone: "+49 2461 99210",
    email: "contact@sci-tilleuls.de",
  },
];

const DEMO_CATALOG = [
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

function round2(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

type DemoLine = {
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  vatRate: number;
};

async function createDemoQuote(params: {
  organizationId: string;
  clientId: string;
  reference: string;
  status: "ACCEPTED" | "SENT";
  rawInput: string;
  lines: DemoLine[];
}) {
  let totalHt = new Prisma.Decimal(0);
  let totalVat = new Prisma.Decimal(0);
  for (const line of params.lines) {
    const lineHt = round2(
      new Prisma.Decimal(line.quantity).times(line.unitPrice),
    );
    totalHt = totalHt.plus(lineHt);
    totalVat = totalVat.plus(round2(lineHt.times(line.vatRate).div(100)));
  }
  await prisma.quote.create({
    data: {
      organizationId: params.organizationId,
      clientId: params.clientId,
      reference: params.reference,
      status: params.status,
      rawInput: params.rawInput,
      totalHt: round2(totalHt),
      totalVat: round2(totalVat),
      totalTtc: round2(totalHt.plus(totalVat)),
      lineItems: { create: params.lines },
    },
  });
}

/** Idempotent : peut être appelé à chaque clic sur « Essayer la Démo ». */
export async function seedDemoOrganization(): Promise<{
  userId: string;
  organizationId: string;
}> {
  // 1. Organisation de démo (le plan existant est conservé)
  const organization = await prisma.organization.upsert({
    where: { slug: DEMO.orgSlug },
    update: {},
    create: {
      name: DEMO.orgName,
      slug: DEMO.orgSlug,
      vatNumber: DEMO.vatNumber,
    },
  });

  // 2. Utilisateur de démo : mot de passe aléatoire jamais exposé
  let user = await prisma.user.findUnique({
    where: { email: DEMO.userEmail },
  });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: DEMO.userName,
        email: DEMO.userEmail,
        passwordHash: hashPassword(randomBytes(24).toString("hex")),
      },
    });
  }
  await prisma.membership.upsert({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: organization.id,
      },
    },
    update: { role: "OWNER" },
    create: {
      userId: user.id,
      organizationId: organization.id,
      role: "OWNER",
    },
  });

  // 3. Données métier : seedées uniquement si absentes
  const [clientsCount, catalogCount, quotesCount] = await Promise.all([
    prisma.client.count({ where: { organizationId: organization.id } }),
    prisma.catalogItem.count({ where: { organizationId: organization.id } }),
    prisma.quote.count({ where: { organizationId: organization.id } }),
  ]);

  if (clientsCount === 0) {
    await prisma.client.createMany({
      data: DEMO_CLIENTS.map((c) => ({
        ...c,
        organizationId: organization.id,
      })),
    });
  }

  if (catalogCount === 0) {
    await prisma.catalogItem.createMany({
      data: DEMO_CATALOG.map((item) => ({
        ...item,
        organizationId: organization.id,
      })),
    });
  }

  if (quotesCount === 0) {
    const clients = await prisma.client.findMany({
      where: { organizationId: organization.id },
    });
    const catalog = await prisma.catalogItem.findMany({
      where: { organizationId: organization.id },
    });
    const weber = clients.find((c) => c.name === "M. Weber");
    const mairie = clients.find((c) => c.name === "Mairie de Düren");
    const item = (name: string) => catalog.find((i) => i.name === name);
    const year = new Date().getFullYear();

    if (weber) {
      const paves = item("Pavés autobloquants 15x15");
      const bordure = item("Bordure béton T2");
      if (paves && bordure) {
        await createDemoQuote({
          organizationId: organization.id,
          clientId: weber.id,
          reference: `DEV-${year}-001`,
          status: "ACCEPTED",
          rawInput:
            "Chez M. Weber, 12 rue de la Gare : poser 25 m2 de paves autobloquants 15x15 + 12 ml de bordure beton T2.",
          lines: [
            {
              description: paves.description ?? paves.name,
              quantity: 25,
              unit: paves.unit,
              unitPrice: Number(paves.unitPrice),
              vatRate: Number(paves.vatRate),
            },
            {
              description: bordure.description ?? bordure.name,
              quantity: 12,
              unit: bordure.unit,
              unitPrice: Number(bordure.unitPrice),
              vatRate: Number(bordure.vatRate),
            },
          ],
        });
      }
    }

    if (mairie) {
      const gravier = item("Gravier concassé 0/20");
      const terrasseur = item("Main-d'œuvre terrassier");
      const gravats = item("Évacuation gravats");
      if (gravier && terrasseur && gravats) {
        await createDemoQuote({
          organizationId: organization.id,
          clientId: mairie.id,
          reference: `DEV-${year}-002`,
          status: "SENT",
          rawInput:
            "Mairie de Dueren : livrer 8 m3 de gravier concasse 0/20, 6 h de main d'oeuvre terrassier et evacuation des gravats.",
          lines: [
            {
              description: gravier.description ?? gravier.name,
              quantity: 8,
              unit: gravier.unit,
              unitPrice: Number(gravier.unitPrice),
              vatRate: Number(gravier.vatRate),
            },
            {
              description: terrasseur.description ?? terrasseur.name,
              quantity: 6,
              unit: terrasseur.unit,
              unitPrice: Number(terrasseur.unitPrice),
              vatRate: Number(terrasseur.vatRate),
            },
            {
              description: gravats.description ?? gravats.name,
              quantity: 1,
              unit: gravats.unit,
              unitPrice: Number(gravats.unitPrice),
              vatRate: Number(gravats.vatRate),
            },
          ],
        });
      }
    }
  }

  return { userId: user.id, organizationId: organization.id };
}