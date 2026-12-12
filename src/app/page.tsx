import Link from "next/link";
import DemoButton from "@/components/DemoButton";
import { FileText, Sparkles, ShieldCheck, Users } from "lucide-react";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-16">
      <div className="w-full max-w-3xl text-center">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm text-slate-600">
          <Sparkles className="h-4 w-4 text-amber-500" />
          Micro-SaaS Multi-Tenant
        </div>

        <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Devis & Interventions <span className="text-amber-500">IA</span>
        </h1>

        <p className="mx-auto mt-4 max-w-xl text-lg text-slate-600">
          Générez des devis professionnels en langage naturel, gérez vos
          clients et votre catalogue — le tout dans un espace isolé et sécurisé
          pour chaque entreprise.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            href="/register"
            className="rounded-lg bg-slate-900 px-6 py-3 font-medium text-white transition hover:bg-slate-700"
          >
            Créer un compte
          </Link>
          <DemoButton />
        </div>

        <p className="mt-4 text-sm text-slate-500">
          Déjà client ?{" "}
          <Link href="/login" className="font-medium text-slate-900 underline">
            Se connecter
          </Link>
        </p>

        <div className="mt-16 grid gap-6 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <FileText className="h-6 w-6 text-amber-500" />
            <h2 className="mt-3 font-semibold text-slate-900">Devis IA</h2>
            <p className="mt-1 text-sm text-slate-600">
              Décrivez la prestation, l&apos;IA structure le devis avec ses
              lignes et TVA.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <Users className="h-6 w-6 text-amber-500" />
            <h2 className="mt-3 font-semibold text-slate-900">Clients & Catalogue</h2>
            <p className="mt-1 text-sm text-slate-600">
              Base clients et catalogue de prestations propres à chaque
              organisation.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <ShieldCheck className="h-6 w-6 text-amber-500" />
            <h2 className="mt-3 font-semibold text-slate-900">Multi-Tenant</h2>
            <p className="mt-1 text-sm text-slate-600">
              Isolation stricte des données par organisation, rôles et
              permissions.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}