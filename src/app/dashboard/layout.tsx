import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { Building2, LogOut, UserCircle2 } from "lucide-react";
import { getTenantContext } from "@/lib/tenant";
import { countQuotesThisMonth, FREE_QUOTE_LIMIT } from "@/lib/plan";
import SidebarNav from "./SidebarNav";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Propriétaire",
  MANAGER: "Gérant",
  FIELD_TECH: "Technicien",
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Le shell dynamique (session + tenant) est isolé derrière une frontière
  // Suspense pour rester compatible avec cacheComponents (Next 16).
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Chargement…</p>
        </div>
      }
    >
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}

async function DashboardShell({ children }: { children: React.ReactNode }) {
  // Route protégée par session : rendu dynamique (jamais prérendu au build).
  await connection();

  const tenant = await getTenantContext();

  // Layout protégé : aucune session valide → redirection login
  if (!tenant) {
    redirect("/login");
  }

  const quotesThisMonth = await countQuotesThisMonth(tenant.organizationId);
  const isPro = tenant.organization.plan === "PRO";

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Barre latérale de navigation (desktop) */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <Building2 className="h-6 w-6 text-amber-500" />
          <p className="truncate font-semibold text-slate-900">
            {tenant.organization.name}
          </p>
        </div>
        <SidebarNav />
        <div className="mt-auto border-t border-slate-200 p-4">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <UserCircle2 className="h-3.5 w-3.5" />
            {ROLE_LABELS[tenant.role] ?? tenant.role} · Plan{" "}
            {tenant.organization.plan}
          </p>
          {/* Compteur d'utilisation du plan (Jalon 5) */}
          {isPro ? (
            <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              Plan Pro — Illimité
            </p>
          ) : (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
              Devis ce mois : {quotesThisMonth} / {FREE_QUOTE_LIMIT} (Plan
              Gratuit)
            </p>
          )}
          <form
            action={async () => {
              "use server";
              const { destroySession } = await import("@/lib/auth");
              await destroySession();
              redirect("/login");
            }}
          >
            <button
              type="submit"
              className="mt-3 inline-flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" />
              Déconnexion
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre supérieure : navigation mobile + déconnexion desktop */}
        <header className="border-b border-slate-200 bg-white px-4 py-3 md:px-6">
          <div className="flex items-center justify-between gap-4">
            <SidebarNav horizontal />
            <div className="ml-auto flex items-center gap-4 text-sm md:hidden">
              <span className="hidden text-xs text-slate-500 sm:inline">
                {ROLE_LABELS[tenant.role] ?? tenant.role}
              </span>
              <form
                action={async () => {
                  "use server";
                  const { destroySession } = await import("@/lib/auth");
                  await destroySession();
                  redirect("/login");
                }}
              >
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 text-slate-500 transition hover:text-slate-900"
                >
                  <LogOut className="h-4 w-4" />
                  Déconnexion
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
          {children}
        </main>
      </div>
    </div>
  );
}