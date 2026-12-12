"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CreditCard, Sparkles } from "lucide-react";

const FREE_FEATURES = [
  "5 devis IA / mois",
  "Catalogue & clients illimités",
  "Export PDF",
];

const PRO_FEATURES = [
  "Devis IA illimités",
  "Gestion multi-utilisateurs complète",
  "Support prioritaire",
];

export default function BillingClient({ plan }: { plan: "FREE" | "PRO" }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"checkout" | "toggle" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function startCheckout() {
    setLoading("checkout");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Échec de la session Stripe");
      if (data?.url) {
        // Redirection externe vers Stripe Checkout
        window.location.href = data.url;
        return;
      }
      setMessage(
        data?.message ??
          "Passage en PRO effectué (mode simulation, aucune clé Stripe).",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(null);
    }
  }

  async function togglePlan() {
    setLoading("toggle");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/billing/plan", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Échec de la bascule");
      setMessage(
        data?.plan === "PRO"
          ? "Organisation passée en PRO (simulation). Quota illimité activé."
          : "Organisation repassée en Gratuit. Quota de 5 devis/mois réactivé.",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Abonnement</h1>
      <p className="mt-1 text-slate-600">
        Votre plan actuel :{" "}
        <span className="font-semibold text-slate-900">
          {plan === "PRO" ? "Pro" : "Gratuit"}
        </span>
      </p>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {/* Plan Gratuit */}
        <div
          className={`rounded-xl border bg-white p-6 ${
            plan === "FREE"
              ? "border-slate-900 ring-1 ring-slate-900"
              : "border-slate-200"
          }`}
        >
          <h2 className="font-semibold text-slate-900">Plan Gratuit</h2>
          <p className="mt-2 text-3xl font-bold text-slate-900">0 €</p>
          <ul className="mt-4 space-y-2">
            {FREE_FEATURES.map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-2 text-sm text-slate-600"
              >
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                {feature}
              </li>
            ))}
          </ul>
          {plan === "FREE" && (
            <p className="mt-4 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              Plan actuel
            </p>
          )}
        </div>

        {/* Plan Pro */}
        <div
          className={`rounded-xl border bg-white p-6 ${
            plan === "PRO"
              ? "border-amber-500 ring-1 ring-amber-500"
              : "border-amber-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Plan Pro</h2>
            <Sparkles className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            29 €<span className="text-base font-medium text-slate-500">/mois</span>
          </p>
          <ul className="mt-4 space-y-2">
            {PRO_FEATURES.map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-2 text-sm text-slate-600"
              >
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                {feature}
              </li>
            ))}
          </ul>
          {plan === "PRO" && (
            <p className="mt-4 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
              Plan actuel
            </p>
          )}
        </div>
      </div>

      {message && (
        <p className="mt-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        {plan === "FREE" && (
          <button
            type="button"
            onClick={startCheckout}
            disabled={loading !== null}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
          >
            <CreditCard className="h-4 w-4" />
            {loading === "checkout"
              ? "Redirection…"
              : "Passer au Plan Pro (Stripe)"}
          </button>
        )}
        <button
          type="button"
          onClick={togglePlan}
          disabled={loading !== null}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-amber-500" />
          {loading === "toggle"
            ? "Bascule…"
            : plan === "PRO"
              ? "Revenir au plan Gratuit (Démo Portfolio)"
              : "Simuler le passage en Pro (Démo Portfolio)"}
        </button>
      </div>

      <p className="mt-4 text-xs text-slate-500">
        Sans clé <code>STRIPE_SECRET_KEY</code> configurée, le bouton Stripe
        bascule automatiquement en mode simulation : parfait pour la démo
        portfolio.
      </p>
    </div>
  );
}