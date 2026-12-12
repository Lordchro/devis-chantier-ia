import { prisma } from "@/lib/db";

/**
 * Règles métier des plans SaaS (Jalon 5).
 * Le plan est TOUJOURS relu depuis la DB via getTenantContext(),
 * jamais depuis le client.
 */

export const FREE_QUOTE_LIMIT = 5;

export const FREE_QUOTE_ERROR =
  "Limite de 5 devis/mois atteinte sur le plan Gratuit. Passez au plan Pro pour créer des devis illimités.";

/** Premier instant du mois calendaire en cours (locale du serveur). */
export function currentMonthStart(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
}

/** Nombre de devis créés par l'organisation sur le mois calendaire en cours. */
export async function countQuotesThisMonth(
  organizationId: string,
): Promise<number> {
  return prisma.quote.count({
    where: {
      organizationId,
      createdAt: { gte: currentMonthStart() },
    },
  });
}