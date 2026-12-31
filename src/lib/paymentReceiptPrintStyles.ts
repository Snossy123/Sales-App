export const PAYMENT_RECEIPT_PRINT_CSS = `
html,
body {
  margin: 0;
  padding: 0;
  width: 100%;
  background: #fff;
  color: #0f2042;
  font-family: 'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.payment-receipt {
  width: 70mm;
  max-width: 100%;
  margin: 0 auto;
  padding: 1mm;
  background: #fff;
  color: #0f2042;
  font-size: 9pt;
  line-height: 1.4;
  direction: rtl;
  text-align: center;
  box-sizing: border-box;
}

.pr-frame {
  position: relative;
  border: 0.7mm solid #e30613;
  padding: 0.7mm;
  background: #fff;
  box-sizing: border-box;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pr-corner {
  position: absolute;
  width: 6mm;
  height: 6mm;
  pointer-events: none;
  z-index: 2;
  overflow: visible;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pr-corner-tl { top: -0.7mm; left: -0.7mm; }
.pr-corner-tr { top: -0.7mm; right: -0.7mm; transform: scaleX(-1); }
.pr-corner-bl { bottom: -0.7mm; left: -0.7mm; transform: scaleY(-1); }
.pr-corner-br { bottom: -0.7mm; right: -0.7mm; transform: scale(-1, -1); }

.pr-inner-frame {
  border: 0.25mm solid #000;
  padding: 4mm 2.6mm 3.2mm;
  background: #fff;
  box-sizing: border-box;
}

.pr-header { margin-bottom: 2.5mm; }

.pr-logo {
  max-height: 14mm;
  max-width: 36mm;
  object-fit: contain;
  margin: 0 auto 1.5mm;
  display: block;
}

.pr-org-name {
  font-size: 13pt;
  font-weight: 800;
  color: #0f2042;
  margin: 0;
  line-height: 1.25;
}

.pr-org-phone {
  font-size: 8.5pt;
  color: #1f3358;
  margin: 1mm 0 0;
  font-weight: 600;
}

.pr-ribbon-wrap {
  text-align: center;
  margin: 2.8mm 0 3.8mm;
}

.pr-ribbon-group {
  position: relative;
  display: inline-block;
}

.pr-ribbon {
  position: relative;
  z-index: 2;
  margin: 0;
  padding: 1.5mm 5.5mm;
  min-width: 34mm;
  background: #0f2042 !important;
  color: #fff !important;
  font-size: 12pt;
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: 0.2px;
  border: 1px solid #0f2042;
  box-shadow: inset 0 0 0 1px #fff;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pr-ribbon-tail {
  position: absolute;
  top: 1.5mm;
  bottom: -1.5mm;
  width: 7.5mm;
  background: #0f2042 !important;
  z-index: 1;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pr-ribbon-tail-right {
  right: -5.5mm;
  clip-path: polygon(0 0, 100% 0, 72% 50%, 100% 100%, 0 100%);
}

.pr-ribbon-tail-left {
  left: -5.5mm;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%, 28% 50%);
}

.pr-ribbon--reversal,
.pr-ribbon-tail--reversal,
.pr-amount-badge--reversal,
.pr-amount-badge-inner--reversal {
  background: #b91c1c !important;
  border-color: #b91c1c !important;
}

.pr-copy-badge {
  display: inline-block;
  margin-top: 2.2mm;
  padding: 0.6mm 2.8mm;
  border: 1px solid #0f2042;
  border-radius: 999px;
  font-size: 7.5pt;
  font-weight: 800;
  color: #0f2042;
  background: #f3f4f6;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pr-meta {
  text-align: right;
  font-size: 9pt;
  margin: 0 0 3mm;
}

.pr-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 2mm;
  padding: 1mm 0;
  border-bottom: 1px dotted #c6cedb;
}

.pr-row:last-child { border-bottom: none; }

.pr-row dt {
  color: #0f2042;
  font-weight: 800;
  flex-shrink: 0;
  white-space: nowrap;
}

.pr-row dd {
  margin: 0;
  text-align: left;
  color: #0f2042;
  font-weight: 700;
  word-break: break-word;
  font-variant-numeric: tabular-nums;
}

.pr-alloc-block {
  padding: 1.2mm 0;
  border-bottom: 1px dotted #c6cedb;
}

.pr-alloc-heading {
  font-weight: 800;
  color: #0f2042;
  margin-bottom: 0.8mm;
}

.pr-alloc-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 2mm;
  font-size: 8.5pt;
  font-weight: 700;
  color: #0f2042;
  padding: 0.4mm 1.5mm;
  font-variant-numeric: tabular-nums;
}

.pr-line-item {
  padding: 0.8mm 1mm;
  border-bottom: 1px dashed #d5dce7;
}

.pr-line-item:last-child {
  border-bottom: none;
}

.pr-line-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 2mm;
  font-size: 8.4pt;
  font-weight: 800;
  color: #0f2042;
  font-variant-numeric: tabular-nums;
}

.pr-line-sub {
  margin-top: 0.3mm;
  font-size: 7.4pt;
  font-weight: 600;
  color: #1f3358;
  text-align: right;
  word-break: break-word;
}

.pr-transfer-block {
  padding: 1.2mm 0;
  border-bottom: 1px dotted #c6cedb;
}

.pr-transfer-heading {
  font-weight: 800;
  color: #0f2042;
  margin-bottom: 0.8mm;
}

.pr-transfer-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 2mm;
  font-size: 8.5pt;
  font-weight: 700;
  color: #0f2042;
  padding: 0.5mm 1.5mm;
  font-variant-numeric: tabular-nums;
}

.pr-transfer-label {
  flex-shrink: 0;
  font-weight: 800;
  white-space: nowrap;
}

.pr-transfer-val {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: left;
  gap: 0.3mm;
  word-break: break-word;
}

.pr-transfer-sub {
  font-size: 8pt;
  font-weight: 600;
  color: #1f3358;
}

.pr-nowrap {
  white-space: nowrap;
}

.pr-amount-badge {
  margin: 3mm 0 2.2mm;
  padding: 1mm;
  background: #0f2042 !important;
  color: #fff !important;
  border-radius: 2mm;
  position: relative;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pr-amount-badge-inner {
  border: 1px solid #fff;
  border-radius: 1.3mm;
  padding: 2mm 2.5mm;
  background: #0f2042 !important;
  color: #fff !important;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pr-amount-label {
  font-size: 9pt;
  font-weight: 700;
  color: #fff !important;
  margin: 0 0 0.8mm;
}

.pr-amount-value {
  font-size: 16pt;
  font-weight: 900;
  color: #fff !important;
  margin: 0;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.pr-remaining-box {
  margin: 0 0 2.8mm;
  padding: 1.6mm 2.5mm;
  border: 1.2px solid #0f2042;
  border-radius: 1.2mm;
  background: #fff;
  text-align: right;
}

.pr-remaining-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 2mm;
  font-size: 8.8pt;
  color: #0f2042;
  font-weight: 700;
  padding: 0.5mm 0;
  font-variant-numeric: tabular-nums;
}

.pr-remaining-row strong {
  font-weight: 900;
  color: #0f2042;
}

.pr-footer {
  margin-top: 2.5mm;
  padding-top: 2.2mm;
  border-top: 1.2px dashed #0f2042;
  font-size: 8.5pt;
  color: #0f2042;
}

.pr-footer-highlight {
  font-size: 10pt;
  font-weight: 800;
  color: #0f2042;
  margin: 0 0 0.8mm;
}

.pr-star {
  font-size: 10pt;
  margin-right: 1mm;
}

.pr-footer-note {
  font-size: 7.8pt;
  color: #1f3358;
  margin: 0 0 1.8mm;
}

.pr-support-line {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1.5mm;
  flex-wrap: wrap;
  padding-top: 1.2mm;
  border-top: 1px dotted #9aa6ba;
  font-size: 8pt;
  font-weight: 700;
  color: #0f2042;
}

.pr-support-num {
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

@media print {
  @page { margin: 0; size: 72mm auto; }
  html, body { width: 100%; }
  .payment-receipt { width: 70mm; max-width: 100%; margin: 0 auto; }
  .pr-sheet { display: block; page-break-inside: avoid; break-inside: avoid; }
  .pr-sheet:not(:last-child) { page-break-after: always; break-after: page; }
}
`
