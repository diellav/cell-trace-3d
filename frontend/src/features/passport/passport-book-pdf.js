import { jsPDF } from 'jspdf';
import { fileSerial } from './passport-book-data.js';

const paper = '#fbfaf2';
const ink = '#172f25';
const muted = '#52655b';

function labelPage(doc, { battery }, qr, url, local) {
  const width = doc.internal.pageSize.getWidth();
  doc.setTextColor(ink).setFont('helvetica', 'bold').setFontSize(14);
  doc.text('CellTrace 3D', width / 2, 18, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(9);
  doc.text('Public battery passport', width / 2, 25, { align: 'center' });
  doc.addImage(qr, 'PNG', (width - 44) / 2, 29, 44, 44);
  doc.setFont('helvetica', 'bold').setFontSize(10);
  const serialLines = doc.splitTextToSize(String(battery.serialNumber ?? battery.id), width - 14);
  doc.text(serialLines, width / 2, 79, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(8);
  const lineY = 84 + serialLines.length * 4;
  doc.text(local ? 'Local demo link' : 'Scan to open the latest passport', width / 2, lineY, { align: 'center' });
  doc.link((width - 44) / 2, 29, 44, 44, { url });
}

export function downloadPassportLabel(book, qr, url, local) {
  const label = new jsPDF({ format: [90, 110] });
  labelPage(label, book, qr, url, local);
  label.save(`CellTrace-label-${fileSerial(book.battery.serialNumber)}.pdf`);
}

export function downloadPassportPdf(book, qr, url, local) {
  const { battery, identity, specifications, inspection, history, proofFields, registryStatus, anchorStatus } = book;
  const doc = new jsPDF({ format: 'a5', unit: 'mm' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 14;
  const inner = width - margin * 2;
  let y;

  function pageFrame(title, add = true) {
    if (add) doc.addPage();
    doc.setFillColor(paper).rect(0, 0, width, height, 'F');
    doc.setDrawColor('#c3cbbe').line(margin, 24, width - margin, 24);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(ink).text('CELLTRACE 3D', margin, 17);
    doc.setFontSize(20).text(title, margin, 36);
    y = 47;
  }
  function paragraph(value, { size = 10, color = ink, bold = false } = {}) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
    const lines = doc.splitTextToSize(String(value), inner);
    doc.text(lines, margin, y);
    y += lines.length * size * 0.43 + 2;
  }
  function fields(list) {
    for (const [label, value] of list) {
      paragraph(label, { size: 8, color: muted, bold: true });
      paragraph(value);
    }
  }

  doc.setProperties({ title: `Battery passport - ${battery.serialNumber ?? battery.id}`, author: 'CellTrace 3D' });
  doc.setFillColor(ink).rect(0, 0, width, height, 'F');
  doc.setDrawColor('#87a894').rect(9, 9, width - 18, height - 18);
  y = 28;
  paragraph('CELLTRACE 3D', { color: '#bbd2bc', bold: true });
  y = 61;
  paragraph('Battery Passport', { color: paper, size: 27, bold: true });
  paragraph(battery.model, { color: paper, size: 15, bold: true });
  paragraph(`Serial: ${battery.serialNumber ?? battery.id}`, { color: paper, size: 11 });
  if (battery.simulated) paragraph('Simulated battery', { color: '#bbd2bc' });
  if (qr) {
    doc.addImage(qr, 'PNG', margin, 132, 34, 34);
    doc.link(margin, 132, 34, 34, { url });
    y = 174;
    paragraph(local ? 'Local demo link' : 'Scan to open the latest public passport', { color: paper, size: 8 });
  }

  pageFrame('Battery identity');
  fields(identity);
  y += 2;
  paragraph('Rated specifications', { size: 13, bold: true });
  fields(specifications);

  pageFrame('Service history');
  if (inspection.length) fields(inspection);
  else paragraph('No inspection recorded.');
  if (history.length) paragraph('Public service events', { size: 11, bold: true });
  for (const event of history) {
    const context = [event.id, event.date, event.location, event.status].filter(Boolean).join(' | ');
    doc.setFont('helvetica', 'normal').setFontSize(9);
    if (y + doc.splitTextToSize(context, inner).length * 4 + 12 > height - 15) pageFrame('Service history');
    paragraph(event.title, { bold: true });
    if (context) paragraph(context, { size: 9, color: muted });
  }

  pageFrame('Compellio proof');
  paragraph(registryStatus, { bold: true });
  paragraph(anchorStatus, { bold: true });
  fields(proofFields);
  paragraph('This check covers the registered data for this version. Battery condition comes from the recorded inspections.', { size: 8, color: muted });
  doc.link(margin, height - 22, inner, 8, { url });
  doc.setFontSize(8).setTextColor(ink).text('Open the public passport', margin, height - 17);

  const total = doc.internal.getNumberOfPages();
  for (let index = 2; index <= total; index++) {
    doc.setPage(index).setFontSize(8).setTextColor(muted).text(`${index} / ${total}`, width - margin, height - 9, { align: 'right' });
  }
  doc.save(`CellTrace-passport-${fileSerial(battery.serialNumber)}.pdf`);
}
