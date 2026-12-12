import CatalogManager from "./CatalogManager";

export default function CatalogPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Catalogue</h1>
      <p className="mt-1 text-slate-600">
        Gérez vos prestations et matériaux (prix unitaires HT et taux de TVA).
      </p>
      <div className="mt-6">
        <CatalogManager />
      </div>
    </div>
  );
}