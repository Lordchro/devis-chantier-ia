# HANDOFF — Devis & Interventions IA

> Document de passation entre jalons. Dernière mise à jour : 12/12/2026.

## ✅ Jalon 1 — TERMINÉ (Architecture, Base de données, Auth multi-tenant)

### Livrables

| Élément | Fichier | Statut |
|---|---|---|
| App Next.js 16 (App Router, TS, Tailwind 4, ESLint, `src/`) | `src/` | ✅ |
| Schéma Prisma multi-tenant (7 modèles, enums, index `organizationId`) | `prisma/schema.prisma` | ✅ validé (`prisma validate`) |
| Variables d'environnement documentées | `.env.example`, `.env` (gitignoré) | ✅ |
| Singleton client Prisma | `src/lib/db.ts` | ✅ |
| Auth : scrypt + JWT `jose` en cookie HTTP-only (7 j, sameSite=lax, secure en prod) | `src/lib/auth.ts` | ✅ |
| Contexte tenant : `getTenantContext()` + `requireTenant(roles?)` (401/403) | `src/lib/tenant.ts` | ✅ |
| API `POST /api/auth/register` (user + org + membership OWNER, transactionnel, slug unique) | `src/app/api/auth/register/route.ts` | ✅ |
| API `POST /api/auth/login` / `POST /api/auth/logout` | `src/app/api/auth/*/route.ts` | ✅ |
| Page d'accueil + bouton « Mode Démo » (désactivé → Jalon 5) | `src/app/page.tsx` | ✅ |
| Écrans `/login` et `/register` (formulaires client, erreurs API affichées) | `src/app/login|register/page.tsx` | ✅ |
| Layout protégé `/dashboard` (redirect `/login` sans session, affiche org + rôle + plan) | `src/app/dashboard/layout.tsx` | ✅ |
| Vérifications : `prisma validate` ✅, `tsc --noEmit` ✅, `npm run lint` ✅, `npm run build` ✅ | — | ✅ |

### Décisions techniques & hypothèses

- **Prisma épinglé en `^6`** : la CLI 8 (RC) a un CLI radicalement différent (`prisma orm init`, plus de `--datasource-provider`) ; la 6 stable est plus sûre pour ce projet. Ne pas migrer sans adapter.
- **Hash mot de passe** : `crypto.scrypt` natif Node (format `salt:hash`, comparaison `timingSafeEqual`) — aucune dépendance bcrypt ajoutée.
- **Session** : payload JWT minimal (`userId`, `organizationId`). Le **rôle est toujours rechargé depuis la DB** dans `getTenantContext()`, jamais depuis le cookie.
- **Next 16 / cacheComponents** : `export const dynamic` est incompatible ; le layout `/dashboard` utilise `await connection()` **à l'intérieur d'un `<Suspense>`** (shell `DashboardShell`). Ce pattern doit être reproduit pour toute future route accédant à `cookies()`/DB.
- **`prisma.config.ts` supprimé** : artefact incompatible Prisma 6 ; le `.env` est chargé nativement par la CLI 6.
- **Plan d'organisation** : défaut `FREE` à l'inscription (aucun billing au Jalon 1).

### Prérequis restants (côté opérateur)

