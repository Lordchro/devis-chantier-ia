import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getTenantContext } from "@/lib/tenant";
import BillingClient from "./BillingClient";

export default function BillingPage() {
  // Même pattern que le layout /dashboard : shell statique + partie
  // dynamique (session/tenant) isolée derrière <Suspense> (cacheComponents).
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16">
          <p className="text-sm text-slate-500">Chargement…</p>
        </div>
      }
    >
      <BillingShell />
    </Suspense>
  );
}

async function BillingShell() {
  await connection();
  const tenant = await getTenantContext();
  if (!tenant) redirect("/login");
  return <BillingClient plan={tenant.organization.plan} />;
}