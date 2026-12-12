import { NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/db";

/**
 * POST /api/billing/webhook — écoute les évènements Stripe et synchronise
 * le plan de l'organisation (FREE/PRO).
 *
 * - NON protégée par session : la vérification `stripe.webhooks.constructEvent`
 *   sur le body BRUT (`request.text()`) fait foi.
 * - Pas d'`export const runtime` : Cache Components (Next 16) exige le
 *   runtime Node.js, qui est déjà le défaut.
 * - Les mises à jour de plan sont idempotentes (simple `update`), donc un
 *   évènement rejoué par Stripe ne casse rien.
 */
export async function POST(request: Request) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secretKey || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe non configuré" },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Signature manquante" },
      { status: 400 },
    );
  }

  let event: Stripe.Event;
  try {
    const payload = await request.text();
    event = new Stripe(secretKey).webhooks.constructEvent(
      payload,
      signature,
      webhookSecret,
    );
  } catch {
    return NextResponse.json(
      { error: "Signature invalide" },
      { status: 400 },
    );
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      const organizationId =
        session.metadata?.organizationId ??
        session.client_reference_id ??
        undefined;
      if (organizationId) {
        await prisma.organization.update({
          where: { id: organizationId },
          data: {
            plan: "PRO",
            subscriptionStatus: "active",
            ...(typeof session.customer === "string"
              ? { stripeCustomerId: session.customer }
              : {}),
            ...(typeof session.subscription === "string"
              ? { stripeSubscriptionId: session.subscription }
              : {}),
          },
        });
      }
      break;
    }
    case "customer.subscription.updated": {
      const subscription = event.data.object;
      const active =
        subscription.status === "active" || subscription.status === "trialing";
      await prisma.organization.updateMany({
        where: { stripeSubscriptionId: subscription.id },
        data: {
          plan: active ? "PRO" : "FREE",
          subscriptionStatus: subscription.status,
        },
      });
      break;
    }
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      await prisma.organization.updateMany({
        where: { stripeSubscriptionId: subscription.id },
        data: { plan: "FREE", subscriptionStatus: "canceled" },
      });
      break;
    }
  }

  return NextResponse.json({ received: true });
}