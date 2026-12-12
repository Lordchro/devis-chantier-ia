# Devis & Interventions IA — Micro-SaaS Multi-Tenant

SaaS de gestion de devis et d'interventions pour artisans (VRD / travaux), avec
**génération de devis par IA en langage naturel**, **isolation multi-tenant
stricte par organisation** et **couche d'abonnement Stripe (Plans FREE / PRO)**.

> 🎯 **Portfolio** : cliquez sur **« Essayer la Démo en 1 clic »** — une
> organisation de démonstration complète (clients, catalogue VRD, devis) est
> créée et connectée instantanément, sans inscription ni clé API.

## ✨ Fonctionnalités clés

- **Devis IA « Note Terrain → Devis Chiffré »** : décrivez la prestation en
  langage naturel (« chez M. Weber, poser 25 m² de pavés… »), le LLM
  (structured outputs, mode `json_schema` strict) structure le devis :
  client détecté, lignes appariées au catalogue, quantités, TVA, lignes à
  vérifier. Fallback automatique en analyse déterministe si le serveur LLM
  est indisponible (démo hébergée 100 % fonctionnelle).
- **CRUD métier** : clients, catalogue de prestations, devis manuels ou IA,
  workflow de statuts linéaire (Brouillon → Envoyé → Accepté → En cours →
  Terminé), export **PDF** A4 paginé.
- **Multi-tenant** : chaque organisation ne voit que ses données ; le rôle
  est rechargé depuis la DB à chaque requête ; les références de devis sont
  uniques par organisation.
- **Couche SaaS (Jalon 5)** :
  - Plans **FREE** (5 devis IA/mois) et **PRO** (29 €/mois, illimité) —
    quota appliqué côté serveur (HTTP 403 explicite), compteur dans la
    sidebar.
  - **Stripe Checkout & Webhooks** (`checkout.session.completed`,
    `customer.subscription.updated/deleted`) avec bascule propre en
    **mode simulation** si aucune clé Stripe n'est configurée.
  - Bouton **« Simuler le passage en Pro (Démo Portfolio) »** : bascule
    instantanée FREE ⇄ PRO en base pour tester le quota.
  - **Mode Démo 1-clic** : org « Rheinland VRD & Travaux SAS » pré-peuplée
    (3 clients, 6 prestations VRD, 2 devis ACCEPTED/SENT), connexion auto
    en OWNER, idempotent.
- **KPI dashboard** : CA des devis acceptés, devis en attente, clients,
  utilisation du quota mensuel, raccourci « Nouveau devis IA ».

## 🏗️ Schéma d'architecture

```
                        ┌──────────────────────────────────────────────┐
   Navigateur           │  Next.js 16 (App Router, cacheComponents)    │
 ┌─────────────┐        │                                              │
 │ /           │  1 clic│  Pages (shell statique)                      │
 │ /login ─────┼───────►│   ├─ /dashboard          KPI + raccourcis   │
 └─────────────┘  POST  │   ├─ /dashboard/quotes   liste + détail     │
                       │   ├─ /dashboard/quotes/new  Assistant IA     │
                       │   ├─ /dashboard/clients · /catalog           │
                       │   └─ /dashboard/billing   Plans FREE/PRO     │
                       │                                              │
                       │  API Routes (requireTenant → 401/403)        │
                       │   ├─ /api/auth/{register,login,logout,demo}  │
                       │   ├─ /api/ai/parse-note ──► LLM local        │
                       │   │                       (ou simulation)    │
                       │   ├─ /api/quotes (quota FREE : 403)          │
                       │   ├─ /api/quotes/[id]/pdf (react-pdf)        │
                       │   ├─ /api/billing/checkout ─► Stripe         │
                       │   ├─ /api/billing/plan (toggle démo)         │
                       │   └─ /api/billing/webhook ◄── Stripe         │
                       └──────────────────┬───────────────────────────┘
                                          │ Prisma (organizationId
                                          │  sur CHAQUE requête)
                                  ┌───────▼────────┐
                                  │  PostgreSQL    │
                                  │  Users · Orgs  │
                                  │  Memberships   │
                                  │  Clients       │
                                  │  CatalogItems  │
                                  │  Quotes+Items  │
                                  └────────────────┘
```

## 🧰 Stack technique

| Couche | Technologie |
|---|---|
| Framework | Next.js 16 (App Router, TypeScript, Turbopack, cacheComponents) |
| UI | React 19, Tailwind CSS 4, lucide-react |
| ORM / DB | Prisma 6, PostgreSQL |
| Auth | `jose` (JWT HS256, cookie HTTP-only 7 j), scrypt natif Node |
| IA | API OpenAI-compatible (`llama-server`, structured outputs) + fallback simulation déterministe |
| PDF | `@react-pdf/renderer` |
| Paiement | `stripe` (Checkout + Webhooks signés) |
| Validation | Zod (schémas stricts) |

## 🔐 Isolation multi-tenant

- Cookie de session minimal (`userId`, `organizationId`) ; **le rôle et le
  plan sont toujours rechargés depuis la DB** (`getTenantContext()`).
- Toute route API passe par `requireTenant()` et filtre par
  `organizationId` ; une ressource d'une autre org renvoie **404** (aucune
  fuite d'existence).
- Le quota FREE et le plan Stripe sont vérifiés **côté serveur** uniquement —
  jamais de confiance au plan envoyé par le client.

## 🚀 Guide d'installation

```bash
# 1. Dépendances
npm install

# 2. Configuration
Copy-Item .env.example .env   # (ou cp .env.example .env sous bash)
# Renseigner DATABASE_URL (PostgreSQL) et AUTH_SECRET :
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Base de données
npx prisma migrate deploy     # applique les migrations (init + saas_billing)
npx prisma generate

# 4. Lancement
npm run dev                   # http://localhost:3000
```

### Options

- **IA locale** : lancez `llama-server` sur `LLM_BASE_URL` (ex.
  `http://localhost:8080/v1`) avec un modèle supportant les structured
  outputs ; sinon l'app bascule seule en simulation.
- **Stripe (facultatif)** : renseignez `STRIPE_SECRET_KEY`,
  `STRIPE_PRO_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` et `NEXT_PUBLIC_APP_URL`.
  En dev : `stripe listen --forward-to localhost:3000/api/billing/webhook`.
  Sans clés, le billing bascule en simulation (bouton de démo disponible).
- **Désactiver la démo en prod** : `DEMO_MODE_ENABLED=false`.

## 📁 Structure

```
src/
├─ app/
│  ├─ api/            # Route handlers (auth, ai, quotes, clients,
│  │                  #  catalog, billing, dashboard/stats, auth/demo)
│  ├─ dashboard/      # Espace protégé (layout tenant, KPI, pages métier)
│  ├─ login|register/ # Écrans d'authentification (+ bouton Démo)
│  └─ page.tsx        # Landing page (+ bouton Démo)
├─ components/        # DemoButton (client)
└─ lib/               # auth (JWT/scrypt), tenant, db, plan (quotas),
                     #  stripe, demo (seed idempotent), ai/, pdf/
prisma/schema.prisma  # 7 modèles, enums Plan/Role/QuoteStatus,
                      #  index organizationId partout
```

---

Détail des décisions techniques par jalon : voir [`HANDOFF.md`](./HANDOFF.md).