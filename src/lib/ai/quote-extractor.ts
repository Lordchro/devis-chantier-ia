import { z } from "zod";

// ---------------------------------------------------------------------------
// Types d'entrée (DTO normalisés — indépendants de Prisma, Decimal → number)
// ---------------------------------------------------------------------------

export type CatalogItemForAI = {
  id: string;
  name: string;
  description?: string | null;
  unit: string;
  unitPrice: number;
  vatRate: number;
};

export type ClientForAI = {
  id: string;
  name: string;
  address?: string | null;
};

export type ExtractionMode = "local" | "simulation";

// ---------------------------------------------------------------------------
// Schéma Zod STRICT de la sortie de l'IA
// ---------------------------------------------------------------------------

export const ExtractedLineSchema = z
  .object({
    catalogItemId: z.string().nullable(),
    description: z.string(),
    quantity: z.number(),
    unit: z.string(),
    unitPrice: z.number(),
    vatRate: z.number(),
    needsReview: z.boolean(),
    reason: z.string().optional(),
  })
  .strict();

export const ExtractedQuoteSchema = z
  .object({
    clientName: z.string().nullable(),
    clientAddress: z.string().nullable(),
    items: z.array(ExtractedLineSchema),
  })
  .strict();

export type ExtractedLine = z.infer<typeof ExtractedLineSchema>;
export type ExtractedQuote = z.infer<typeof ExtractedQuoteSchema>;

export type ExtractionResult = {
  quote: ExtractedQuote;
  /** Mode réellement utilisé (peut différer du mode demandé si fallback). */
  usedMode: ExtractionMode;
  /** Avertissement éventuel (fallback simulation, note vide…). */
  warning?: string;
};

// ---------------------------------------------------------------------------
// JSON Schema strict (pour `response_format: { type: "json_schema" }`)
// ---------------------------------------------------------------------------
// Contraintes "structured outputs" OpenAI-compatible : toutes les propriétés
// sont requises, `additionalProperties: false`, nullabilité via anyOf.

export const EXTRACTED_QUOTE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["clientName", "clientAddress", "items"],
  properties: {
    clientName: {
      anyOf: [{ type: "string" }, { type: "null" }],
      description:
        "Nom du client détecté dans la note terrain. Utilise exactement le nom d'un client existant s'il correspond. null sinon.",
    },
    clientAddress: {
      anyOf: [{ type: "string" }, { type: "null" }],
      description:
        "Adresse du chantier mentionnée dans la note terrain. null si absente.",
    },
    items: {
      type: "array",
      description: "Prestations détectées, dans l'ordre de la note.",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "catalogItemId",
          "description",
          "quantity",
          "unit",
          "unitPrice",
          "vatRate",
          "needsReview",
          "reason",
        ],
        properties: {
          catalogItemId: {
            anyOf: [{ type: "string" }, { type: "null" }],
            description:
              "id du CatalogItem du catalogue correspondant, null si la prestation n'existe pas au catalogue.",
          },
          description: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string" },
          unitPrice: { type: "number" },
          vatRate: { type: "number" },
          needsReview: { type: "boolean" },
          reason: {
            anyOf: [{ type: "string" }, { type: "null" }],
            description:
              "Explication de la nécessité de relecture (null si needsReview=false).",
          },
        },
      },
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Mode LOCAL — serveur llama-server (endpoint OpenAI-compatible)
// ---------------------------------------------------------------------------

