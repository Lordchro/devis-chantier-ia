import QuotesList from "./QuotesList";

export default function QuotesPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">
        Devis & Interventions
      </h1>
      <p className="mt-1 text-slate-600">
        Suivi des devis de votre organisation.
      </p>
      <div className="mt-6">
        <QuotesList />
      </div>
    </div>
  );
}