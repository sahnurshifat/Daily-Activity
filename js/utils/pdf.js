// ============================================================================
// pdf.js — generates "Daily_Report_YYYY_MM_DD.pdf" using jsPDF (vendored)
// jsPDF is loaded globally via js/vendor/jspdf.umd.min.js (window.jspdf.jsPDF)
// ============================================================================

import { formatLongDate, formatTime12h } from './date.js';

const COLORS = {
  ink: [28, 35, 51],
  dim: [90, 96, 112],
  faint: [140, 145, 160],
  spruce: [62, 124, 107],
  amber: [201, 138, 46],
  rust: [168, 82, 82],
  line: [226, 226, 217],
};

export function generateDailyReportPdf({ dateKey, checklist, statusMap, activities, reminders }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  let y = 56;

  function ensureSpace(lineHeight) {
    if (y + lineHeight > pageHeight - 56) {
      doc.addPage();
      y = 56;
    }
  }

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...COLORS.ink);
  doc.text('Daily Activity Report', marginX, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.dim);
  doc.text(formatLongDate(dateKey), marginX, y);
  y += 10;
  doc.setDrawColor(...COLORS.line);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 26;

  // Section: Checklist
  y = sectionHeading(doc, 'Checklist', y, marginX);
  if (checklist.length === 0) {
    y = emptyLine(doc, 'No checklist items.', y, marginX);
  } else {
    checklist.forEach((item) => {
      ensureSpace(18);
      const done = !!statusMap[item.id];
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...(done ? COLORS.spruce : COLORS.rust));
      doc.text(done ? '\u2714' : '\u2718', marginX, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.ink);
      doc.text(item.name, marginX + 18, y);
      y += 18;
    });
  }
  y += 14;

  // Section: Activity Log
  y = sectionHeading(doc, 'Activity Log', y, marginX);
  if (activities.length === 0) {
    y = emptyLine(doc, 'No activities logged.', y, marginX);
  } else {
    activities.forEach((a) => {
      ensureSpace(34);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...COLORS.spruce);
      doc.text(formatTime12h(a.time), marginX, y);
      doc.setTextColor(...COLORS.ink);
      doc.text(a.activity, marginX + 66, y);
      y += 14;
      if (a.remarks) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(...COLORS.dim);
        const lines = doc.splitTextToSize(a.remarks, pageWidth - marginX * 2 - 66);
        lines.forEach((line) => {
          ensureSpace(13);
          doc.text(line, marginX + 66, y);
          y += 13;
        });
      }
      y += 8;
    });
  }
  y += 6;

  // Section: Reminders
  y = sectionHeading(doc, 'Reminders', y, marginX);
  if (reminders.length === 0) {
    y = emptyLine(doc, 'No reminders.', y, marginX);
  } else {
    reminders.forEach((r) => {
      ensureSpace(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...COLORS.amber);
      doc.text(formatTime12h(r.time), marginX, y);
      doc.setTextColor(...COLORS.ink);
      doc.text(r.title, marginX + 66, y);
      y += 14;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...(r.done ? COLORS.spruce : COLORS.faint));
      doc.text(r.done ? 'Completed' : 'Pending', marginX + 66, y);
      y += 13;
      if (r.notes) {
        doc.setTextColor(...COLORS.dim);
        const lines = doc.splitTextToSize(r.notes, pageWidth - marginX * 2 - 66);
        lines.forEach((line) => {
          ensureSpace(13);
          doc.text(line, marginX + 66, y);
          y += 13;
        });
      }
      y += 8;
    });
  }

  const filename = `Daily_Report_${dateKey.replace(/-/g, '_')}.pdf`;
  doc.save(filename);
}

function sectionHeading(doc, text, y, marginX) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...COLORS.ink);
  doc.text(text, marginX, y);
  return y + 18;
}

function emptyLine(doc, text, y, marginX) {
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.faint);
  doc.text(text, marginX, y);
  return y + 20;
}
