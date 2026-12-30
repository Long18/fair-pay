import type { jsPDF } from "jspdf";
import { format } from "date-fns";
import fontUrl from "../../../api/_lib/og-assets/google-sans-flex-700.ttf?url";

export interface PDFExportOptions {
  title: string;
  dateRange: { start: Date; end: Date };
  chartElements?: HTMLElement[];
  tables?: {
    title: string;
    headers: string[];
    rows: string[][];
  }[];
  summary?: {
    label: string;
    value: string;
  }[];
}

/** html2canvas cannot read the oklch colours of our theme, so the copy it draws gets plain ones. */
function replaceThemeColors(copy: Document, element: HTMLElement) {
  const pixel = copy.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!pixel) return;
  const plain = (color: string) => {
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = color;
    pixel.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
    return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
  };
  const properties = ["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "text-decoration-color", "-webkit-text-stroke-color"];
  for (const node of [copy.documentElement, copy.body, element, ...element.querySelectorAll<HTMLElement | SVGElement>("*")]) {
    const style = copy.defaultView?.getComputedStyle(node);
    if (!style) continue;
    const colors = properties.map((property) => [property, plain(style.getPropertyValue(property))]);
    for (const [property, color] of colors) node.style.setProperty(property, color, "important");
    node.style.setProperty("box-shadow", "none", "important");
  }
}

/** The fonts built into PDF have no Vietnamese letters. */
async function addVietnameseFont(pdf: jsPDF) {
  const response = await fetch(fontUrl);
  if (!response.ok) throw new Error(`Font: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  pdf.addFileToVFS("report.ttf", binary);
  pdf.addFont("report.ttf", "report", "normal");
  pdf.setFont("report", "normal");
}

export async function exportToPDF(options: PDFExportOptions): Promise<void> {
  const { title, dateRange, chartElements = [], tables = [], summary = [] } = options;

  const [{ default: PDF }, { default: html2canvas }] = await Promise.all([
    import("jspdf"),
    import("html2canvas"),
  ]);
  const pdf = new PDF("p", "mm", "a4");
  await addVietnameseFont(pdf);
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 15;
  let yPosition = margin;

  pdf.setFontSize(20);
  pdf.text(title, margin, yPosition);
  yPosition += 10;

  pdf.setFontSize(10);
  pdf.setTextColor(100);
  pdf.text(
    `Period: ${format(dateRange.start, "MMM d, yyyy")} - ${format(dateRange.end, "MMM d, yyyy")}`,
    margin,
    yPosition
  );
  yPosition += 10;

  pdf.setTextColor(0);

  if (summary.length > 0) {
    pdf.setFontSize(14);
    pdf.text("Summary", margin, yPosition);
    yPosition += 8;

    pdf.setFontSize(10);
    summary.forEach((item) => {
      if (yPosition > pageHeight - margin) {
        pdf.addPage();
        yPosition = margin;
      }

      pdf.text(`${item.label}:`, margin, yPosition);
      pdf.text(item.value, pageWidth - margin - 50, yPosition);
      yPosition += 6;
    });

    yPosition += 5;
  }

  for (const chartElement of chartElements) {
    if (yPosition > pageHeight - 100) {
      pdf.addPage();
      yPosition = margin;
    }

    try {
      const canvas = await html2canvas(chartElement, {
        scale: 2,
        backgroundColor: "#ffffff",
        onclone: replaceThemeColors,
      });

      const imgData = canvas.toDataURL("image/png");
      const imgWidth = pageWidth - 2 * margin;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      if (yPosition + imgHeight > pageHeight - margin) {
        pdf.addPage();
        yPosition = margin;
      }

      pdf.addImage(imgData, "PNG", margin, yPosition, imgWidth, imgHeight);
      yPosition += imgHeight + 10;
    } catch (error) {
      console.error("Error converting chart to image:", error);
    }
  }

  tables.forEach((table) => {
    if (yPosition > pageHeight - 50) {
      pdf.addPage();
      yPosition = margin;
    }

    pdf.setFontSize(14);
    pdf.text(table.title, margin, yPosition);
    yPosition += 8;

    pdf.setFontSize(9);
    const colWidth = (pageWidth - 2 * margin) / table.headers.length;

    pdf.setFillColor(240, 240, 240);
    pdf.rect(margin, yPosition - 5, pageWidth - 2 * margin, 7, "F");

    table.headers.forEach((header, index) => {
      pdf.text(header, margin + index * colWidth + 2, yPosition);
    });
    yPosition += 8;

    table.rows.forEach((row) => {
      if (yPosition > pageHeight - margin) {
        pdf.addPage();
        yPosition = margin;

        pdf.setFillColor(240, 240, 240);
        pdf.rect(margin, yPosition - 5, pageWidth - 2 * margin, 7, "F");
        table.headers.forEach((header, index) => {
          pdf.text(header, margin + index * colWidth + 2, yPosition);
        });
        yPosition += 8;
      }

      row.forEach((cell, index) => {
        pdf.text(cell, margin + index * colWidth + 2, yPosition);
      });
      yPosition += 6;
    });

    yPosition += 10;
  });

  pdf.setFontSize(8);
  pdf.setTextColor(150);
  const footerText = `Generated on ${format(new Date(), "MMM d, yyyy HH:mm")}`;
  pdf.text(footerText, margin, pageHeight - 10);

  const fileName = `${title.replace(/\s+/g, "_")}_${format(new Date(), "yyyy-MM-dd")}.pdf`;
  pdf.save(fileName);
}
