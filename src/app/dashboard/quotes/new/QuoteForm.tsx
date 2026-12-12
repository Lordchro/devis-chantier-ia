"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";

type ClientDTO = { id: string; name: string };
type CatalogDTO = {
  id: string;
  name: string;
  unit: string;
  unitPrice: number;
  vatRate: number;
};

type LineDraft = {
  key: number;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  vatRate: string;
  needsReview: boolean;
  reviewReason?: string;
};

type ExtractionMode = "local" | "simulation";

type ExtractedItemDTO = {
  catalogItemId: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  vatRate: number;
  needsReview: boolean;
  reason?: string;
};

let lineKey = 0;
const nextKey = () => ++lineKey;

const emptyLine = (): LineDraft => ({
  key: nextKey(),
  description: "",
  quantity: "1",
  unit: "u",
  unitPrice: "",
  vatRate: "20",
  needsReview: false,
});

const EXAMPLE_NOTE =
  "Chez M. Weber, 12 rue de la Gare. Remplacement de 15 m² de pavés autobloquants affaissés, ajout de 2 tonnes de gravier concassé, 6 heures de main-d'œuvre.";

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

export default function QuoteForm() {
  const router = useRouter();
  const [clients, setClients] = useState<ClientDTO[]>([]);
  const [catalog, setCatalog] = useState<CatalogDTO[]>([]);
  const [clientId, setClientId] = useState("");
  const [rawInput, setRawInput] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const [catalogPick, setCatalogPick] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // --- Assistant IA (Jalon 3) ---
  const [aiMode, setAiMode] = useState<ExtractionMode>("simulation");
  const [parsing, setParsing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotices, setAiNotices] = useState<string[]>([]);
  const [aiUsedMode, setAiUsedMode] = useState<ExtractionMode | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [clientsRes, catalogRes] = await Promise.all([
          fetch("/api/clients"),
          fetch("/api/catalog"),
        ]);
        if (!clientsRes.ok || !catalogRes.ok) throw new Error();
        const clientsData = await clientsRes.json();
        const catalogData = await catalogRes.json();
        setClients(clientsData.clients ?? []);
        setCatalog(catalogData.items ?? []);
      } catch {
        setError("Impossible de charger les données (clients / catalogue).");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Totaux calculés en direct (recalculés côté serveur à la création)
  const totals = lines.reduce(
    (acc, line) => {
      const ht = toNum(line.quantity) * toNum(line.unitPrice);
      const vat = (ht * toNum(line.vatRate)) / 100;
      return { ht: acc.ht + ht, vat: acc.vat + vat, ttc: acc.ttc + ht + vat };
    },
    { ht: 0, vat: 0, ttc: 0 },
  );

  function updateLine(key: number, patch: Partial<LineDraft>) {
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    );
  }

  function removeLine(key: number) {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }

  // --- Assistant IA : analyse de la note terrain via /api/ai/parse-note ---

  const normalizeName = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

  function findClientByName(name: string): ClientDTO | undefined {
    const target = normalizeName(name);
    if (target.length < 3) return undefined;
    return clients.find((client) => {
      const clientName = normalizeName(client.name);
      return (
        clientName.length >= 3 &&
        (clientName.includes(target) || target.includes(clientName))
      );
    });
  }

  async function handleAIParse() {
    setAiError(null);
    setAiNotices([]);
    setAiUsedMode(null);

    if (!rawInput.trim()) {
      setAiError("Saisissez d'abord une note terrain à analyser.");
      return;
    }

    setParsing(true);
    try {
      const res = await fetch("/api/ai/parse-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawInput, mode: aiMode }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error ?? "Analyse IA impossible");
      }

      const quote = data?.quote as {
        clientName: string | null;
        clientAddress: string | null;
        items: ExtractedItemDTO[];
      } | undefined;
      if (!quote) throw new Error("Réponse IA invalide");

      const notices: string[] = [];
      if (typeof data.warning === "string") notices.push(data.warning);
      setAiUsedMode(data.usedMode === "local" ? "local" : "simulation");

      // Sélection automatique du client s'il existe déjà
      if (quote.clientName) {
        const match = findClientByName(quote.clientName);
        if (match) {
          setClientId(match.id);
        } else {
          notices.push(
            `Client « ${quote.clientName} » non reconnu — créez-le rapidement depuis l'écran Clients pour rattacher ce devis.`,
          );
        }
      }

      // Pré-remplissage des lignes du devis
      if (quote.items.length > 0) {
        setLines(
          quote.items.map((item) => ({
            key: nextKey(),
            description: item.description,
            quantity: String(item.quantity),
            unit: item.unit,
            unitPrice: String(item.unitPrice),
            vatRate: String(item.vatRate),
            needsReview: item.needsReview,
            reviewReason: item.reason,
          })),
        );
      } else {
        notices.push("Aucune prestation détectée dans la note.");
      }

      setAiNotices(notices);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setParsing(false);
    }
  }

  function addFromCatalog() {
    const item = catalog.find((i) => i.id === catalogPick);
    if (!item) return;
    setLines((prev) => [
      ...prev,
      {
        key: nextKey(),
        description: item.name,
        quantity: "1",
        unit: item.unit,
        unitPrice: String(item.unitPrice),
        vatRate: String(item.vatRate),
        needsReview: false,
      },
    ]);
    setCatalogPick("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!clientId) {
      setError("Veuillez sélectionner un client.");
      return;
    }
    // Les lignes IA "À vérifier" (prix 0) sont conservées : elles seront
    // corrigées avant validation, mais le brouillon doit les contenir.
    const validLines = lines.filter(
      (l) => l.description.trim() && (l.needsReview || toNum(l.unitPrice) > 0),
    );
    if (validLines.length === 0) {
      setError("Ajoutez au moins une ligne valide (description + prix).");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          rawInput: rawInput || undefined,
          lineItems: validLines.map((l) => ({
            description: l.description.trim(),
            quantity: toNum(l.quantity),
            unit: l.unit,
            unitPrice: toNum(l.unitPrice),
            vatRate: toNum(l.vatRate),
            needsReview: l.needsReview,
          })),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Création du devis impossible");
      }
      router.push("/dashboard/quotes");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none";
  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* ---------- Assistant IA — Note Terrain (Jalon 3) ---------- */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            Assistant IA — Note Terrain
          </h2>
          <select
            value={aiMode}
            onChange={(e) => setAiMode(e.target.value as ExtractionMode)}
            className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="local">IA Locale (llama-server)</option>
            <option value="simulation">Mode Simulation</option>
          </select>
        </div>

        <textarea
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          rows={4}
          placeholder="Note vocale transcrite, note de chantier… Ex. : Chez M. Weber, 12 rue de la Gare. Remplacement de 15 m² de pavés autobloquants affaissés…"
          className="mt-3 w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
        />

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => setRawInput(EXAMPLE_NOTE)}
            className="rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-100"
          >
            Insérer un exemple terrain
          </button>
          <button
            type="button"
            onClick={handleAIParse}
            disabled={parsing || loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {parsing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {parsing ? "Analyse en cours…" : "Analyser et pré-remplir le devis"}
          </button>
          {aiUsedMode && (
            <span className="text-xs font-medium text-slate-500">
              Mode utilisé :{" "}
              {aiUsedMode === "local" ? "IA locale" : "simulation"}
            </span>
          )}
        </div>

        {aiError && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {aiError}
          </p>
        )}
        {aiNotices.length > 0 && (
          <div className="mt-3 space-y-1">
            {aiNotices.map((notice) => (
              <p
                key={notice}
                className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {notice}
              </p>
            ))}
          </div>
        )}

        <p className="mt-2 text-xs text-slate-400">
          Le catalogue et les clients de votre organisation sont transmis au
          moteur d&apos;extraction. Les lignes incertaines sont surlignées en
          orange (« À vérifier »).
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Client *
            </label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={inputClass}
            >
              <option value="">— Sélectionner un client —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {clients.length === 0 && !loading && (
              <p className="mt-1 text-xs text-amber-700">
                Aucun client :{" "}
                <Link href="/dashboard/clients" className="underline">
                  ajoutez-en un d&apos;abord
                </Link>
                .
              </p>
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700">
              Note terrain brute (optionnelle)
            </label>
            <textarea
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              rows={3}
              placeholder="Ex. : chantier avec accès difficile, prévoir évacuation gravats…"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-slate-400">
              Conservée telle quelle dans le devis (source de l&apos;Assistant
              IA ci-dessus).
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={catalogPick}
            onChange={(e) => setCatalogPick(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            <option value="">— Ajouter depuis le catalogue —</option>
            {catalog.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({euro.format(item.unitPrice)} / {item.unit})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={addFromCatalog}
            disabled={!catalogPick}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
          >
            Ajouter
          </button>
          <button
            type="button"
            onClick={() => setLines((prev) => [...prev, emptyLine()])}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
          >
            <Plus className="h-4 w-4" />
            Ligne en saisie libre
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {lines.map((line) => (
            <div
              key={line.key}
              className={`grid gap-2 rounded-lg border p-3 sm:grid-cols-12 ${
                line.needsReview
                  ? "border-orange-300 bg-orange-50"
                  : "border-slate-200"
              }`}
            >
              {line.needsReview && (
                <p className="sm:col-span-12 flex items-center gap-1.5 text-xs font-medium text-orange-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  À vérifier — {line.reviewReason ?? "prix ou quantité à confirmer"}
                </p>
              )}
              <input
                value={line.description}
                onChange={(e) =>
                  updateLine(line.key, { description: e.target.value })
                }
                placeholder="Description de la prestation"
                className="sm:col-span-5 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={line.quantity}
                onChange={(e) =>
                  updateLine(line.key, { quantity: e.target.value })
                }
                placeholder="Qté"
                title="Quantité"
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <input
                value={line.unit}
                onChange={(e) => updateLine(line.key, { unit: e.target.value })}
                placeholder="Unité"
                title="Unité (m², m³, ml, h…)"
                className="sm:col-span-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={line.unitPrice}
                onChange={(e) =>
                  updateLine(line.key, { unitPrice: e.target.value })
                }
                placeholder="Prix HT"
                title="Prix unitaire HT (€)"
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={line.vatRate}
                onChange={(e) =>
                  updateLine(line.key, { vatRate: e.target.value })
                }
                placeholder="TVA %"
                title="Taux de TVA (%)"
                className="sm:col-span-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => removeLine(line.key)}
                title="Supprimer la ligne"
                className="sm:col-span-1 inline-flex items-center justify-center rounded-lg px-2 py-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col items-end gap-1 text-sm">
          <p className="text-slate-600">
            Total HT :{" "}
            <span className="font-medium text-slate-900">
              {euro.format(totals.ht)}
            </span>
          </p>
          <p className="text-slate-600">
            TVA :{" "}
            <span className="font-medium text-slate-900">
              {euro.format(totals.vat)}
            </span>
          </p>
          <p className="text-slate-600">
            Total TTC :{" "}
            <span className="text-base font-semibold text-slate-900">
              {euro.format(totals.ttc)}
            </span>
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || loading}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {saving ? "Création…" : "Créer le devis"}
        </button>
        <Link
          href="/dashboard/quotes"
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Annuler
        </Link>
      </div>
    </form>
  );
}

const toNum = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};