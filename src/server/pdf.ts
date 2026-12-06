import type { Response } from 'express';
import PDFDocument from 'pdfkit';

export interface BiomarkerEntry {
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
  flag?: 'Normal' | 'Borderline' | 'High' | 'Low';
}

export interface ReportPdfInput {
  bookingCode: string;
  reportTitle: string;
  patientName: string;
  patientAge: number;
  patientGender: string;
  patientPhone: string;
  appointmentDate: string;
  collectionType: string;
  uploadedAt: string;
  verifiedBy: string;
  summaryNotes: string;
  biomarkers: BiomarkerEntry[];
}

export interface BookingReceiptInput {
  bookingCode: string;
  patientName: string;
  patientAge: number;
  patientGender: string;
  patientPhone: string;
  collectionType: string;
  locationText: string;
  appointmentDate: string;
  timeSlotLabel: string;
  subtotal: number;
  homeCollectionFee: number;
  discountAmount: number;
  totalAmount: number;
  paymentStatus: string;
  status: string;
  resultStatusLabel?: string;
  items: Array<{ item_name: string; quantity: number; unit_price: number }>;
}

export function streamDiagnosticReportPdf(res: Response, data: ReportPdfInput) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  const safeFilename = `${data.bookingCode}-diagnostic-report.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  doc.pipe(res);

  // Header Banner
  doc.rect(48, 42, 499, 64).fill('#263238');
  doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text('HealthCheck Labs', 64, 54);
  doc.fillColor('#CBD5E1').fontSize(9).font('Helvetica').text('Your Health. Our Priority.  ·  Sample Diagnostic Report (Dummy Data)', 64, 78);
  doc.fillColor('#EF5350').fontSize(10).font('Helvetica-Bold').text(`REF: ${data.bookingCode}`, 410, 66, { align: 'right', width: 120 });

  doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text(data.reportTitle, 48, 126);
  doc.moveTo(48, 146).lineTo(547, 146).strokeColor('#E2E8F0').lineWidth(1).stroke();

  const metaTop = 158;
  doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#475569').text('PATIENT DETAILS', 48, metaTop);
  doc.text('SAMPLE & APPOINTMENT', 310, metaTop);

  doc.font('Helvetica').fillColor('#0F172A').fontSize(10);
  doc.text(`Name: ${data.patientName}`, 48, metaTop + 16);
  doc.text(`Age / Gender: ${data.patientAge} Yrs / ${data.patientGender}`, 48, metaTop + 32);
  doc.text(`Phone: ${data.patientPhone}`, 48, metaTop + 48);

  doc.text(`Booking ID: ${data.bookingCode}`, 310, metaTop + 16);
  doc.text(`Collected: ${data.appointmentDate} (${data.collectionType === 'home' ? 'Home Visit' : 'Lab Visit'})`, 310, metaTop + 32);
  doc.text(`Reported On: ${data.uploadedAt.slice(0, 10)}`, 310, metaTop + 48);

  let y = metaTop + 82;
  doc.rect(48, y, 499, 24).fill('#F8FAFC');
  doc.fillColor('#334155').fontSize(9).font('Helvetica-Bold');
  doc.text('TEST PARAMETER', 56, y + 7);
  doc.text('RESULT', 275, y + 7);
  doc.text('UNIT', 350, y + 7);
  doc.text('REFERENCE RANGE', 425, y + 7);

  y += 28;
  const rows = data.biomarkers.length > 0
    ? data.biomarkers
    : [
        { name: 'Hemoglobin (Hb)', value: '13.8', unit: 'g/dL', referenceRange: '12.0 - 15.5', flag: 'Normal' as const },
        { name: 'Fasting Blood Glucose', value: '91', unit: 'mg/dL', referenceRange: '70 - 99', flag: 'Normal' as const },
        { name: 'Total Cholesterol', value: '176', unit: 'mg/dL', referenceRange: '< 200', flag: 'Normal' as const },
        { name: 'Ultrasensitive TSH', value: '2.15', unit: 'uIU/mL', referenceRange: '0.40 - 4.20', flag: 'Normal' as const },
      ];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (y > 700) {
      doc.addPage();
      y = 56;
    }
    if (i % 2 === 1) {
      doc.rect(48, y - 4, 499, 22).fill('#FAFAFA');
    }
    const isAbnormal = row.flag && row.flag !== 'Normal';
    doc.fillColor('#0F172A').font('Helvetica').fontSize(9.5).text(row.name, 56, y, { width: 210 });
    doc.font('Helvetica-Bold').fillColor(isAbnormal ? '#E53935' : '#0F172A').text(
      `${row.value}${isAbnormal ? ` (${row.flag})` : ''}`,
      275,
      y,
      { width: 70 }
    );
    doc.font('Helvetica').fillColor('#475569').text(row.unit || '-', 350, y, { width: 70 });
    doc.text(row.referenceRange || '-', 425, y, { width: 115 });
    y += 22;
  }

  y += 16;
  if (y > 680) {
    doc.addPage();
    y = 56;
  }
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#E2E8F0').lineWidth(1).stroke();
  y += 14;
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#0F172A').text('Clinical Notes & Pathologist Remarks', 48, y);
  y += 16;
  doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text(
    data.summaryNotes || 'Sample report generated for demonstration. Always verify diagnostic results with a qualified medical provider.',
    48,
    y,
    { width: 499 }
  );

  const footerY = 742;
  doc.moveTo(48, footerY - 12).lineTo(547, footerY - 12).strokeColor('#E2E8F0').lineWidth(1).stroke();
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F172A').text(data.verifiedBy || 'Dr. Sunita Sharma, MD (Pathology)', 48, footerY);
  doc.font('Helvetica').fontSize(8.5).fillColor('#64748B').text('Authorized Signatory · HealthCheck Labs Reference Center · Sample Demonstration Report.', 48, footerY + 13);

  doc.end();
}

export function streamBookingReceiptPdf(res: Response, data: BookingReceiptInput) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  const safeFilename = `${data.bookingCode}-receipt.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  doc.pipe(res);

  doc.rect(48, 42, 499, 64).fill('#263238');
  doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text('HealthCheck Labs', 64, 54);
  doc.fillColor('#CBD5E1').fontSize(9).font('Helvetica').text('Your Health. Our Priority.  ·  Booking & Result Status Summary', 64, 78);
  doc.fillColor('#EF5350').fontSize(10).font('Helvetica-Bold').text(data.bookingCode, 410, 66, { align: 'right', width: 120 });

  let y = 128;
  doc.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text('Appointment & Result Status Summary', 48, y);
  y += 24;

  doc.fontSize(10).font('Helvetica').fillColor('#334155');
  doc.text(`Patient Name: ${data.patientName} (${data.patientAge} Yrs / ${data.patientGender})`, 48, y);
  y += 18;
  doc.text(`Contact Phone: ${data.patientPhone}`, 48, y);
  y += 18;
  doc.text(`Appointment Date & Slot: ${data.appointmentDate} · ${data.timeSlotLabel}`, 48, y);
  y += 18;
  doc.text(`Collection Method: ${data.collectionType === 'home' ? 'Home Sample Collection' : 'Visit Laboratory'}`, 48, y);
  y += 18;
  doc.text(`Location: ${data.locationText}`, 48, y, { width: 499 });
  y += 28;
  doc.text(
    `Result Status: ${data.resultStatusLabel || (data.status === 'report_ready' || data.status === 'completed' ? "It's completed" : 'Pending')}    |    Booking: ${data.status.toUpperCase()}    |    Payment: ${data.paymentStatus.toUpperCase()}`,
    48,
    y
  );

  y += 28;
  doc.rect(48, y, 499, 24).fill('#F8FAFC');
  doc.fillColor('#334155').fontSize(9).font('Helvetica-Bold');
  doc.text('BOOKED TEST / PACKAGE', 56, y + 7);
  doc.text('QTY', 360, y + 7);
  doc.text('AMOUNT (INR)', 440, y + 7, { align: 'right', width: 95 });
  y += 30;

  doc.font('Helvetica').fontSize(9.5).fillColor('#0F172A');
  for (const item of data.items) {
    doc.text(item.item_name, 56, y, { width: 290 });
    doc.text(String(item.quantity || 1), 360, y);
    doc.text(`Rs. ${(item.unit_price * (item.quantity || 1)).toFixed(2)}`, 440, y, { align: 'right', width: 95 });
    y += 22;
  }

  y += 10;
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#E2E8F0').lineWidth(1).stroke();
  y += 14;
  doc.fontSize(10).fillColor('#475569');
  doc.text(`Subtotal: Rs. ${data.subtotal.toFixed(2)}`, 360, y, { align: 'right', width: 175 });
  y += 18;
  doc.text(`Home Collection Fee: Rs. ${data.homeCollectionFee.toFixed(2)}`, 360, y, { align: 'right', width: 175 });
  y += 18;
  doc.fillColor('#16A34A').text(`Catalog Discount Saved: -Rs. ${data.discountAmount.toFixed(2)}`, 340, y, { align: 'right', width: 195 });
  y += 22;
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#0F172A').text(`Total Paid: Rs. ${data.totalAmount.toFixed(2)}`, 340, y, { align: 'right', width: 195 });

  doc.font('Helvetica').fontSize(8.5).fillColor('#64748B').text(
    'Note: Please verify any fasting or preparation instructions with a qualified diagnostic provider prior to collection.',
    48,
    736,
    { width: 499 }
  );

  doc.end();
}
