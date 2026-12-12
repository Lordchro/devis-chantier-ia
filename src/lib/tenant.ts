import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import type { Organization, Role } from "@prisma/client";

export type TenantContext = {
  userId: string;
  organizationId: string;
  role: Role;
  organization: Pick<Organization, "id" | "name" | "slug" | "plan">;
};

/**
 * Helper serveur centralisant l'isolation multi-tenant.
 *
 * 1. Vérifie la session signée (cookie HTTP-only).
 * 2. Recharge le Membership depuis la base (le rôle ne vient pas du cookie :
 *    il peut avoir changé depuis la connexion).
 * 3. Retourne le contexte tenant complet, ou null si l'accès est refusé.
 *
 * Toute route/API métier DOIT passer par cette fonction et filtrer
 * systématiquement ses requêtes Prisma avec l'`organizationId` renvoyé.
 */
export async function getTenantContext(): Promise<TenantContext | null> {
  const session = await getSession();
  if (!session) return null;

  const membership = await prisma.membership.findUnique({
    where: {
      userId_organizationId: {
        userId: session.userId,
        organizationId: session.organizationId,
      },
    },
    include: { organization: true },
  });

  if (!membership) return null; // utilisateur retiré de l'organisation

  return {
    userId: session.userId,
    organizationId: membership.organizationId,
    role: membership.role,
    organization: {
      id: membership.organization.id,
      name: membership.organization.name,
      slug: membership.organization.slug,
      plan: membership.organization.plan,
    },
  };
}

/** Variante API : retourne null + un message, pour répondre en 401. */
export type TenantCheck =
  | { ok: true; context: TenantContext }
  | { ok: false; response: Response };

export async function requireTenant(roles?: Role[]): Promise<TenantCheck> {
  const context = await getTenantContext();
  if (!context) {
    return {
      ok: false,
      response: Response.json({ error: "Non authentifié" }, { status: 401 }),
    };
  }
  if (roles && !roles.includes(context.role)) {
    return {
      ok: false,
      response: Response.json(
        { error: "Permissions insuffisantes" },
        { status: 403 },
      ),
    };
  }
  return { ok: true, context };
}