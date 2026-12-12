import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

// ---------- Types (DTO sérialisés : aucun Prisma.Decimal ici) ----------

export type PdfLineItem = {
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  vatRate: number;
  lineHt: number;
};

export type PdfQuote = {
  reference: string;
  status: string;
  createdAt: string;
  totalHt: number;
  totalVat: number;
  totalTtc: number;
  organization: { name: string; vatNumber: string | null };
  client: {
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
  };
  lineItems: PdfLineItem[];
};

// ---------- Styles ----------

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 50,
    paddingHorizontal: 40,
    fontSize: 9,
    color: "#1e293b",
    fontFamily: "Helvetica",
  },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 24 },
  orgName: { fontSize: 16, fontFamily: "Helvetica-Bold", color: "#0f172a" },
  orgMeta: { fontSize: 8, color: "#64748b", marginTop: 2 },
  titleBlock: { alignItems: "flex-end" },
  docTitle: { fontSize: 14, fontFamily: "Helvetica-Bold", color: "#0f172a" },
  refText: { fontSize: 9, color: "#475569", marginTop: 2 },
  statusBadge: {
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#ffffff",
  },
  sectionTitle: { fontSize: 10, fontFamily: "Helvetica-Bold", color: "#0f172a", marginBottom: 6 },
  clientBox: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    padding: 10,
    marginBottom: 20,
  },
  clientName: { fontSize: 10, fontFamily: "Helvetica-Bold", marginBottom: 3 },
  clientLine: { fontSize: 9, color: "#475569", marginTop: 1 },
  table: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 4 },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
  },
  tableRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#e2e8f0" },
  th: { paddingVertical: 5, paddingHorizontal: 6, fontSize: 8, fontFamily: "Helvetica-Bold", color: "#475569" },
  td: { paddingVertical: 5, paddingHorizontal: 6, fontSize: 8.5 },
  colDesc: { flex: 3.4 },
  colQty: { flex: 0.8, textAlign: "right" },
  colUnit: { flex: 0.8, textAlign: "center" },
  colPu: { flex: 1.1, textAlign: "right" },
  colVat: { flex: 0.8, textAlign: "right" },
  colTotal: { flex: 1.2, textAlign: "right" },
  totalsWrap: { marginTop: 12, alignItems: "flex-end" },
  totalsBox: { width: 220 },
  totalsRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  totalsLabel: { fontSize: 9, color: "#475569" },
  totalsValue: { fontSize: 9 },
  totalsTtc: { borderTopWidth: 1, borderTopColor: "#94a3b8", marginTop: 3, paddingTop: 5 },
  totalsTtcLabel: { fontSize: 10, fontFamily: "Helvetica-Bold" },
  totalsTtcValue: { fontSize: 10, fontFamily: "Helvetica-Bold" },
  validity: {
    marginTop: 20,
    padding: 8,
    backgroundColor: "#f8fafc",
    borderRadius: 4,
    fontSize: 8,
    color: "#64748b",
  },
  footer: {
    position: "absolute",
    left: 40,
    right: 40,
    bottom: 25,
    textAlign: "center",
    fontSize: 7.5,
    color: "#94a3b8",
  },
});

const STATUS_STYLES: Record<string, { label: string; color: string }> = {
  DRAFT: { label: "BROUILLON", color: "#64748b" },
  SENT: { label: "ENVOYÉ", color: "#2563eb" },
  ACCEPTED: { label: "ACCEPTÉ", color: "#059669" },
  IN_PROGRESS: { label: "EN COURS", color: "#d97706" },
  DONE: { label: "TERMINÉ", color: "#7c3aed" },
};

// ---------- Formatage ----------

const numberFormatter = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatMoney(value: number): string {
  return `${numberFormatter.format(value)} €`;
}

function formatNumber(value: number): string {
  return numberFormatter.format(value).replace(",00", "");
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR");
}

// ---------- Composant PDF ----------

