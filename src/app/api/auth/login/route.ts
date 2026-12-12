import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email("Email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    include: { memberships: { take: 1, orderBy: { createdAt: "asc" } } },
  });

  const invalid = NextResponse.json(
    { error: "Email ou mot de passe incorrect" },
    { status: 401 },
  );
  if (!user || !verifyPassword(password, user.passwordHash)) return invalid;

  const membership = user.memberships[0];
  if (!membership) {
    return NextResponse.json(
      { error: "Aucune organisation associée à ce compte" },
      { status: 403 },
    );
  }

  await createSession({ userId: user.id, organizationId: membership.organizationId });

  return NextResponse.json({ ok: true });
}