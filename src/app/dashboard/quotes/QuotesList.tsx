"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Loader2, Plus } from "lucide-react";

type QuoteDTO = {
  id: string;
  reference: string;
  status: string;
  totalHt: number;
  totalVat: number;
  totalTtc: number;
  createdAt: string;
  client: { id: string; name: string };
  lineItemsCount: number;
};

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  SENT: "bg-blue-100 text-blue-700",
  ACCEPTED: "bg-emerald-100 text-emerald-700",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  DONE: "bg-violet-100 text-violet-700",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Brouillon",
  SENT: "Envoyé",
  ACCEPTED: "Accepté",
  IN_PROGRESS: "En cours",
  DONE: "Terminé",
};

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

export default function QuotesList() {
  const [quotes, setQuotes] = useState<QuoteDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/quotes");
        if (!res.ok) throw new Error();
        const data = await res.json();
        setQuotes(data.quotes ?? []);
      } catch {
        setError("Impossible de charger les devis.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Chargement…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link
          href="/dashboard/quotes/new"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
        >
          <Plus className="h-4 w-4" />
          Nouveau devis
        </Link>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {quotes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-900">Aucun devis</p>
          <p className="mt-1 text-sm text-slate-500">
            Créez un premier devis manuel ou attendez la génération par
            l&apos;Agent IA (Jalon 3).
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Référence</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Montant TTC</th>
                <th className="px-4 py-3 text-center">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quotes.map((quote) => (
                <tr key={quote.id} className="cursor-pointer transition hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <Link
                      href={`/dashboard/quotes/${quote.id}`}
                      className="text-slate-900 transition hover:text-slate-600 hover:underline"
                    >
                      {quote.reference}
                    </Link>
                    <span className="block text-xs font-normal text-slate-400">
                      {quote.lineItemsCount} ligne
                      {quote.lineItemsCount > 1 ? "s" : ""}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {quote.client.name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {new Date(quote.createdAt).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900">
                    {euro.format(quote.totalTtc)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                        STATUS_STYLES[quote.status] ??
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {STATUS_LABELS[quote.status] ?? quote.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}