function buildSystemPrompt(
  catalog: CatalogItemForAI[],
  clients: ClientForAI[],
): string {
  const catalogJson = JSON.stringify(
    catalog.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description ?? null,
      unit: item.unit,
      unitPrice: item.unitPrice,
      vatRate: item.vatRate,
    })),
  );
  const clientsJson = JSON.stringify(
    clients.map((c) => ({ name: c.name, address: c.address ?? null })),
  );

  return [
    "Tu es un assistant de chiffrage pour un artisan en VRD / travaux.",
    "Ta tâche : transformer une note terrain brute en devis structuré (JSON).",
    "",
    `CATALOGUE DE L'ORGANISATION (JSON) : ${catalogJson}`,
    `CLIENTS EXISTANTS (JSON) : ${clientsJson}`,
    "",
    "Règles :",
    "- Pour chaque prestation mentionnée dans la note, cherche la prestation la plus proche au catalogue.",
    "- Si elle existe au catalogue : catalogItemId = son id, unit/unitPrice/vatRate = ceux du catalogue, needsReview = false.",
    "- Si elle n'existe pas au catalogue : catalogItemId = null, unitPrice = 0, needsReview = true, reason = explanation (prix à saisir), et déduis quantity/unit de la note.",
    "- quantity = nombre mentionné dans la note pour la prestation (1 sinon).",
    "- clientName = nom du client détecté ; s'il correspond à un client existant, utilise EXACTEMENT ce nom. null si aucun client détecté.",
    "- clientAddress = adresse du chantier mentionnée (null si absente).",
    "- Ne fabrique AUCUN prix ni TVA hors catalogue.",
    "- Réponds uniquement avec l'objet JSON demandé, sans texte autour.",
  ].join("\n");
}

async function postChatCompletion(
  baseUrl: string,
  messages: { role: string; content: string }[],
  responseFormat: Record<string, unknown>,
): Promise<Response> {
  return fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.LLM_MODEL ?? "local-model",
      temperature: 0,
      messages,
      response_format: responseFormat,
    }),
    signal: AbortSignal.timeout(120_000),
  });
}

/** Parse le contenu renvoyé par le modèle (robuste aux fences ```json). */
function parseModelJson(content: string): ExtractedQuote {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("Aucun objet JSON dans la réponse du modèle");
  }
  const value = JSON.parse(cleaned.slice(start, end + 1)) as Record<
    string,
    unknown
  >;

  // Le JSON Schema strict impose `reason` présent ; en mode json_object le
  // modèle peut renvoyer null → on normalise en "absent" pour le schéma Zod.
  if (Array.isArray(value.items)) {
    value.items = value.items.map((item) => {
      if (
        item &&
        typeof item === "object" &&
        (item as Record<string, unknown>).reason === null
      ) {
        const rest: Record<string, unknown> = {
          ...(item as Record<string, unknown>),
        };
        delete rest.reason;
        return rest;
      }
      return item;
    });
  }

  return ExtractedQuoteSchema.parse(value);
}

async function extractWithLocalLLM(
  rawInput: string,
  catalog: CatalogItemForAI[],
  clients: ClientForAI[],
): Promise<ExtractedQuote> {
  const baseUrl = (process.env.LLM_BASE_URL ?? "").trim().replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("LLM_BASE_URL non configuré");
  }

  const system = buildSystemPrompt(catalog, clients);
  const messages: { role: string; content: string }[] = [
    { role: "system", content: system },
    {
      role: "user",
      content: `Note terrain brute :\n"""\n${rawInput}\n"""\n\nGénère le devis structuré.`,
    },
  ];

  // Tentative 1 : Structured Outputs strict (json_schema)
  let response = await postChatCompletion(baseUrl, messages, {
    type: "json_schema",
    json_schema: {
      name: "extracted_quote",
      strict: true,
      schema: EXTRACTED_QUOTE_JSON_SCHEMA,
    },
  });

  // Tentative 2 : le serveur local ne supporte pas json_schema → json_object
  if (
    response.status === 400 ||
    response.status === 404 ||
    response.status === 422
  ) {
    response = await postChatCompletion(
      baseUrl,
      [
        ...messages,
        {
          role: "system",
          content:
            "Réponds uniquement avec un objet JSON valide correspondant au schéma demandé.",
        },
      ],
      { type: "json_object" },
    );
  }

  if (!response.ok) {
    throw new Error(`Serveur LLM indisponible (HTTP ${response.status})`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.trim() === "") {
    throw new Error("Réponse LLM vide");
  }
  return parseModelJson(content);
}

// ---------------------------------------------------------------------------
// Mode SIMULATION — analyse déterministe (démo sans serveur LLM)
// ---------------------------------------------------------------------------

