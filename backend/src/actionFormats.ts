import { PassThrough } from "stream";
import PDFDocument from "pdfkit";
import pptxgen from "pptxgenjs";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import { strToU8, zipSync } from "fflate";

export type ExportFormat = "md" | "txt" | "csv" | "json" | "pdf" | "docx" | "xlsx" | "pptx";
export interface GeneratedFile { extension: ExportFormat; mime: string; data: Buffer; }

function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("CSV_UNCLOSED_QUOTE");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim().length));
}

function toRows(content: string): string[][] {
  if (content.trimStart().startsWith("[") || content.trimStart().startsWith("{")) {
    try {
      const value: unknown = JSON.parse(content);
      const objects = Array.isArray(value) ? value : value && typeof value === "object" ? [value] : null;
      if (objects && objects.length && objects.every((item) => item && typeof item === "object" && !Array.isArray(item))) {
        const headers = [...new Set(objects.flatMap((item) => Object.keys(item as Record<string, unknown>)))];
        return [headers, ...objects.map((item) => headers.map((key) => {
          const cell = (item as Record<string, unknown>)[key];
          return cell == null ? "" : typeof cell === "object" ? JSON.stringify(cell) : String(cell);
        }))];
      }
    } catch { /* o usuário pode querer uma planilha com texto CSV; cai para parser CSV */ }
  }
  return parseCsv(content);
}

async function makePdf(content: string): Promise<Buffer> {
  const document = new PDFDocument({ size: "A4", margin: 52, info: { Title: "Documento CRISO.AI", Creator: "CRISO.AI" } });
  const chunks: Buffer[] = [];
  const output = new PassThrough();
  document.pipe(output);
  const result = new Promise<Buffer>((resolve, reject) => {
    output.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    output.on("end", () => resolve(Buffer.concat(chunks)));
    output.on("error", reject);
    document.on("error", reject);
  });
  document.font("Helvetica").fontSize(11).fillColor("#202820").text(content, { align: "left", lineGap: 3 });
  document.end();
  return result;
}

async function makeDocx(content: string): Promise<Buffer> {
  const paragraphs = content.split(/\r?\n/).map((line, index) => {
    if (index === 0 && /^#\s+/.test(line)) return new Paragraph({ text: line.replace(/^#\s+/, ""), heading: HeadingLevel.TITLE });
    if (/^#{2,3}\s+/.test(line)) return new Paragraph({ text: line.replace(/^#{2,3}\s+/, ""), heading: HeadingLevel.HEADING_1 });
    if (/^[-*]\s+/.test(line)) return new Paragraph({ text: line.replace(/^[-*]\s+/, ""), bullet: { level: 0 } });
    return new Paragraph({ text: line || " " });
  });
  return Packer.toBuffer(new Document({ creator: "CRISO.AI", title: "Documento CRISO.AI", sections: [{ children: paragraphs }] }));
}

async function makeXlsx(content: string): Promise<Buffer> {
  const rows = toRows(content);
  if (!rows.length) throw new Error("XLSX_EMPTY");
  if (rows.length > 10_001 || rows.some((row) => row.length > 200)) throw new Error("XLSX_TOO_LARGE");
  const xml = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  const colName = (n: number) => { let out = ""; for (n++; n; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + (n - 1) % 26) + out; return out; };
  const lastColumn = colName(Math.max(0, ...rows.map((row) => row.length)) - 1);
  const sheetRows = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, colIndex) => `<c r="${colName(colIndex)}${rowIndex + 1}" t="inlineStr"${rowIndex === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xml(String(value).slice(0, 32_000))}</t></is></c>`).join("")}</row>`).join("");
  const entries: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="Dados" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF185C3A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`),
    "xl/worksheets/sheet1.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="${Math.max(1, rows.reduce((max, row) => Math.max(max, row.length), 0))}" width="22" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:${lastColumn}${rows.length}"/></worksheet>`),
  };
  return Buffer.from(zipSync(entries, { level: 6 }));
}

async function makePptx(content: string): Promise<Buffer> {
  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "CRISO.AI";
  pptx.subject = "Apresentação gerada pela Central de Ações";
  pptx.theme = { headFontFace: "Aptos Display", bodyFontFace: "Aptos" };
  const lines = content.split(/\r?\n/);
  const title = lines.find((line) => line.trim())?.replace(/^#\s*/, "").slice(0, 150) || "Apresentação";
  const sections: Array<{ heading: string; lines: string[] }> = [];
  let current = { heading: title, lines: [] as string[] };
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (/^#{1,3}\s+/.test(line) && current.lines.length) { sections.push(current); current = { heading: line.replace(/^#{1,3}\s+/, "").slice(0, 120), lines: [] }; }
    else if (line) current.lines.push(line.replace(/^[-*]\s+/, "").slice(0, 500));
    if (current.lines.length >= 10) { sections.push(current); current = { heading: "Continuação", lines: [] }; }
  }
  if (current.lines.length || !sections.length) sections.push(current);
  const cover = pptx.addSlide();
  cover.background = { color: "F1F6F1" };
  cover.addText(title, { x: 0.8, y: 2.25, w: 11.7, h: 1.25, fontFace: "Aptos Display", fontSize: 32, bold: true, color: "185C3A", breakLine: false, valign: "middle" });
  cover.addText("CRISO.AI · Central de Ações", { x: 0.85, y: 3.7, w: 11.4, h: 0.4, fontFace: "Aptos", fontSize: 13, color: "65736A" });
  for (const section of sections) {
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    slide.addText(section.heading, { x: 0.65, y: 0.45, w: 12, h: 0.65, fontFace: "Aptos Display", fontSize: 25, bold: true, color: "185C3A" });
    if (section.lines.length) slide.addText(section.lines.map((text) => ({ text, options: { bullet: { indent: 16 }, hanging: 4, breakLine: true } })), { x: 0.9, y: 1.4, w: 11.5, h: 5.2, fontFace: "Aptos", fontSize: 18, color: "26342B", paraSpaceAfter: 14, breakLine: false, valign: "top", margin: 0.05 });
  }
  return Buffer.from(await pptx.write({ outputType: "nodebuffer" } as any) as ArrayBuffer);
}

const MIME: Record<ExportFormat, string> = {
  md: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8", csv: "text/csv; charset=utf-8", json: "application/json; charset=utf-8",
  pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export async function generateActionFile(format: ExportFormat, content: string): Promise<GeneratedFile> {
  let data: Buffer;
  if (format === "pdf") data = await makePdf(content);
  else if (format === "docx") data = await makeDocx(content);
  else if (format === "xlsx") data = await makeXlsx(content);
  else if (format === "pptx") data = await makePptx(content);
  else data = Buffer.from(content, "utf8");
  if (data.length > 5_000_000) throw new Error("ARTIFACT_TOO_LARGE");
  return { extension: format, mime: MIME[format], data };
}
