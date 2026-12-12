import Link from "next/link";
import { ArrowRight, FileText, Users, Package } from "lucide-react";
import DashboardStats from "./DashboardStats";

export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Tableau de bord</h1>
      <p className="mt-1 text-slate-600">
        Bienvenue dans votre espace de gestion des interventions et devis.
      </p>

      <DashboardStats />

      <div className="mt-8 grid gap-6 sm:grid-cols-3">
        <Link
          href="/dashboard/quotes"
          className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-400"
        >
          <FileText className="h-6 w-6 text-amber-500" />
          <h2 className="mt-3 font-semibold text-slate-900">Devis</h2>
          <p className="mt-1 text-sm text-slate-500">
            Créez et suivez vos devis manuels ou IA.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-slate-900">
            Ouvrir <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
        <Link
          href="/dashboard/clients"
          className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-400"
        >
          <Users className="h-6 w-6 text-amber-500" />
          <h2 className="mt-3 font-semibold text-slate-900">Clients</h2>
          <p className="mt-1 text-sm text-slate-500">
            Gérez vos clients et leurs chantiers.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-slate-900">
            Ouvrir <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
        <Link
          href="/dashboard/catalog"
          className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-400"
        >
          <Package className="h-6 w-6 text-amber-500" />
          <h2 className="mt-3 font-semibold text-slate-900">Catalogue</h2>
          <p className="mt-1 text-sm text-slate-500">
            Prestations et matériaux avec prix HT.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-slate-900">
            Ouvrir <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      </div>
    </div>
  );
}