const SIM_STOPWORDS = new Set([
  "de", "des", "le", "la", "les", "un", "une", "et", "pour", "avec", "du",
  "aux", "par", "sur", "en", "au", "the", "a", "e", "s", "x",
]);

/** Verbes typiques d'une note terrain (détection des prestations hors catalogue). */
const SIM_ACTION_WORDS = [
  "remplacement", "remplacer", "reparation", "reparer", "pose", "poser",
  "evacuation", "evacuer", "enlever", "creation", "construire", "installer",
  "installation", "nettoyage", "nettoyer", "peinture", "peindre", "ajout",
  "suppression", "supprimer", "demolition", "demonter", "monter",
  "renovation", "refaire", "curage", "debroussailler",
];

function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .toLowerCase();
}

function significantTokens(text: string): string[] {
  return normalizeText(text)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !SIM_STOPWORDS.has(token));
}

function unitSynonyms(unit: string): string[] {
  switch (normalizeText(unit)) {
    case "m2":
      return ["m2", "metre2", "mcarre"];
    case "m3":
      return ["m3", "metre3"];
    case "tonne":
      return ["tonne", "tonnes", "t"];
    case "h":
      return ["h", "heure", "heures"];
    case "ml":
      return ["ml"];
    case "forfait":
      return ["forfait", "forfaits"];
    default:
      return [normalizeText(unit)];
  }
}

/**
 * Extrait déterministe d'une quantité dans un segment :
 - un nombre suivi d'une unité correspondant à l'unité du catalogue ;
 - sinon le premier nombre du segment ; sinon 1.
 */
function findQuantity(segment: string, itemUnit: string): number {
  const normalized = normalizeText(segment);
  const synonyms = new Set(unitSynonyms(itemUnit));
  const re = /(\d+(?:[.,]\d+)?)\s*([a-z0-9]*)/g;
  let firstNumber: number | null = null;
  let match: RegExpExecArray | null;
  while ((match = re.exec(normalized)) !== null) {
    const value = Number(match[1].replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) continue;
    if (firstNumber === null) firstNumber = value;
    if (synonyms.has(match[2])) return value;
  }
  return firstNumber ?? 1;
}

/** Meilleure correspondance catalogue pour un segment (score ≥ 0,5). */
function matchCatalogItem(
  segment: string,
  catalog: CatalogItemForAI[],
): CatalogItemForAI | null {
  const segmentTokens = new Set(significantTokens(segment));
  let best: { item: CatalogItemForAI; score: number } | null = null;
  for (const item of catalog) {
    const itemTokens = significantTokens(item.name);
    if (itemTokens.length === 0) continue;
    const hits = itemTokens.filter((token) => segmentTokens.has(token)).length;
    const score = hits / itemTokens.length;
    if (score >= 0.5 && (best === null || score > best.score)) {
      best = { item, score };
    }
  }
  return best?.item ?? null;
}

function containsActionWord(segment: string): boolean {
  const normalized = normalizeText(segment);
  return SIM_ACTION_WORDS.some((word) => normalized.includes(word));
}

/** Détection du nom de client ("chez M. Weber", "Mme Dupont"…). */
function detectClientName(text: string): string | null {
  const chez = text.match(
    /\bchez\s+(?:(?:m\.?|mme\.?|monsieur|madame)\s+)?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'-]*(?:\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'-]*)?)/i,
  );
  if (chez?.[1]) return chez[1].trim();
  const honorific = text.match(
    /\b(?:m\.|mme\.|monsieur|madame)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'-]{2,})/i,
  );
  if (honorific?.[1]) return honorific[1].trim();
  return null;
}

