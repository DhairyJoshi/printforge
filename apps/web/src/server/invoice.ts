import PDFDocument from "pdfkit";
import { formatInrFromPaise } from "@printforge/domain";

export interface InvoicePdfInput {
  orderNumber: string;
  createdAt: Date;
  paidAt: Date | null;
  currency: string;
  taxLabel: string;
  taxRate: string;
  subtotalExTaxPaise: number;
  discountTotalPaise: number;
  taxAmountPaise: number;
  totalIncTaxPaise: number;
  customerName: string;
  customerEmail: string;
  gstin?: string | null;
  items: readonly {
    productName: string;
    quantity: number;
    unitPriceExTaxPaise: number;
    volumeDiscountPct: string;
    lineTotalExTaxPaise: number;
    configSnapshotJson: Record<string, unknown>;
  }[];
}

export function generateInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: `PrintForge Invoice ${input.orderNumber}`,
        Producer: "PrintForge Accounting",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const taxPct = Math.round(Number(input.taxRate) * 100);

    doc
      .font("Helvetica-Bold")
      .fontSize(20)
      .fillColor("#18181B")
      .text("PRINTFORGE", 48, 48);
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#71717A")
      .text("Six-Division Web-to-Print Manufacturing · Xero-Ready Tax Invoice", 48, 72);

    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#3D3BF3")
      .text(input.paidAt ? "PAID RECEIPT / TAX INVOICE" : "PROFORMA QUOTE", 340, 48, {
        align: "right",
        width: 207,
      });

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#18181B")
      .text(`Invoice #: ${input.orderNumber}`, 340, 68, { align: "right", width: 207 })
      .text(`Date: ${input.createdAt.toISOString().slice(0, 10)}`, 340, 82, {
        align: "right",
        width: 207,
      });

    doc.moveTo(48, 106).lineTo(547, 106).strokeColor("#E4E4E7").stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#71717A")
      .text("BILLED TO", 48, 122);
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#18181B")
      .text(input.customerName, 48, 136);
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#3F3F46")
      .text(input.customerEmail, 48, 152);
    if (input.gstin) {
      doc.text(`GSTIN: ${input.gstin}`, 48, 166);
    }

    let y = 205;
    doc.rect(48, y, 499, 24).fill("#F4F4F0");
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#18181B")
      .text("ITEM & SPECS", 56, y + 7)
      .text("QTY", 300, y + 7, { width: 50, align: "right" })
      .text("UNIT (EX-GST)", 360, y + 7, { width: 85, align: "right" })
      .text("AMOUNT", 455, y + 7, { width: 84, align: "right" });

    y += 32;
    for (const item of input.items) {
      const w = item.configSnapshotJson.widthMm ?? "-";
      const h = item.configSnapshotJson.heightMm ?? "-";
      const mat = item.configSnapshotJson.materialId ?? "standard";

      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#18181B")
        .text(item.productName, 56, y, { width: 235 });
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#71717A")
        .text(
          `${w}x${h}mm · ${String(mat)} · Discount ${item.volumeDiscountPct}%`,
          56,
          y + 14,
          { width: 235 },
        );

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#18181B")
        .text(String(item.quantity), 300, y + 4, { width: 50, align: "right" })
        .text(formatInrFromPaise(item.unitPriceExTaxPaise), 360, y + 4, {
          width: 85,
          align: "right",
        })
        .text(formatInrFromPaise(item.lineTotalExTaxPaise), 455, y + 4, {
          width: 84,
          align: "right",
        });

      y += 38;
      doc.moveTo(48, y - 6).lineTo(547, y - 6).strokeColor("#F4F4F5").stroke();
    }

    y += 14;
    const drawTotalRow = (label: string, value: string, bold = false) => {
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(bold ? 11 : 9.5)
        .fillColor(bold ? "#18181B" : "#52525B")
        .text(label, 330, y, { width: 115, align: "right" })
        .fillColor("#18181B")
        .text(value, 455, y, { width: 84, align: "right" });
      y += bold ? 22 : 18;
    };

    if (input.discountTotalPaise > 0) {
      drawTotalRow(
        "Volume Savings",
        `-${formatInrFromPaise(input.discountTotalPaise)}`,
      );
    }
    drawTotalRow("Subtotal (ex-GST)", formatInrFromPaise(input.subtotalExTaxPaise));
    drawTotalRow(
      `${input.taxLabel} (${taxPct}%)`,
      formatInrFromPaise(input.taxAmountPaise),
    );
    drawTotalRow(
      `Total (${input.currency})`,
      formatInrFromPaise(input.totalIncTaxPaise),
      true,
    );

    doc.end();
  });
}
