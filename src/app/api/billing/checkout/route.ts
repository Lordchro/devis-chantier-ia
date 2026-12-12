import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { getAppUrl, getStripe } from "@/lib/stripe";

/**
 * POST /api/billing/checkout — crée une session Stripe Checkout (mode
 * subscription) pour passer l'organisation en PRO.
 *
 * Mode simulation : si STRIPE_SECRET_KEY / STRIPE_PRO_PRICE_ID sont
 * absents (démo portfolio), l'organisation est directement passée en PRO.
 */
export async function POST() {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const stripe = getStripe();
  const priceId = process.env.STRIPE_PRO_PRICE_ID;

  if (!stripe || !priceId) {
    await prisma.organization.update({
      where: { id: check.context.organizationId },
      data: { plan: "PRO" },
    });
    return NextResponse.json({
      ok: true,
      simulated: true,
      plan: "PRO",
      message:
        "Mode simulation : aucune clé Stripe configurée, l'organisation est passée en PRO.",
    });
  }

  const org = await prisma.organization.findUnique({
    where: { id: check.context.organizationId },
    select: { stripeCustomerId: true },
  });

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    customer: org?.stripeCustomerId ?? undefined,
    // Isolation tenant : le webhook rattache l'évènement via ces métadonnées
    metadata: { organizationId: check.context.organizationId },
    client_reference_id: check.context.organizationId,
    success_url: `${getAppUrl()}/dashboard/billing?checkout=success`,
    cancel_url: `${getAppUrl()}/dashboard/billing?checkout=canceled`,
  });

  return NextResponse.json({ ok: true, url: session.url });
}