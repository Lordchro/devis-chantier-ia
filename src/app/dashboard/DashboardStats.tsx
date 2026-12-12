"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Euro, Sparkles, Users } from "lucide-react";

type Stats = {
  plan: "FREE" | "PRO";
  freeLimit: number;
  quotesThisMonth: number;
  acceptedCount: number;
  acceptedRevenueHt: number;
  acceptedRevenueTtc: number;
  pendingQuotes: number;
  clientsCount: number;
};

function formatEuro(value: number): string {
  return value.toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
}

/**
 * KPI du tableau de bord (Jalon 5) : shell statique + données chargées
 * côté client via fetch (convention Jalons 2-4, compatible cacheComponents).
 */
export default function DashboardStats() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    // IIFE async inline : la règle react-hooks/set-state-in-effect interdit
    // un appel direct (même indirectement) à un setState dans l'effet.
    (async () => {
      try {
        const res = await fetch("/api/dashboard/stats");
        if (!res.ok) return;
        setStats((await res.json()) as Stats);
      } catch {
        // KPI non bloquants : on laisse les cartes vides
      }
    })();
  }, []);

  return (
    <div className="mt-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Euro className="h-5 w-5 text-emerald-500" />
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? formatEuro(stats.acceptedRevenueTtc) : "—"}
          </p>
          <p className="text-sm text-slate-500">
            CA devis acceptés (TTC)
            {stats && stats.acceptedCount > 0 && (
              <span className="block text-xs">
                {stats.acceptedCount} devis ·{" "}
                {formatEuro(stats.acceptedRevenueHt)} HT
              </span>
            )}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Clock className="h-5 w-5 text-amber-500" />
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? stats.pendingQuotes : "—"}
          </p>
          <p className="text-sm text-slate-500">Devis en attente (envoyés)</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Users className="h-5 w-5 text-sky-500" />
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? stats.clientsCount : "—"}
          </p>
          <p className="text-sm text-slate-500">Clients</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Sparkles className="h-5 w-5 text-violet-500" />
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats
              ? stats.plan === "PRO"
                ? "Illimité"
                : `${stats.quotesThisMonth} / ${stats.freeLimit}`
              : "—"}
          </p>
          <p className="text-sm text-slate-500">
            Devis ce mois (
            {stats?.plan === "PRO" ? "Plan Pro" : "Plan Gratuit"})
          </p>
        </div>
      </div>

      <Link
        href="/dashboard/quotes/new"
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 font-medium text-white transition hover:bg-slate-700"
      >
        <Sparkles className="h-4 w-4 text-amber-400" />
        Nouveau devis IA
      </Link>
    </div>
  );
}