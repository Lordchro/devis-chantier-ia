"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Search, Trash2, Users } from "lucide-react";

type Client = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  quotesCount: number;
};

const EMPTY_FORM = { name: "", address: "", phone: "", email: "" };

export default function ClientsManager() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadClients = useCallback(async (q: string) => {
    try {
      const res = await fetch(
        `/api/clients${q ? `?q=${encodeURIComponent(q)}` : ""}`,
      );
      if (!res.ok) throw new Error("Chargement impossible");
      const data = await res.json();
      setClients(data.clients ?? []);
    } catch {
      setError("Impossible de charger les clients.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/clients");
        if (!res.ok) throw new Error("Chargement impossible");
        const data = await res.json();
        setClients(data.clients ?? []);
      } catch {
        setError("Impossible de charger les clients.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    await loadClients(search.trim());
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          address: form.address || undefined,
          phone: form.phone || undefined,
          email: form.email || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Création impossible");
      }
      setForm(EMPTY_FORM);
      setShowForm(false);
      await loadClients(search.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(client: Client) {
    if (
      !window.confirm(
        `Supprimer le client « ${client.name} » ? Cette action est irréversible.`,
      )
    ) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/clients/${client.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Suppression impossible");
      return;
    }
    setClients((prev) => prev.filter((c) => c.id !== client.id));
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none";
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={handleSearch} className="flex flex-1 gap-2">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un client…"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Rechercher
          </button>
        </form>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
        >
          <Plus className="h-4 w-4" />
          Ajouter un client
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
          <h2 className="font-semibold text-slate-900">Nouveau client</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Nom du client *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex. : Entreprise Dupont"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Adresse du chantier
              </label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Ex. : 12 rue des Lilas, 75011 Paris"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Téléphone
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Ex. : 06 12 34 56 78"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Ex. : contact@dupont.fr"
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
      ) : clients.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-900">Aucun client</p>
          <p className="mt-1 text-sm text-slate-500">
            Ajoutez un premier client pour pouvoir créer des devis.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Nom</th>
                <th className="px-4 py-3">Adresse chantier</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Devis</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((client) => (
                <tr key={client.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {client.name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {client.address ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {client.phone ?? "—"}
                    {client.email && (
                      <span className="block text-xs text-slate-400">
                        {client.email}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {client.quotesCount}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(client)}
                      disabled={client.quotesCount > 0}
                      title={
                        client.quotesCount > 0
                          ? "Suppression bloquée : le client a des devis"
                          : "Supprimer"
                      }
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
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