/** Détection d'une adresse de chantier ("12 rue de la Gare"…). */
function detectAddress(text: string): string | null {
  const match = text.match(
    /\b\d{1,4}(?:\s?(?:bis|ter))?\s*(rue|r\.|avenue|av\.|boulevard|bd\.|bd|chemin|ch\.|place|route|rte\.|all[eé]e|impasse|quai|cours)\s+[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9' -]*/i,
  );
  if (!match) return null;
  return match[0].replace(/\s+/g, " ").trim();
}

/** Rattache un nom de client détecté à un client existant (nom exact). */
function resolveClientName(
  rawName: string | null,
  clients: ClientForAI[],
): string | null {
  if (!rawName) return null;
  const target = normalizeText(rawName);
  const match = clients.find((client) => {
    const name = normalizeText(client.name);
    return (
      name.length >= 3 && (name.includes(target) || target.includes(name))
    );
  });
  return match?.name ?? rawName;
}

/** Analyse déterministe : mots-clés catalogue + quantités + client/adresse. */
function simulateExtraction(
  rawInput: string,
  catalog: CatalogItemForAI[],
  clients: ClientForAI[],
): ExtractedQuote {
  const segments = rawInput
    .split(/[,;.\n]+/)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length >= 8);

  const items: ExtractedLine[] = [];
  const usedIds = new Set<string>();

  for (const segment of segments) {
    const item = matchCatalogItem(segment, catalog);
    if (item) {
      if (usedIds.has(item.id)) continue; // même prestation citée deux fois
      usedIds.add(item.id);
      items.push({
        catalogItemId: item.id,
        description: item.name,
        quantity: findQuantity(segment, item.unit),
        unit: item.unit,
        unitPrice: item.unitPrice,
        vatRate: item.vatRate,
        needsReview: false,
      });
    } else if (containsActionWord(segment) && segment.length >= 15) {
      // Prestation hors catalogue : ligne "À vérifier" avec prix à saisir.
      items.push({
        catalogItemId: null,
        description: segment.charAt(0).toUpperCase() + segment.slice(1),
        quantity: 1,
        unit: "u",
        unitPrice: 0,
        vatRate: 20,
        needsReview: true,
        reason: "Prestation hors catalogue : prix et TVA à vérifier",
      });
    }
  }

  return {
    clientName: resolveClientName(detectClientName(rawInput), clients),
    clientAddress: detectAddress(rawInput),
    items,
  };
}

// ---------------------------------------------------------------------------
// Point d'entrée public
// ---------------------------------------------------------------------------

/**
 * Extrait un devis structuré d'une note terrain brute.
 *
 * - `options.mode` (ou `LLM_MODE`) === "local" : appelle le serveur
 *   OpenAI-compatible `${LLM_BASE_URL}/chat/completions` avec Structured
 *   Outputs (`json_schema`, fallback `json_object`).
 * - Toute erreur de connexion/parsing en mode local, ou mode "simulation" :
 *   analyse déterministe sur le catalogue → l'app reste 100 % fonctionnelle
 *   en démo hébergée sans serveur local allumé.
 *
 * Le catalogue et les clients passés en paramètres DOIVENT déjà être filtrés
 * par `organizationId` (isolation multi-tenant, faite par l'appelant).
 */
export async function extractQuoteFromNote(
  rawInput: string,
  catalog: CatalogItemForAI[],
  clients: ClientForAI[],
  options?: { mode?: ExtractionMode },
): Promise<ExtractionResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      quote: { clientName: null, clientAddress: null, items: [] },
      usedMode: "simulation",
      warning: "Note terrain vide : aucune prestation détectée.",
    };
  }

  const requestedMode: ExtractionMode =
    options?.mode ??
    (process.env.LLM_MODE === "local" ? "local" : "simulation");

  if (requestedMode === "local") {
    try {
      const quote = await extractWithLocalLLM(trimmed, catalog, clients);
      return { quote, usedMode: "local" };
    } catch (error) {
      // Fallback simulation : serveur local injoignable ou réponse invalide.
      const reason =
        error instanceof Error
          ? error.message
          : "erreur inconnue du serveur LLM";
      return {
        quote: simulateExtraction(trimmed, catalog, clients),
        usedMode: "simulation",
        warning: `Serveur LLM local indisponible (${reason}) — bascule automatique en mode simulation.`,
      };
    }
  }

  return {
    quote: simulateExtraction(trimmed, catalog, clients),
    usedMode: "simulation",
  };
}