"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";

/**
 * Bouton « Essayer la Démo en 1 clic » (Jalon 5).
 * POST /api/auth/demo : seed idempotent + session OWNER sur l'org de démo,
 * puis redirection /dashboard. Utilisé sur / et /login.
 */
export default function DemoButton({
  className = "rounded-lg border border-slate-300 bg-white px-6 py-3 font-medium text-slate-900 transition hover:bg-slate-100 disabled:opacity-50",
}: {
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startDemo() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Impossible de démarrer la démo");
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={startDemo}
        disabled={loading}
        className={`inline-flex items-center gap-2 ${className}`}
      >
        <Sparkles className="h-4 w-4 text-amber-500" />
        {loading ? "Préparation de la démo…" : "Essayer la Démo en 1 clic"}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}