- Un PostgreSQL local (ou distant) + `npx prisma migrate dev --name init` — **aucune migration n'a encore été générée** (pas de DB disponible dans l'environnement de dev).
- `AUTH_SECRET` de production à générer (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

---

## ✅ Jalon 2 — TERMINÉ (CRUD Clients, Catalogue et Devis)

### Livrables

| Élément | Fichier | Statut |
|---|---|---|
| Sidebar de navigation (Tableau de bord, Devis & Interventions, Clients, Catalogue) — état actif via `usePathname`, version desktop + barre horizontale mobile | `src/app/dashboard/SidebarNav.tsx`, `src/app/dashboard/layout.tsx` | ✅ |
| API Clients : `GET /api/clients` (avec `?q=` recherche), `POST /api/clients`, `DELETE /api/clients/[id]` (409 si le client a des devis) | `src/app/api/clients/route.ts`, `src/app/api/clients/[id]/route.ts` | ✅ |
| Écran Clients : ajout (nom, adresse chantier, téléphone, email), recherche, suppression bloquée si devis | `src/app/dashboard/clients/page.tsx`, `ClientsManager.tsx` | ✅ |
| API Catalogue : `GET/POST /api/catalog`, `DELETE /api/catalog/[id]`, `POST /api/catalog/seed` (6 prestations VRD/travaux, idempotent par nom) | `src/app/api/catalog/route.ts`, `[id]/route.ts`, `seed/route.ts` | ✅ |
| Écran Catalogue : prestations (nom, description, catégorie, unité `m²/m³/ml/tonne/h/forfait/u`, prix HT, TVA %) + bouton « Charger un catalogue exemple (VRD / Travaux) » | `src/app/dashboard/catalog/page.tsx`, `CatalogManager.tsx` | ✅ |
| API Devis : `GET/POST /api/quotes` — référence `DEV-{année}-{NNN}` unique **par organisation**, totaux `totalHt/totalVat/totalTtc` recalculés côté serveur en `Prisma.Decimal` (2 décimales, ROUND_HALF_UP) | `src/app/api/quotes/route.ts` | ✅ |
| Écran liste des devis (référence, client, date, TTC, badge statut) | `src/app/dashboard/quotes/page.tsx`, `QuotesList.tsx` | ✅ |
| Écran création manuelle : sélection client, note terrain `rawInput`, lignes depuis catalogue ou saisie libre, totaux HT/TVA/TTC en direct | `src/app/dashboard/quotes/new/page.tsx`, `QuoteForm.tsx` | ✅ |
| Schéma : `Quote.reference` passée de `@unique` global à `@@unique([organizationId, reference])` | `prisma/schema.prisma` | ✅ `prisma validate` + `generate` |
| Vérifications : `tsc --noEmit` ✅, `npm run lint` ✅, `npm run build` ✅ | — | ✅ |

### Décisions techniques & hypothèses (Jalon 2)

- **Isolation tenant** : chaque handler commence par `requireTenant()` (qui appelle `getTenantContext()`) ; toutes les requêtes `findMany` filtrent par `organizationId`, et les accès par `id` utilisent `findFirst({ where: { id, organizationId } })` → une ressource d'une autre org renvoie **404** (pas de fuite d'existence).
- **Rôles** : pour l'instant `requireTenant()` sans restriction de rôle (tout membre authentifié peut lire/écrire). À affiner au Jalon 3 si besoin (`requireTenant(["OWNER","MANAGER"])` pour les écritures).
- **Référence devis** : `DEV-2026-001` = compteur par organisation et par année (count des refs `DEV-{année}-` + retry anti-collision, filet de sécurité suffixe base36). La contrainte d'unicité est maintenant `@@unique([organizationId, reference])` → **la migration existante (ou l'init) doit refléter ce changement**.
- **Totaux** : toujours recalculés côté serveur à partir des `lineItems` reçus (le calcul client n'est qu'affichage). `Prisma.Decimal` + arrondi 2 décimales par ligne puis au total.
- **Sérialisation Decimal** : toutes les routes JSON convertissent les `Decimal` en `Number(...)` avant réponse (piège : `Decimal` non sérialisable en JSON propre).
- **Next 16 / cacheComponents** : le layout `/dashboard` conserve `await connection()` dans un `<Suspense>` ; les pages métier sont des shells statiques + données chargées côté client via `fetch` vers les routes API (`ƒ` dynamiques au build).
- **Lint** : la règle `react-hooks/set-state-in-effect` interdit d'appeler (même indirectement) une fonction qui fait un `setState` synchrone dans un `useEffect` → le chargement initial est un IIFE async inline dans l'effet.
- **Suppression client** : bloquée côté API (409) et côté UI (bouton désactivé) si `quotesCount > 0` (contrainte `onDelete: Restrict` côté DB en renfort).

