import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { seedDemoOrganization } from "@/lib/demo";

/**
 * POST /api/auth/demo — Mode Démo instantané en 1 clic (Jalon 5).
 *
 * Seed idempotent de l'organisation « Rheinland VRD & Travaux SAS »,
 * connexion automatique du visiteur en OWNER, redirection /dashboard
 * côté client. Désactivable en prod via DEMO_MODE_ENABLED=false.
 */
export async function POST() {
  if (process.env.DEMO_MODE_ENABLED === "false") {
    return NextResponse.json(
      { error: "Le mode démo est désactivé sur cette instance." },
      { status: 403 },
    );
  }

  const { userId, organizationId } = await seedDemoOrganization();
  await createSession({ userId, organizationId });

  return NextResponse.json({ ok: true });
}