export function QuotePdf({ quote }: { quote: PdfQuote }) {
  const status = STATUS_STYLES[quote.status] ?? {
    label: quote.status,
    color: "#64748b",
  };

  return (
    <Document
      title={`Devis ${quote.reference}`}
      author={quote.organization.name}
      subject={`Devis ${quote.reference} — ${quote.client.name}`}
      creator={quote.organization.name}
    >
      <Page size="A4" style={styles.page}>
        {/* En-tête : organisation + titre du document */}
        <View style={styles.header} fixed>
          <View>
            <Text style={styles.orgName}>{quote.organization.name}</Text>
            {quote.organization.vatNumber && (
              <Text style={styles.orgMeta}>TVA : {quote.organization.vatNumber}</Text>
            )}
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.docTitle}>DEVIS</Text>
            <Text style={styles.refText}>Référence : {quote.reference}</Text>
            <Text style={styles.refText}>
              Date d&apos;émission : {formatDate(quote.createdAt)}
            </Text>
            <Text style={[styles.statusBadge, { backgroundColor: status.color }]}>
              {status.label}
            </Text>
          </View>
        </View>

        {/* Encadré client */}
        <Text style={styles.sectionTitle}>Client / Chantier</Text>
        <View style={styles.clientBox}>
          <Text style={styles.clientName}>{quote.client.name}</Text>
          {quote.client.address && (
            <Text style={styles.clientLine}>{quote.client.address}</Text>
          )}
          {quote.client.phone && (
            <Text style={styles.clientLine}>Tél. : {quote.client.phone}</Text>
          )}
          {quote.client.email && (
            <Text style={styles.clientLine}>Email : {quote.client.email}</Text>
          )}
        </View>

        {/* Tableau des prestations */}
        <View style={styles.table}>
          <View style={styles.tableHeader} fixed>
            <Text style={[styles.th, styles.colDesc]}>Désignation</Text>
            <Text style={[styles.th, styles.colQty]}>Qté</Text>
            <Text style={[styles.th, styles.colUnit]}>Unité</Text>
            <Text style={[styles.th, styles.colPu]}>P.U. HT</Text>
            <Text style={[styles.th, styles.colVat]}>TVA</Text>
            <Text style={[styles.th, styles.colTotal]}>Total HT</Text>
          </View>
          {quote.lineItems.map((line, index) => (
            <View
              style={styles.tableRow}
              key={`${line.description}-${index}`}
              wrap={false}
            >
              <Text style={[styles.td, styles.colDesc]}>{line.description}</Text>
              <Text style={[styles.td, styles.colQty]}>{formatNumber(line.quantity)}</Text>
              <Text style={[styles.td, styles.colUnit]}>{line.unit}</Text>
              <Text style={[styles.td, styles.colPu]}>{formatMoney(line.unitPrice)}</Text>
              <Text style={[styles.td, styles.colVat]}>{formatNumber(line.vatRate)} %</Text>
              <Text style={[styles.td, styles.colTotal]}>{formatMoney(line.lineHt)}</Text>
            </View>
          ))}
        </View>

        {/* Récapitulatif financier */}
        <View style={styles.totalsWrap}>
          <View style={styles.totalsBox}>
            <View style={styles.totalsRow}>
              <Text style={styles.totalsLabel}>Total HT</Text>
              <Text style={styles.totalsValue}>{formatMoney(quote.totalHt)}</Text>
            </View>
            <View style={styles.totalsRow}>
              <Text style={styles.totalsLabel}>Total TVA</Text>
              <Text style={styles.totalsValue}>{formatMoney(quote.totalVat)}</Text>
            </View>
            <View style={[styles.totalsRow, styles.totalsTtc]}>
              <Text style={styles.totalsTtcLabel}>Total TTC</Text>
              <Text style={styles.totalsTtcValue}>{formatMoney(quote.totalTtc)}</Text>
            </View>
          </View>
        </View>

        {/* Mentions légales */}
        <View style={styles.validity}>
          <Text>
            {"Devis valable 30 jours à compter de sa date d'émission.\n"}
            {"Montants exprimés en euros. TVA applicable selon les taux indiqués ligne par ligne."}
          </Text>
        </View>

        <Text style={styles.footer} fixed>
          {quote.organization.name} — Devis {quote.reference} — Page{" "}
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </Text>
      </Page>
    </Document>
  );
}