### Prérequis restants (côté opérateur)

- `npx prisma migrate dev --name init` (ou une migration incrémentale) — le changement de contrainte unique sur `Quote.reference` doit être appliqué.

---

## ✅ Jalon 3 — TERMINÉ (Pipeline IA « Note Terrain → Devis Chiffré », Structured Outputs)

### Livrables

| Élément | Fichier | Statut |
|---|---|---|
| Schéma Zod **strict** `ExtractedQuoteSchema` / `ExtractedLineSchema` (`clientName`, `clientAddress`, `items[{ catalogItemId, description, quantity, unit, unitPrice, vatRate, needsReview, reason? }]`) | `src/lib/ai/quote-extractor.ts` | ✅ |
| JSON Schema strict `EXTRACTED_QUOTE_JSON_SCHEMA` pour `response_format: { type: "json_schema", strict: true }` (toutes propriétés requises, `additionalProperties: false`, nullabilité via `anyOf`) | `src/lib/ai/quote-extractor.ts` | ✅ |
| Moteur `extractQuoteFromNote(rawInput, catalog, clients, { mode? })` — mode **local** (`${LLM_BASE_URL}/chat/completions`, fallback `json_object`, timeout 120 s) + mode **simulation** déterministe + fallback auto local→simulation | `src/lib/ai/quote-extractor.ts` | ✅ testé (script jeton : quantités 15/2/6, client résolu, ligne hors catalogue `needsReview`) |
| API `POST /api/ai/parse-note` — protégée par `requireTenant()`/`getTenantContext()`, charge **uniquement** les `CatalogItem`/`Client` de l'org, renvoie `{ quote, usedMode, warning? }` | `src/app/api/ai/parse-note/route.ts` | ✅ (`ƒ` dynamique au build) |
| Panneau **« Assistant IA — Note Terrain »** sur `/dashboard/quotes/new` : zone `rawInput`, bouton « Insérer un exemple terrain », sélecteur IA Locale / Simulation, bouton « Analyser et pré-remplir le devis », sélection auto du client (alerte si inconnu), surlignage orange des lignes `needsReview` + badge « À vérifier » | `src/app/dashboard/quotes/new/QuoteForm.tsx`, `page.tsx` | ✅ |
| Création de devis : les lignes IA `needsReview` à prix 0 sont désormais conservées à la soumission (`needsReview` transmis au `POST /api/quotes`) | `src/app/dashboard/quotes/new/QuoteForm.tsx` | ✅ |
| Variables d'env documentées (`LLM_BASE_URL`, `LLM_MODEL` (nouveau, défaut `local-model`), `LLM_MODE`) | `.env.example` | ✅ |
| Vérifications : `tsc --noEmit` ✅, `npm run lint` ✅ (0 warning), `npm run build` ✅ | — | ✅ |

### Architecture du pipeline IA

```
Note terrain (textarea)              ┌─ LLM_MODE=local ────────────────────────────────────┐
/dashboard/quotes/new ─POST /api/ai/parse-note─► requireTenant() (getTenantContext)        │
  (Assistant IA)      { rawInput, mode? }       │                                          │
        ▲                                       ▼  CatalogItem + Client de l'org SEULS     │
        │ { quote, usedMode, warning? }   extractQuoteFromNote()                           │
        │                                       │                                          │
        │                     ┌─────────────────┴──────────────────┐                      │
        │                     ▼                                    ▼                      │
        │        llama-server (/chat/completions)      simulateExtraction()               │
        │        1) json_schema strict                 (mots-clés catalogue, quantités,   │
        │        2) fallback json_object + Zod          regex client/adresse, verbes      │
        │        3) échec → simulation + warning)       d'action)                         │
        └─────────────────────────────────────────────────────────────────────────────────┘
```

