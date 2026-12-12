import Stripe from "stripe";

/**
 * Client Stripe paresseux (Jalon 5).
 * Retourne null si aucune clé n'est configurée → les routes billing
 * basculent alors proprement en mode simulation (démo portfolio).
 */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

/** URL publique de l'app (callbacks Stripe). */
export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}