import QuoteForm from "./QuoteForm";

export default function NewQuotePage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Nouveau devis</h1>
      <p className="mt-1 text-slate-600">
        Création manuelle ou via l&apos;Assistant IA : analysez une note
        terrain pour pré-remplir le devis, puis ajustez les lignes.
      </p>
      <div className="mt-6">
        <QuoteForm />
      </div>
    </div>
  );
}