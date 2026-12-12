import ClientsManager from "./ClientsManager";

export default function ClientsPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Clients</h1>
      <p className="mt-1 text-slate-600">
        Gérez les clients et leurs adresses de chantier.
      </p>
      <div className="mt-6">
        <ClientsManager />
      </div>
    </div>
  );
}