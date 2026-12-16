import type { SavedBid, EligibilityResult } from '../components/Bids/types';
import { formatMoney, formatDateTime, formatDate } from '../components/Bids/utils';

// jsPDF's built-in fonts only cover Latin-1, so the rupee sign and any other character outside
// it would render as garbage -- swap/strip them rather than emit a broken report.
const safe = (v: unknown) =>
  String(v ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '')
    .trim();

const LONG = /terms\s*&?\s*conditions?|specification/i;
const clip = (s: string, n = 600) => (s.length > n ? s.slice(0, n) + ' ...' : s);

async function loadPdf() {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  return { jsPDF, autoTable: autoTableMod.default };
}

export async function exportBidReportPdf(
  bid: SavedBid,
  opts: { firmName?: string | null; statusLabel?: string | null; eligibility?: EligibilityResult | null } = {}
) {
  const { jsPDF, autoTable } = await loadPdf();
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 48;

  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(20);
  const titleLines = doc.splitTextToSize(safe(bid.title) || 'Bid Report', W - margin * 2);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 19;
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110);
  doc.text(`Bid Report  |  Generated ${formatDateTime(new Date().toISOString())}`, margin, y);
  y += 16;

  const head = { fillColor: [30, 64, 175] as [number, number, number], textColor: 255, fontSize: 9 };
  const base = { styles: { fontSize: 9, cellPadding: 4, overflow: 'linebreak' as const }, margin: { left: margin, right: margin } };
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  autoTable(doc, {
    ...base, startY: y, theme: 'grid', headStyles: head,
    head: [['Overview', '']],
    body: [
      ['GeM Bid / Order ID', safe(bid.gemOrderId) || '--'],
      ['Firm', safe(opts.firmName) || '--'],
      ['Department / Ministry', safe(bid.department) || '--'],
      ['Bid End Date', formatDateTime(bid.bidEndDate)],
      ['Estimated Bid Value', safe(formatMoney(bid.bidValue))],
      ['EMD Amount', safe(formatMoney(bid.emdAmount))],
      ['EPBG Amount', safe(formatMoney(bid.epbgAmount))],
      ['Status', safe(opts.statusLabel) || '--'],
      ['Assigned To', safe(bid.uploadedBy) || '--'],
      ['Saved On', formatDate(bid.createdOn)],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 160 } },
  });
  y = lastY() + 16;

  const params = (bid.parameters || []).filter(p => p.parameterValue && !LONG.test(p.parameterName));
  if (params.length) {
    autoTable(doc, {
      ...base, startY: y, theme: 'striped', headStyles: head,
      head: [['Parameter', 'Value']],
      body: params.map(p => [safe(p.parameterName), clip(safe(p.parameterValue))]),
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 160 } },
    });
    y = lastY() + 16;
  }

  if (opts.eligibility && opts.eligibility.rows.length) {
    const e = opts.eligibility;
    autoTable(doc, {
      ...base, startY: y, theme: 'grid', headStyles: head,
      head: [[`Eligibility - ${safe(e.firm.name)}  (${e.summary.available} available, ${e.summary.expired} expired, ${e.summary.missing} missing)`, '', '']],
      body: e.rows.map(r => [safe(r.required), r.status, r.matchedTitle ? `${safe(r.matchedTitle)}${r.expiryDate ? ` (exp ${formatDate(r.expiryDate)})` : ''}` : '--']),
      columnStyles: { 1: { cellWidth: 70, fontStyle: 'bold' } },
    });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(140);
    doc.text(`Page ${i} of ${pages}`, W - margin, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
  }

  const name = safe(bid.gemOrderId || bid.title).replace(/[^\w.-]+/g, '_').slice(0, 60) || 'bid';
  doc.save(`bid_report_${name}.pdf`);
}

export async function exportBidListPdf(bids: SavedBid[], firmNameOf: (id?: string | null) => string) {
  const { jsPDF, autoTable } = await loadPdf();
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(20);
  doc.text('Saved Bids Report', 40, 42);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110);
  doc.text(`${bids.length} bid(s)  |  Generated ${formatDateTime(new Date().toISOString())}`, 40, 58);

  autoTable(doc, {
    startY: 72, theme: 'grid', styles: { fontSize: 8, cellPadding: 3 }, margin: { left: 40, right: 40 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    head: [['#', 'Bid', 'Firm', 'Department', 'Deadline', 'Value', 'EMD', 'EPBG', 'Assigned']],
    body: bids.map((b, i) => [
      i + 1, safe(b.gemOrderId || b.title), safe(firmNameOf(b.firmId)), safe(b.department) || '--',
      formatDateTime(b.bidEndDate), safe(formatMoney(b.bidValue)), safe(formatMoney(b.emdAmount)),
      safe(formatMoney(b.epbgAmount)), safe(b.uploadedBy) || '--',
    ]),
  });
  doc.save(`saved_bids_${new Date().toISOString().slice(0, 10)}.pdf`);
}
