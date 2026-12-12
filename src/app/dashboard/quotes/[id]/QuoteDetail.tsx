"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Download,
  Loader2,
  PlayCircle,
  Send,
  Trash2,
} from "lucide-react";

export type QuoteDetailDTO = {
  id: string;
  reference: string;
  status: string;
  rawInput: string | null;
  totalHt: number;
  totalVat: number;
  totalTtc: number;
  createdAt: string;
  updatedAt: string;
  client: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
  };
  organization: { id: string; name: string; vatNumber: string | null };
  lineItems: {
    id: string;
    description: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    vatRate: number;
    needsReview: boolean;
  }[];
};

const WORKFLOW_STEPS: { status: string; label: string }[] = [
  { status: "DRAFT", label: "Brouillon" },
  { status: "SENT", label: "Envoyé" },
  { status: "ACCEPTED", label: "Accepté" },
  { status: "IN_PROGRESS", label: "En cours" },
  { status: "DONE", label: "Terminé" },
];

/** Action contextuelle pour faire avancer le workflow. */
const NEXT_ACTION: Record<
  string,
  { next: string; label: string; icon: typeof Send } | undefined
> = {
  DRAFT: { next: "SENT", label: "Marquer comme envoyé", icon: Send },
  SENT: { next: "ACCEPTED", label: "Valider l'acceptation", icon: CheckCircle2 },
  ACCEPTED: { next: "IN_PROGRESS", label: "Démarrer le chantier", icon: PlayCircle },
  IN_PROGRESS: { next: "DONE", label: "Clôturer l'intervention", icon: CheckCircle2 },
  DONE: undefined,
};

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

const numberFmt = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 2,
});

export default function QuoteDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [quote, setQuote] = useState<QuoteDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRawInput, setShowRawInput] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/quotes/${id}`);
        if (!res.ok) throw new Error();
        const data = await res.json();
        setQuote(data.quote);
      } catch {
        setError("Impossible de charger le devis.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const changeStatus = useCallback(
    async (status: string) => {
      setActionLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/quotes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Erreur inconnue");
        setQuote(data.quote);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur inconnue");
      } finally {
        setActionLoading(false);
      }
    },
    [id],
  );

  const deleteQuote = useCallback(async () => {
    if (!window.confirm("Supprimer ce devis (brouillon) ?")) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/quotes/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Erreur inconnue");
      }
      // Retour à la liste
      router.push("/dashboard/quotes");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
      setActionLoading(false);
    }
  }, [id, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Chargement…
      </div>
    );
  }

  if (error && !quote) {
    return (
      <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!quote) return null;

  const currentStepIndex = WORKFLOW_STEPS.findIndex((s) => s.status === quote.status);
  const progress = ((currentStepIndex + 1) / WORKFLOW_STEPS.length) * 100;
  const action = NEXT_ACTION[quote.status];
  const ActionIcon = action?.icon;

  return (
    <div className="space-y-6">
      {/* En-tête : retour + référence + PDF */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard/quotes"
            className="inline-flex items-center gap-1 text-sm text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour aux devis
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Devis {quote.reference}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {quote.client.name} — créé le{" "}
            {new Date(quote.createdAt).toLocaleDateString("fr-FR")}
          </p>
        </div>
        <a
          href={`/api/quotes/${quote.id}/pdf`}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
        >
          <Download className="h-4 w-4" />
          Télécharger le PDF
        </a>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Barre de progression du workflow */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold uppercase text-slate-500">
          Suivi du devis
        </h2>
        <div className="mt-4">
          <div className="h-2 w-full rounded-full bg-slate-100">
            <div
              className="h-2 rounded-full bg-slate-900 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <ol className="mt-3 grid grid-cols-5 gap-1 text-center">
            {WORKFLOW_STEPS.map((step, index) => {
              const reached = index <= currentStepIndex;
              return (
                <li
                  key={step.status}
                  className={`text-xs font-medium ${
                    reached ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  <span
                    className={`mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[10px] ${
                      reached
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {index + 1}
                  </span>
                  {step.label}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Boutons d'action contextuels */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {action && ActionIcon && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => changeStatus(action.next)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
            >
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ActionIcon className="h-4 w-4" />
              )}
              {action.label}
            </button>
          )}
          {quote.status === "DONE" && (
            <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Intervention clôturée.
            </p>
          )}
          {quote.status === "DRAFT" && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={deleteQuote}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Supprimer le brouillon
            </button>
          )}
        </div>
      </div>

      {/* Encadré client */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold uppercase text-slate-500">
          Client / Chantier
        </h2>
        <p className="mt-3 font-medium text-slate-900">{quote.client.name}</p>
        {quote.client.address && (
          <p className="mt-1 text-sm text-slate-600">{quote.client.address}</p>
        )}
        <div className="mt-2 flex flex-wrap gap-4 text-sm text-slate-600">
          {quote.client.phone && <span>Tél. : {quote.client.phone}</span>}
          {quote.client.email && <span>Email : {quote.client.email}</span>}
        </div>
      </div>

      {/* Note terrain brute (repliable) */}
      {quote.rawInput && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setShowRawInput((v) => !v)}
            className="flex w-full items-center justify-between px-6 py-4 text-left"
          >
            <span className="text-sm font-semibold uppercase text-slate-500">
              Note terrain brute d&apos;origine
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition ${
                showRawInput ? "rotate-180" : ""
              }`}
            />
          </button>
          {showRawInput && (
            <div className="border-t border-slate-100 px-6 py-4">
              <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
                {quote.rawInput}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Lignes du devis */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Désignation</th>
              <th className="px-4 py-3 text-right">Qté</th>
              <th className="px-4 py-3 text-center">Unité</th>
              <th className="px-4 py-3 text-right">P.U. HT</th>
              <th className="px-4 py-3 text-right">TVA</th>
              <th className="px-4 py-3 text-right">Total HT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {quote.lineItems.map((line) => (
              <tr key={line.id} className={line.needsReview ? "bg-orange-50" : ""}>
                <td className="px-4 py-3 text-slate-900">
                  {line.description}
                  {line.needsReview && (
                    <span className="ml-2 inline-flex rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700">
                      À vérifier
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right text-slate-600">
                  {numberFmt.format(line.quantity)}
                </td>
                <td className="px-4 py-3 text-center text-slate-600">{line.unit}</td>
                <td className="px-4 py-3 text-right text-slate-600">
                  {euro.format(line.unitPrice)}
                </td>
                <td className="px-4 py-3 text-right text-slate-600">
                  {numberFmt.format(line.vatRate)} %
                </td>
                <td className="px-4 py-3 text-right font-medium text-slate-900">
                  {euro.format(
                    Math.round(line.quantity * line.unitPrice * 100) / 100,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totaux */}
      <div className="ml-auto max-w-xs space-y-2 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex justify-between text-sm text-slate-600">
          <span>Total HT</span>
          <span>{euro.format(quote.totalHt)}</span>
        </div>
        <div className="flex justify-between text-sm text-slate-600">
          <span>Total TVA</span>
          <span>{euro.format(quote.totalVat)}</span>
        </div>
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
          <span>Total TTC</span>
          <span>{euro.format(quote.totalTtc)}</span>
        </div>
      </div>
    </div>
  );
}