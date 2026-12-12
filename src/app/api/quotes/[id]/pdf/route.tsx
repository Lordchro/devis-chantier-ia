import { renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { QuotePdf } from "@/lib/pdf/quote-pdf";
import type { PdfLineItem, PdfQuote } from "@/lib/pdf/quote-pdf";

type RouteContext = { params: Promise<{ id: string }> };

/** GET /api/quotes/[id]/pdf — génère et télécharge le PDF du devis. */
export async function GET(_request: Request, ctx: RouteContext) {
  const check = await requireTenant();
  if (!check.ok) return check.response;

  const { id } = await ctx.params;

  // Isolation tenant : findFirst avec organizationId → 404 cross-org
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId: check.context.organizationId },
    include: {
      client: {
        select: { name: true, address: true, phone: true, email: true },
      },
      organization: {
        select: { name: true, vatNumber: true },
      },
      lineItems: {
        orderBy: { id: "asc" },
      },
    },
  });
  if (!quote) {
    return NextResponse.json({ error: "Devis introuvable" }, { status: 404 });
  }

  // DTO sérialisés : Decimal → number avant de passer au composant PDF
  const pdfQuote: PdfQuote = {
    reference: quote.reference,
    status: quote.status,
    createdAt: quote.createdAt.toISOString(),
    totalHt: Number(quote.totalHt),
    totalVat: Number(quote.totalVat),
    totalTtc: Number(quote.totalTtc),
    organization: quote.organization,
    client: quote.client,
    lineItems: quote.lineItems.map<PdfLineItem>((line) => {
      const quantity = Number(line.quantity);
      const unitPrice = Number(line.unitPrice);
      // Total ligne HT recalculé côté serveur (arrondi 2 décimales)
      const lineHt =
        Math.round(quantity * unitPrice * 100) / 100;
      return {
        description: line.description,
        quantity,
        unit: line.unit,
        unitPrice,
        vatRate: Number(line.vatRate),
        lineHt,
      };
    }),
  };

  const pdfElement = <QuotePdf quote={pdfQuote} />;

  const buffer = await renderToBuffer(pdfElement);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Devis-${quote.reference}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}