### Décisions techniques & hypothèses (Jalon 3)

- **Moteur découplé de Prisma** : `extractQuoteFromNote` reçoit des DTO `{ id, name, unit, unitPrice: number, vatRate: number }` (Decimal déjà converti par la route) → testable isolément, zéro dépendance DB.
- **Structured Outputs** : 1er appel avec `response_format: { type: "json_schema", json_schema: { strict: true } }` ; si le serveur répond 400/404/422 → 2e appel en `json_object` avec consigne renforcée ; parsing défensif (fences ```json retirées, `reason: null` normalisé en absent) puis `ExtractedQuoteSchema.parse` (strict : clés inconnues rejetées).
- **Fallback garanti** : toute erreur du mode local (serveur KO, JSON invalide, schéma non respecté, `LLM_BASE_URL` absent) → analyse déterministe + `usedMode: "simulation"` + `warning` affiché dans l'UI. La démo hébergée reste 100 % fonctionnelle sans `llama-server`.
- **Simulation déterministe** : normalisation NFD (accents, `²`→`2`), segmentation par `[,;.\n]`, correspondance catalogue par score de tokens significatifs (seuil ≥ 0,5), quantité = nombre suivi de l'unité catalogue (synonymes m2/tonnes/heures…) sinon 1er nombre du segment, détection client (`chez M. X`) et adresse (`12 rue …`) par regex, prestation hors catalogue (verbe d'action) → ligne `needsReview: true, unitPrice: 0`.
- **Isolation tenant** : la route ne charge que le catalogue/clients de `organizationId` ; le prompt système ne contient que ces données. Le `catalogItemId` renvoyé par l'IA n'est pas fait confiance aveuglément (prix/TVA/totaux recalculés côté serveur au `POST /api/quotes`).
- **Appel LLM serveur uniquement** : jamais depuis le client (pas de fuite de `LLM_BASE_URL`).
- **UI** : le `rawInput` de l'Assistant IA est partagé avec le textarea « Note terrain brute » du devis (même state) ; sélection auto du client par comparaison normalisée (insensible accents/casse, inclusion bidirectionnelle) ; en simulation, `resolveClientName` rattache déjà le nom détecté au client existant.

### Prérequis restants (côté opérateur)

- `llama-server` lancé sur `LLM_BASE_URL` (ex. `http://localhost:8080/v1`) avec un modèle compatible structured outputs ; sinon l'app bascule seule en simulation.
- `LLM_MODEL` à ajuster selon le modèle chargé (défaut `local-model`).

---

## ✅ Jalon 4 — TERMINÉ (Page de détail du devis, workflow de statuts, génération PDF)

### Livrables

| Élément | Fichier | Statut |
|---|---|---|
| Dépendance `@react-pdf/renderer` (v4.x) installée | `package.json` | ✅ |
| API `GET /api/quotes/[id]` — devis complet (Client, Organization `name`/`vatNumber`, LineItem triées), `Decimal → Number` via `serializeQuote()` | `src/app/api/quotes/[id]/route.ts` | ✅ (`ƒ` dynamique au build) |
| API `PATCH /api/quotes/[id]` — changement de statut (Zod `z.enum` + transitions linéaires validées serveur `ALLOWED_TRANSITIONS`, 409 sinon) ; édition `lineItems`/`rawInput` refusée (409) hors `DRAFT` ; si édition de lignes : `deleteMany` + recréation et totaux recalculés en `Prisma.Decimal` | `src/app/api/quotes/[id]/route.ts` | ✅ |
| API `DELETE /api/quotes/[id]` — suppression uniquement si `DRAFT` (409 sinon) | `src/app/api/quotes/[id]/route.ts` | ✅ |
| Template PDF `QuotePdf` (Document/Page A4) : en-tête org + `vatNumber` + référence + date d'émission + badge statut coloré, encadré client (nom, adresse chantier, tél, email), tableau des prestations (désignation, qté, unité, P.U. HT, TVA %, total ligne HT), récap Total HT / Total TVA / **Total TTC en gras**, mentions « Devis valable 30 jours », footer paginé (`pageNumber / totalPages`) | `src/lib/pdf/quote-pdf.tsx` | ✅ (smoke test Node : buffer 4 871 octets OK) |
| Route `GET /api/quotes/[id]/pdf` — isolation tenant (404 cross-org), DTO sérialisé (aucun `Decimal` dans le composant PDF), `renderToBuffer`, en-têtes `Content-Type: application/pdf` + `Content-Disposition: attachment; filename="Devis-<réf>.pdf"` + `Cache-Control: no-store` | `src/app/api/quotes/[id]/pdf/route.tsx` | ✅ (`ƒ` dynamique au build) |
| Liste des devis : référence cliquable (`Link` → `/dashboard/quotes/[id]`) + survol de ligne | `src/app/dashboard/quotes/QuotesList.tsx` | ✅ |
| Page de détail : barre de progression du workflow (Brouillon → Envoyé → Accepté → En cours → Terminé), boutons contextuels (« Marquer comme envoyé », « Valider l'acceptation », « Démarrer le chantier », « Clôturer l'intervention »), bouton « Supprimer le brouillon » (DRAFT), encadré client, note terrain brute `rawInput` repliable, tableau des lignes avec surlignage orange + badge « À vérifier » si `needsReview`, totaux HT/TVA/TTC, bouton principal **« Télécharger le PDF »** → `/api/quotes/[id]/pdf` | `src/app/dashboard/quotes/[id]/page.tsx`, `QuoteDetail.tsx` | ✅ |
| Vérifications : `tsc --noEmit` ✅, `npm run lint` ✅ (0 warning), `npm run build` ✅ | — | ✅ |

### Décisions techniques & hypothèses (Jalon 4)

- **Workflow linéaire strict** : `ALLOWED_TRANSITIONS` côté serveur (`DRAFT→SENT→ACCEPTED→IN_PROGRESS→DONE`, aucune sortie depuis `DONE`) ; toute transition non autorisée → **409** avec message explicite. L'UI ne propose que l'action « suivante » ; l'API refuse quand même tout saut (pas de confiance au client).
- **Édition conditionnelle** : `lineItems`/`rawInput` éditables uniquement en `DRAFT` (409 sinon). Édition des lignes = `deleteMany: {}` + `create` dans la même transaction `update`, totaux recalculés côté serveur (jamais depuis le client).
- **PDF sans `Font.register`** : la police standard `Helvetica` de `@react-pdf/renderer` couvre les caractères latins accentués et le `€` (encodage WinAnsi) — aucune fonte custom nécessaire pour l'instant ; ajouter `Font.register` seulement si une fonte marque est demandée.
- **`renderToBuffer`** (serveur Node) plutôt qu'un stream : buffer renvoyé dans une `Response` Web via `new Uint8Array(buffer)`. Route en **`.tsx`** (JSX requis). Le composant PDF est une fonction pure d'un DTO `{ reference, status, totaux, organization, client, lineItems[] }` — zéro dépendance Prisma ; total ligne HT recalculé dans la route.
- **Navigation** : `useRouter().push()` après suppression (le lint `@next/next/no-location-assign-relative-destination` interdit `window.location.href` pour les routes internes).
- **Isolation tenant** : `requireTenant()` + `findFirst({ where: { id, organizationId } })` sur GET/PATCH/DELETE/pdf — ressource cross-org → **404** (pas de fuite d'existence).
- **Pièges confirmés** : `Decimal → Number` avant JSON et avant DTO PDF ; `LineItem` sans `organizationId` (toujours passer par le `Quote`) ; pas d'`export const dynamic` (cacheComponents) ; chargement initial en IIFE async dans l'effet (lint `react-hooks/set-state-in-effect`).

### Prérequis restants (côté opérateur)

- Aucun nouveau prérequis : le Jalon 4 ne modifie pas le schéma Prisma (aucune migration supplémentaire).

---

## ✅ Jalon 5 — TERMINÉ (Couche SaaS : Stripe Free/Pro + Mode Démo 1-clic)

### Livrables

| Élément | Fichier | Statut |
|---|---|---|
| Schéma : `Organization.stripeCustomerId / stripeSubscriptionId / subscriptionStatus` (String?) + migration SQL `20261212193000_saas_billing` | `prisma/schema.prisma`, `prisma/migrations/` | ✅ `prisma validate` + `generate` |
| Règles plan : `FREE_QUOTE_LIMIT = 5`, `currentMonthStart()`, `countQuotesThisMonth(orgId)` | `src/lib/plan.ts` | ✅ |
| Quota FREE : `POST /api/quotes` renvoie **403** `"Limite de 5 devis/mois atteinte sur le plan Gratuit…"` (+ `code: "QUOTA_EXCEEDED"`) si ≥ 5 devis sur le mois calendaire ; plan relu via `getTenantContext()` | `src/app/api/quotes/route.ts` | ✅ |
| Compteur sidebar : `Devis ce mois : N / 5 (Plan Gratuit)` ou `Plan Pro — Illimité` (calculé serveur dans `DashboardShell`) | `src/app/dashboard/layout.tsx` | ✅ |
| Dépendance `stripe` installée ; client paresseux `getStripe()` (null si pas de clé) + `getAppUrl()` | `src/lib/stripe.ts` | ✅ |
| `POST /api/billing/checkout` : session Stripe `mode: subscription` (métadonnées `organizationId`, `client_reference_id`, customer réutilisé) ; **fallback simulation** → passage PRO direct si `STRIPE_SECRET_KEY`/`STRIPE_PRO_PRICE_ID` absents | `src/app/api/billing/checkout/route.ts` | ✅ (`ƒ`) |
| `POST /api/billing/plan` : bascule instantanée FREE ⇄ PRO en base (« Simuler le passage en Pro (Démo Portfolio) ») | `src/app/api/billing/plan/route.ts` | ✅ (`ƒ`) |
| `POST /api/billing/webhook` : body brut (`request.text()`), `stripe.webhooks.constructEvent`, événements `checkout.session.completed` (→ PRO), `customer.subscription.updated` / `.deleted` (→ FREE si inactif) ; 503 si Stripe non configuré, 400 si signature KO | `src/app/api/billing/webhook/route.ts` | ✅ (`ƒ`) |
| Page **Abonnement** : comparatif FREE (5 devis IA/mois, catalogue & clients illimités, export PDF) vs PRO 29 €/mois (illimité, multi-utilisateurs, support prioritaire), bouton Stripe + bouton simulation ; lien « Abonnement » dans la sidebar | `src/app/dashboard/billing/page.tsx` (Suspense + `connection()`), `BillingClient.tsx`, `SidebarNav.tsx` | ✅ |
| Mode Démo : `seedDemoOrganization()` idempotent (org `Rheinland VRD & Travaux SAS` / `demo-rheinland-vrd`, user `demo@rheinland-vrd.fr` mot de passe aléatoire, membership OWNER, 3 clients, 6 prestations VRD, 2 devis `DEV-{année}-001` ACCEPTED + `-002` SENT — seedés seulement si absents, plan conservé) | `src/lib/demo.ts` | ✅ |
| `POST /api/auth/demo` : seed + `createSession` + redirect `/dashboard` côté client ; flag `DEMO_MODE_ENABLED=false` pour désactiver (403) | `src/app/api/auth/demo/route.ts` | ✅ (`ƒ`) |
| Bouton **« Essayer la Démo en 1 clic »** activé sur `/` et `/login` (composant client réutilisable) | `src/components/DemoButton.tsx`, `src/app/page.tsx`, `src/app/login/page.tsx` | ✅ |
| KPI dashboard : CA devis acceptés (TTC + HT, count), devis en attente (SENT), clients, utilisation du quota, raccourci « Nouveau devis IA » — API `GET /api/dashboard/stats` + shell statique + fetch client | `src/app/api/dashboard/stats/route.ts`, `src/app/dashboard/DashboardStats.tsx`, `page.tsx` | ✅ |
| Env documentées : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRO_PRICE_ID`, `NEXT_PUBLIC_APP_URL`, `DEMO_MODE_ENABLED` | `.env.example` | ✅ |
| README portfolio complet (présentation, schéma ASCII, stack, features, installation) | `README.md` | ✅ |
| Vérifications : `tsc --noEmit` ✅, `npm run lint` ✅ (0 erreur), `npm run build` ✅ (29 routes) | — | ✅ |

### Décisions techniques & hypothèses (Jalon 5)

- **Quota serveur uniquement** : le plan vient de `getTenantContext()` (DB), jamais du client. Le compteur « mois calendaire » = `createdAt >= premier instant du mois` (heure locale serveur). Erreur 403 avec le message exact demandé + `code: "QUOTA_EXCEEDED"`.
- **Stripe en mode dégradable** : `getStripe()` retourne `null` sans clé ; `POST /api/billing/checkout` bascule alors en simulation (update plan PRO direct + message). Le webhook répond 503 si non configuré. **Pas d'export `runtime = "nodejs"`** : Cache Components (Next 16) l'interdit — Node.js est le runtime par défaut (vérifié dans `node_modules/next/dist/docs`).
- **Webhook idempotent** : les mises à jour de plan sont des `update` simples (rejeu sans effet) ; rattachement org via `metadata.organizationId` (prioritaire) puis `client_reference_id`. `stripeCustomerId`/`stripeSubscriptionId` renseignés depuis la session/l'abonnement quand ce sont des strings.
- **Bascule démo FREE ⇄ PRO** : route dédiée `POST /api/billing/plan` (pas de body) — permet de tester le quota 403 sans Stripe. Le seed démo **préserve le plan existant** (upsert `update: {}`) pour que la bascule persiste entre les clics.
- **Sécurité démo** : org isolée par slug, mot de passe `randomBytes(24)` jamais exposé, aucune donnée d'autres orgs touchée (seed conditionnel par counts), flag `DEMO_MODE_ENABLED`.
- **KPI** : « devis en attente » = statut `SENT` ; CA = `_sum(totalTtc)` des `ACCEPTED` (+ HT et count). `Decimal → Number` avant JSON (convention Jalons 2-4).
- **Patterns Next 16 conservés** : page `/dashboard/billing` en shell `<Suspense>` + `await connection()` + `getTenantContext()` (comme le layout) ; KPI en shell statique + fetch client (IIFE async dans l'effet, règle `react-hooks/set-state-in-effect`).
- **`window.location.href`** utilisé uniquement pour la redirection **externe** vers Stripe Checkout (la règle lint n'interdit que les destinations internes relatives).

### Prérequis restants (côté opérateur)

- `npx prisma migrate deploy` pour appliquer la migration `saas_billing` (colonnes Stripe) — SQL fournie dans `prisma/migrations/20261212193000_saas_billing/`.
- `npx prisma generate` si le client Prisma n'a pas été régénéré (la DLL peut être verrouillée par un `next dev` ouvert).
- Stripe (facultatif) : produit récurrent 29 €/mois → `STRIPE_PRO_PRICE_ID`, puis `stripe listen --forward-to localhost:3000/api/billing/webhook` → `STRIPE_WEBHOOK_SECRET`.

---

> **Projet complet — Jalons 1 à 5 terminés.** Ce document conserve l'historique des décisions techniques de chaque jalon ; le README tient la documentation utilisateur/portfolio.