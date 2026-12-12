-- ALTER TABLE "organizations" : champs Stripe (Jalon 5 — Couche SaaS)
ALTER TABLE "organizations" ADD COLUMN "stripeCustomerId" TEXT;
ALTER TABLE "organizations" ADD COLUMN "stripeSubscriptionId" TEXT;
ALTER TABLE "organizations" ADD COLUMN "subscriptionStatus" TEXT;