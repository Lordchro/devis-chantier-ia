import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

const clientSchema = z.object({
  name: z.string().min(2, "Le nom doit contenir au moins 2 caractères"),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email("Email invalide").optional().or(z.literal("")),
});

/** GET /api/clients?q=... — liste les clients de l'organisation (isolation tenant). */
export async function GET(request: Request) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const q = new URL(request.url).searchParams.get("q")?.trim();

  const clients = await prisma.client.findMany({
    where: {
      organizationId: check.context.organizationId,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { address: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { quotes: true } } },
  });

  return NextResponse.json({
    clients: clients.map(({ _count, ...client }) => ({
      ...client,
      quotesCount: _count.quotes,
    })),
  });
}

/** POST /api/clients — crée un client rattaché à l'organisation courante. */
export async function POST(request: Request) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = clientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  const { name, address, phone, email } = parsed.data;
  const client = await prisma.client.create({
    data: {
      organizationId: check.context.organizationId,
      name: name.trim(),
      address: address?.trim() || null,
      phone: phone?.trim() || null,
      email: email?.trim() || null,
    },
  });

  return NextResponse.json({ client, quotesCount: 0 }, { status: 201 });
}