"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  Package,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";

export type CatalogItemDTO = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  unit: string;
  unitPrice: number;
  vatRate: number;
  createdAt: string;
};

const UNITS = ["m²", "m³", "ml", "tonne", "h", "forfait", "u"] as const;

const EMPTY_FORM = {
  name: "",
  description: "",
  category: "",
  unit: "u" as (typeof UNITS)[number],
  unitPrice: "",
  vatRate: "20",
};

export default function CatalogManager() {
  const [items, setItems] = useState<CatalogItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const loadItems = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog");
      if (!res.ok) throw new Error("Chargement impossible");
      const data = await res.json();
      setItems(data.items ?? []);
    } catch {
      setError("Impossible de charger le catalogue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/catalog");
        if (!res.ok) throw new Error("Chargement impossible");
        const data = await res.json();
        setItems(data.items ?? []);
      } catch {
        setError("Impossible de charger le catalogue.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          description: form.description || undefined,
          category: form.category || undefined,
          unit: form.unit,
          unitPrice: Number(form.unitPrice.replace(",", ".")),
          vatRate: Number(form.vatRate.replace(",", ".")),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Création impossible");
      }
      setForm(EMPTY_FORM);
      setShowForm(false);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSaving(false);
    }
  }

  async function handleSeed() {
    setError(null);
    setSeeding(true);
    try {
      const res = await fetch("/api/catalog/seed", { method: "POST" });
      if (!res.ok) throw new Error("Seed impossible");
      await loadItems();
    } catch {
      setError("Impossible de charger le catalogue exemple.");
    } finally {
      setSeeding(false);
    }
  }

  async function handleDelete(item: CatalogItemDTO) {
    if (!window.confirm(`Supprimer « ${item.name} » du catalogue ?`)) return;
    setError(null);
    const res = await fetch(`/api/catalog/${item.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Suppression impossible");
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== item.id));
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none";
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => void handleSeed()}
          disabled={seeding}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
        >
          {seeding ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Charger un catalogue exemple (VRD / Travaux)
        </button>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
        >
          <Plus className="h-4 w-4" />
          Ajouter une prestation
        </button>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 bg-white p-5"
        >
          <h2 className="font-semibold text-slate-900">Nouvelle prestation</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Nom *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex. : Pavés autobloquants 15x15"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Détail de la prestation (fourniture, pose, préparation…)"
                rows={2}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Catégorie
              </label>
              <input
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value })
                }
                placeholder="Ex. : VRD, Électricité…"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Unité
              </label>
              <select
                value={form.unit}
                onChange={(e) =>
                  setForm({
                    ...form,
                    unit: e.target.value as (typeof UNITS)[number],
                  })
                }
                className={inputClass}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Prix unitaire HT (€) *
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={form.unitPrice}
                onChange={(e) =>
                  setForm({ ...form, unitPrice: e.target.value })
                }
                placeholder="Ex. : 32.50"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Taux TVA (%) *
              </label>
              <input
                required
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={form.vatRate}
                onChange={(e) =>
                  setForm({ ...form, vatRate: e.target.value })
                }
                className={inputClass}
              />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
            >
              Annuler
            </button>
          </div>
        </form>
      )}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Chargement…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Package className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-900">
            Catalogue vide
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Ajoutez des prestations ou chargez le catalogue exemple pour
            démarrer.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Prestation</th>
                <th className="px-4 py-3">Catégorie</th>
                <th className="px-4 py-3">Unité</th>
                <th className="px-4 py-3 text-right">Prix HT</th>
                <th className="px-4 py-3 text-right">TVA</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    {item.description && (
                      <p className="mt-0.5 max-w-md text-xs text-slate-500">
                        {item.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.category ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{item.unit}</td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900">
                    {euro.format(item.unitPrice)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {item.vatRate} %
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      title="Supprimer"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});