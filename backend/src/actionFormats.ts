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
  const document = new PDFDocument({ size: "A4", layout: "landscape", margin: 52, info: { Title: "Documento CRISO.AI", Creator: "CRISO.AI" } });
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

export type PdfStyle = "editorial" | "executivo" | "minimalista" | "moderno";
export type PdfPalette = "azul" | "verde" | "vermelho" | "roxo" | "laranja" | "rosa" | "grafite";
export interface PdfDesign { style?: PdfStyle; palette?: PdfPalette }
export const PDF_STYLES: PdfStyle[] = ["editorial", "executivo", "minimalista", "moderno"];
export const PDF_PALETTE_NAMES: PdfPalette[] = ["azul", "verde", "vermelho", "roxo", "laranja", "rosa", "grafite"];

const PDF_PALETTES: Record<PdfPalette, { forest: string; accent: string; mint: string; paper: string; ink: string; muted: string; line: string }> = {
  azul: { forest: "#0F2A4A", accent: "#4DA3FF", mint: "#D6E9FF", paper: "#F3F8FF", ink: "#1B2B3F", muted: "#62748A", line: "#D3E0F0" },
  verde: { forest: "#12402B", accent: "#58C27D", mint: "#D9F3E2", paper: "#F4FBF6", ink: "#1F3328", muted: "#5E7466", line: "#D3E8DA" },
  vermelho: { forest: "#5A1620", accent: "#FF5A5F", mint: "#FFDADB", paper: "#FFF6F6", ink: "#3A1E22", muted: "#7C6266", line: "#F0D6D8" },
  roxo: { forest: "#3A1F66", accent: "#A78BFA", mint: "#E9E1FF", paper: "#FAF8FF", ink: "#2D2347", muted: "#6F6890", line: "#E3DCF5" },
  laranja: { forest: "#5A2D0C", accent: "#FF9A3D", mint: "#FFE6CC", paper: "#FFF9F2", ink: "#3C2A1B", muted: "#7D6A58", line: "#F0DEC8" },
  rosa: { forest: "#5C1D45", accent: "#FF7AB6", mint: "#FFDDEC", paper: "#FFF7FB", ink: "#3E2234", muted: "#80667A", line: "#F1D9E6" },
  grafite: { forest: "#202428", accent: "#C9A24B", mint: "#ECE6D6", paper: "#F7F7F5", ink: "#25282C", muted: "#6B7075", line: "#DEDEDA" },
};

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Valida um design vindo do cliente: só aceita nomes conhecidos. */
export function normalizePdfDesign(raw: unknown): PdfDesign {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const style = PDF_STYLES.find((item) => item === input.style);
  const palette = PDF_PALETTE_NAMES.find((item) => item === input.palette);
  return { ...(style ? { style } : {}), ...(palette ? { palette } : {}) };
}

/** Lê o estilo e a cor pedidos em texto livre ("em estilo executivo, azul"). */
export function detectPdfDesign(text: string): PdfDesign {
  const t = plain(text);
  const design: PdfDesign = {};
  if (/executiv|corporativ|formal|profissional|institucional|empresarial/.test(t)) design.style = "executivo";
  else if (/minimalis|clean|limpo|sobri|enxuto/.test(t)) design.style = "minimalista";
  else if (/modern|ousad|impactante|criativ|vibrante|colorid|jovem|arrojad/.test(t)) design.style = "moderno";
  else if (/editorial|revista|classico|elegante|ilustrad/.test(t)) design.style = "editorial";
  const colorWords: Array<[RegExp, PdfPalette]> = [
    [/\bazul|azuis\b/, "azul"], [/\bverde/, "verde"], [/\bvermelh|\brubro/, "vermelho"], [/\broxo|\blilas|\bviolet/, "roxo"],
    [/\blaranja/, "laranja"], [/\brosa\b|\bpink/, "rosa"], [/\bgrafite|\bpreto|\bcinza|\bdourad|\bsobrio escuro/, "grafite"],
  ];
  const found = colorWords.find(([re]) => re.test(t));
  if (found) design.palette = found[1];
  return design;
}

/** Gera uma página de capa ilustrada e páginas internas diagramadas para a prévia final do relatório. */
export async function generateDesignedReportPdf(title: string, content: string, design: PdfDesign = {}): Promise<Buffer> {
  const style: PdfStyle = design.style ?? "editorial";
  const document = new PDFDocument({ size: "A4", layout: "landscape", margin: 52, bufferPages: true, info: { Title: title, Creator: "CRISO.AI" } });
  const chunks: Buffer[] = [];
  const output = new PassThrough();
  document.pipe(output);
  const result = new Promise<Buffer>((resolve, reject) => {
    output.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    output.on("end", () => resolve(Buffer.concat(chunks)));
    output.on("error", reject);
    document.on("error", reject);
  });

  const pageWidth = document.page.width;
  const pageHeight = document.page.height;
  const margin = 52;
  const contentWidth = pageWidth - margin * 2;
  // A4 horizontal: rodapé e limite de conteúdo calculados pela altura real da página.
  const footerY = pageHeight - 78;
  const bottomLimit = pageHeight - 96;
  const normalizedTitle = title.replace(/[\r\n\u0000-\u001f]/g, " ").trim().slice(0, 140) || "Relatório socioambiental";
  const normalizeSubject = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const titleSubject = normalizeSubject(normalizedTitle);
  const subject = normalizeSubject(`${normalizedTitle} ${content.slice(0, 2000)}`);
  const themes = [
    { match: /oceano|marinho|litoral|agua|rios|mares|bacia hidrografica/, name: "Oceano e águas", motif: "ocean", forest: "#082F49", accent: "#22D3EE", mint: "#CFFAFE", paper: "#F0FDFF", ink: "#16333D", muted: "#58707A", line: "#CBE8EE", display: "Times-Bold", body: "Helvetica" },
    { match: /cidade|urbano|mobilidade|transporte|moradia|arquitetura|territorio urbano/, name: "Cidades", motif: "city", forest: "#20283A", accent: "#F6C453", mint: "#FFF0C2", paper: "#FFFCF4", ink: "#2D3440", muted: "#717783", line: "#E9DFC3", display: "Helvetica-Bold", body: "Times-Roman" },
    { match: /energia|solar|eolica|renovavel|eletricidade|transicao energetica/, name: "Energia", motif: "energy", forest: "#29245B", accent: "#FFC857", mint: "#FFF1C9", paper: "#FBFAFF", ink: "#302C49", muted: "#74708A", line: "#E4DDF8", display: "Times-Bold", body: "Helvetica" },
    { match: /reciclagem|residuos|lixo|compostagem|economia circular/, name: "Resíduos e reciclagem", motif: "reuse", forest: "#174D68", accent: "#F28C52", mint: "#FFE2CF", paper: "#F7FCFE", ink: "#253943", muted: "#687B83", line: "#D4E5E9", display: "Courier-Bold", body: "Helvetica" },
    { match: /clima|aquecimento|mudancas climaticas|emissoes|carbono|secas|enchentes|eventos extremos/, name: "Clima", motif: "nature", forest: "#512D38", accent: "#FF7B54", mint: "#FFE0D5", paper: "#FFF9F6", ink: "#3F3034", muted: "#7B686C", line: "#EED9D5", display: "Helvetica-Bold", body: "Times-Roman" },
    { match: /biodiversidade|fauna|flora|floresta|amazonia|mata atlantica|natureza|conservacao|desmatamento/, name: "Biodiversidade", motif: "nature", forest: "#294B35", accent: "#B6D17A", mint: "#EAF2D4", paper: "#FBFCF5", ink: "#303D32", muted: "#687568", line: "#DCE6CC", display: "Times-Bold", body: "Helvetica" },
    { match: /justica|social|comunidade|povos|trabalho|desigualdade|educacao|saude|direitos|inclusao/, name: "Sociedade", motif: "people", forest: "#4B285B", accent: "#F28BB3", mint: "#FFE0EC", paper: "#FFF9FC", ink: "#382C3B", muted: "#7B6A7D", line: "#EAD9E6", display: "Times-Bold", body: "Helvetica" },
  ];
  const baseTheme = themes.find((candidate) => candidate.match.test(titleSubject)) ?? themes.find((candidate) => candidate.match.test(subject)) ?? { name: "Editorial contemporâneo", motif: "editorial", forest: "#263B5A", accent: "#F2A65A", mint: "#FFE8CB", paper: "#F8FAFD", ink: "#283447", muted: "#69778A", line: "#DCE4EF", display: "Helvetica-Bold", body: "Times-Roman" };
  const theme = { ...baseTheme, ...(design.palette ? PDF_PALETTES[design.palette] : {}) };
  const colors = theme;
  const accent = theme.accent;
  const bodyBold = theme.body === "Times-Roman" ? "Times-Bold" : theme.body === "Courier" ? "Courier-Bold" : "Helvetica-Bold";
  const stripMarkdown = (value: string) => value
    .replace(/^#{1,6}\s+/, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 — $2")
    .replace(/[*_~`]/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // Capa: o estilo escolhe a composição; o tema (assunto) e a paleta escolhem as cores.
  const dateText = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(new Date());
  const firstParagraph = content.split(/\r?\n/).filter((line) => !/^\s*#{1,6}\s/.test(line)).map(stripMarkdown).find((line) => line.length > 45) || "Uma visão clara, prática e fundamentada para compreender desafios e caminhos de transformação.";
  const drawMotif = (cx: number, cy: number) => {
    document.fillColor(colors.mint).circle(cx, cy, 76).fill();
    document.lineWidth(2).strokeColor(accent);
    if (theme.motif === "ocean") {
      for (let i = 0; i < 3; i++) document.moveTo(cx - 53, cy - 25 + i * 25).bezierCurveTo(cx - 25, cy - 43 + i * 25, cx - 10, cy - 7 + i * 25, cx + 12, cy - 25 + i * 25).bezierCurveTo(cx + 29, cy - 38 + i * 25, cx + 41, cy - 12 + i * 25, cx + 53, cy - 20 + i * 25).stroke();
    } else if (theme.motif === "city") {
      document.fillColor(accent).rect(cx - 51, cy - 20, 27, 74).fill().rect(cx - 18, cy - 45, 35, 99).fill().rect(cx + 23, cy - 8, 28, 62).fill();
      document.fillColor(colors.forest);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) document.rect(cx - 11 + col * 15, cy - 34 + row * 20, 6, 8).fill();
    } else if (theme.motif === "energy") {
      document.fillColor(accent).circle(cx, cy - 9, 27).fill();
      for (let i = 0; i < 8; i++) { const angle = i * Math.PI / 4; document.moveTo(cx + Math.cos(angle) * 39, cy - 9 + Math.sin(angle) * 39).lineTo(cx + Math.cos(angle) * 53, cy - 9 + Math.sin(angle) * 53).stroke(); }
      document.fillColor(colors.forest).moveTo(cx - 43, cy + 22).lineTo(cx + 42, cy + 22).lineTo(cx + 53, cy + 52).lineTo(cx - 34, cy + 52).closePath().fill();
      document.strokeColor(colors.mint).lineWidth(1).moveTo(cx - 10, cy + 23).lineTo(cx - 4, cy + 51).moveTo(cx + 15, cy + 23).lineTo(cx + 20, cy + 51).moveTo(cx - 39, cy + 37).lineTo(cx + 47, cy + 37).stroke();
    } else if (theme.motif === "people") {
      for (const [dx, scale] of [[-34, 0.8], [0, 1.05], [34, 0.8]] as const) {
        document.fillColor(accent).circle(cx + dx, cy - 22 * scale, 15 * scale).fill();
        document.fillColor(dx === 0 ? colors.forest : accent).roundedRect(cx + dx - 19 * scale, cy + 1, 38 * scale, 42 * scale, 12).fill();
      }
    } else if (theme.motif === "reuse") {
      for (let i = 0; i < 3; i++) {
        document.save().translate(cx, cy).rotate(i * 120).fillColor(accent);
        document.moveTo(-27, -39).lineTo(8, -39).lineTo(8, -49).lineTo(32, -27).lineTo(8, -6).lineTo(8, -17).lineTo(-27, -17).closePath().fill();
        document.restore();
      }
    } else if (theme.motif === "nature") {
      document.lineWidth(2).strokeColor(colors.forest).moveTo(cx - 37, cy + 47).bezierCurveTo(cx - 19, cy + 20, cx + 12, cy - 2, cx + 36, cy - 43).stroke();
      for (const [x, y, rotation] of [[-26, 24, -42], [-7, 7, 34], [13, -15, -35], [28, -34, 37]] as const) {
        document.save().translate(cx + x, cy + y).rotate(rotation);
        document.fillColor(accent).ellipse(0, 0, 12, 25).fill();
        document.restore();
      }
    } else {
      document.ellipse(cx, cy, 67, 24).stroke();
      document.ellipse(cx, cy, 30, 67).stroke();
      document.circle(cx, cy, 8).fill(accent);
    }
  };
  document.save();
  if (style === "executivo") {
    document.rect(0, 0, pageWidth, pageHeight).fill("#FFFFFF");
    document.rect(0, 0, 250, pageHeight).fill(colors.forest);
    document.rect(250, 0, 6, pageHeight).fill(accent);
    document.font(theme.display).fontSize(11).fillColor(colors.mint).text("CRISO.AI", 36, 56, { characterSpacing: 2, lineBreak: false });
    document.moveTo(36, 80).lineTo(84, 80).lineWidth(2).strokeColor(accent).stroke();
    drawMotif(125, pageHeight / 2 + 10);
    document.font(theme.body).fontSize(9).fillColor(colors.mint).text(dateText, 36, pageHeight - 56, { width: 190, height: 12, lineBreak: false });
    document.font(theme.display).fontSize(10).fillColor(colors.muted).text(theme.name.toUpperCase(), 304, 150, { characterSpacing: 1.6, lineBreak: false });
    document.font(theme.display).fontSize(32).fillColor(colors.forest).text(normalizedTitle, 304, 176, { width: pageWidth - 304 - margin, height: 120, ellipsis: true, lineGap: 5 });
    document.moveTo(304, 306).lineTo(368, 306).lineWidth(3).strokeColor(accent).stroke();
    document.font(theme.body).fontSize(13).fillColor(colors.ink).text(firstParagraph.slice(0, 360), 304, 328, { width: pageWidth - 304 - margin - 40, height: 110, lineGap: 5, ellipsis: true });
  } else if (style === "minimalista") {
    document.rect(0, 0, pageWidth, pageHeight).fill("#FFFFFF");
    document.font(theme.display).fontSize(10).fillColor(colors.muted).text("CRISO.AI", margin, 52, { characterSpacing: 2, lineBreak: false });
    document.font(theme.display).fontSize(38).fillColor(colors.ink).text(normalizedTitle, margin, 180, { width: contentWidth * 0.78, height: 135, ellipsis: true, lineGap: 6 });
    document.rect(margin, 340, 56, 4).fill(accent);
    document.font(theme.body).fontSize(13).fillColor(colors.muted).text(firstParagraph.slice(0, 360), margin, 366, { width: contentWidth * 0.6, height: 90, lineGap: 5, ellipsis: true });
    document.font(theme.body).fontSize(9).fillColor(colors.muted).text(`${dateText}  ·  ${theme.name}`, margin, pageHeight - 56, { width: contentWidth * 0.6, height: 12, lineBreak: false });
    document.circle(pageWidth - margin - 14, pageHeight - 62, 14).fill(accent);
  } else if (style === "moderno") {
    document.rect(0, 0, pageWidth, pageHeight).fill(colors.forest);
    document.rect(540, 0, pageWidth - 540, pageHeight).fill(accent);
    document.fillColor("#FFFFFF").fillOpacity(0.18).circle(pageWidth - 30, 50, 150).fill();
    document.fillOpacity(1);
    drawMotif(691, pageHeight / 2);
    document.font(theme.display).fontSize(11).fillColor(colors.mint).text(`CRISO.AI  ·  ${theme.name.toUpperCase()}`, margin, 56, { characterSpacing: 1.2, lineBreak: false });
    document.font(theme.display).fontSize(30).fillColor("#FFFFFF").text(normalizedTitle, margin, 170, { width: 438, height: 112, ellipsis: true, lineGap: 5 });
    document.moveTo(margin, 291).lineTo(margin + 64, 291).lineWidth(3).strokeColor(accent).stroke();
    document.font(theme.body).fontSize(13).fillColor(colors.mint).text(firstParagraph.slice(0, 360), margin, 314, { width: 420, height: 92, lineGap: 5, ellipsis: true });
    document.font(theme.body).fontSize(10).fillColor(colors.mint).text(dateText, margin, pageHeight - 56, { width: 420, height: 14, lineBreak: false });
  } else {
    document.rect(0, 0, pageWidth, pageHeight).fill(colors.forest);
    document.fillColor(accent).fillOpacity(0.12).circle(pageWidth - 36, 100, 210).fill();
    document.fillColor("#FFFFFF").fillOpacity(0.10).circle(78, pageHeight - 96, 170).fill();
    document.fillOpacity(1);
    drawMotif(pageWidth - 150, 270);
    for (let i = 0; i < 4; i++) document.fillColor(i % 2 ? accent : colors.mint).circle(margin + i * 24, pageHeight - 84, 8 + (i % 2) * 3).fill();
    document.font(theme.display).fontSize(11).fillColor(colors.mint).text(`CRISO.AI  ·  ${theme.name.toUpperCase()}`, margin, 82, { characterSpacing: 1.2, lineBreak: false });
    document.font(theme.display).fontSize(30).fillColor("#FFFFFF").text(normalizedTitle, margin, 160, { width: contentWidth - 240, height: 112, ellipsis: true, lineGap: 5 });
    document.moveTo(margin, 271).lineTo(margin + 64, 271).lineWidth(3).strokeColor(accent).stroke();
    document.font(theme.body).fontSize(13).fillColor(colors.mint).text(firstParagraph.slice(0, 360), margin, 294, { width: Math.min(contentWidth * 0.72, 480), height: 92, lineGap: 5, ellipsis: true });
    document.font(theme.body).fontSize(10).fillColor(colors.mint).text(`Pesquisa preparada em ${dateText}`, margin + 112, pageHeight - 86, { width: contentWidth - 112, height: 14, lineBreak: false });
  }
  document.restore();

  const withToc = content.split(/\r?\n/).filter((line) => /^##\s+/.test(line.trim())).length >= 3;
  const tocEntries: Array<{ text: string; page: number }> = [];
  document.addPage({ size: "A4", layout: "landscape", margin });
  if (withToc) document.addPage({ size: "A4", layout: "landscape", margin }); // a primeira fica reservada para o sumário
  const drawRunningHeader = () => {
    if (style === "executivo") {
      document.rect(0, 0, pageWidth, 5).fill(colors.forest);
      document.font(theme.display).fontSize(8).fillColor(colors.muted).text("CRISO.AI", margin, 25, { characterSpacing: 1, lineBreak: false });
      document.text(normalizedTitle.slice(0, 80), margin, 25, { width: contentWidth, align: "right", lineBreak: false });
      document.moveTo(margin, 42).lineTo(pageWidth - margin, 42).lineWidth(0.6).strokeColor(colors.forest).stroke();
    } else if (style === "minimalista") {
      document.font(theme.display).fontSize(8).fillColor(colors.muted).text("CRISO.AI", margin, 25, { characterSpacing: 1.5, lineBreak: false });
      document.circle(pageWidth - margin - 3, 28, 3).fill(accent);
    } else if (style === "moderno") {
      document.rect(0, 0, pageWidth, 24).fill(colors.forest);
      document.rect(0, 0, 100, 24).fill(accent);
      document.font(theme.display).fontSize(8).fillColor(colors.forest).text("CRISO.AI", margin, 8, { characterSpacing: 1.2, lineBreak: false });
      document.font(theme.display).fontSize(8).fillColor(colors.mint).text(normalizedTitle.slice(0, 80), 120, 8, { width: pageWidth - 120 - margin, align: "right", lineBreak: false });
    } else {
      document.rect(0, 0, pageWidth, 8).fill(accent);
      document.font(theme.display).fontSize(8).fillColor(colors.muted).text(`CRISO.AI  ·  ${theme.name.toUpperCase()}`, margin, 25, { characterSpacing: 0.7 });
      document.moveTo(margin, 42).lineTo(pageWidth - margin, 42).lineWidth(0.6).strokeColor(colors.line).stroke();
    }
    document.x = margin;
    document.y = 60;
  };
  drawRunningHeader();
  document.font(theme.display).fontSize(23).fillColor(colors.forest).text("Visão geral", { width: contentWidth, lineGap: 4, paragraphGap: 10 });
  document.moveDown(0.6);

  const ensureSpace = (height: number) => {
    if (document.y + height > bottomLimit) { document.addPage({ size: "A4", layout: "landscape", margin }); drawRunningHeader(); }
  };
  const parseTableRow = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => stripMarkdown(cell));
  const lines = content.split(/\r?\n/);
  let index = lines[0]?.startsWith("# ") ? 1 : 0;
  while (index < lines.length) {
    const raw = lines[index].trim();
    if (!raw) { index++; continue; }
    if (/^\|.*\|$/.test(raw)) {
      const tableRows: string[][] = [];
      while (index < lines.length && /^\|.*\|$/.test(lines[index].trim())) {
        const cells = parseTableRow(lines[index]);
        if (!cells.every((cell) => /^:?-{2,}:?$/.test(cell))) tableRows.push(cells);
        index++;
      }
      if (tableRows.length > 1) {
        const cols = Math.min(5, Math.max(...tableRows.map((row) => row.length)));
        const colWidth = contentWidth / cols;
        const rowHeight = 28;
        for (let r = 0; r < tableRows.length; r++) {
          ensureSpace(rowHeight + 8);
          if (r === 0) document.rect(margin, document.y - 3, contentWidth, rowHeight).fill(colors.forest);
          else if (r % 2 === 0) document.rect(margin, document.y - 3, contentWidth, rowHeight).fill(colors.paper);
          const y = document.y + 4;
          for (let c = 0; c < cols; c++) document.font(r === 0 ? bodyBold : theme.body).fontSize(8.5).fillColor(r === 0 ? "#FFFFFF" : colors.ink).text((tableRows[r][c] || "").slice(0, 110), margin + c * colWidth + 6, y, { width: colWidth - 12, height: rowHeight - 7, ellipsis: true, lineBreak: false });
          document.y += rowHeight;
        }
        document.moveDown(0.5);
      }
      continue;
    }
    const heading = raw.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      // Keep the heading with room for the first paragraph/list item that follows it.
      ensureSpace(80);
      document.moveDown(0.55);
      const major = heading[1].length === 2;
      const hy = document.y;
      if (style === "editorial") document.rect(margin, hy + 2, 4, major ? 22 : 17).fill(accent);
      if (style === "moderno") document.rect(margin, hy + 1, 7, major ? 24 : 18).fill(accent);
      const indent = style === "editorial" ? 13 : style === "moderno" ? 18 : 0;
      document.font(theme.display).fontSize(major ? 17 : 12).fillColor(style === "minimalista" ? colors.ink : colors.forest).text(stripMarkdown(heading[2]), margin + indent, hy, { width: contentWidth - indent, lineGap: 3 });
      if (major && style === "executivo") document.moveTo(margin, document.y + 2).lineTo(margin + contentWidth, document.y + 2).lineWidth(0.8).strokeColor(accent).stroke();
      if (major && style === "minimalista") document.rect(margin, document.y + 3, 28, 2).fill(accent);
      if (major) tocEntries.push({ text: stripMarkdown(heading[2]), page: document.bufferedPageRange().count - 1 });
      document.moveDown(0.5);
      index++;
      continue;
    }
    if (/^---+$/.test(raw)) { document.moveTo(margin, document.y + 5).lineTo(pageWidth - margin, document.y + 5).lineWidth(0.7).strokeColor(colors.line).stroke(); document.moveDown(); index++; continue; }
    const quote = raw.match(/^>\s*(.*)$/);
    if (quote) {
      const text = stripMarkdown(quote[1]);
      document.font(theme.body).fontSize(12);
      const height = document.heightOfString(text, { width: contentWidth - 28, lineGap: 3 }) + 20;
      ensureSpace(height);
      const y = document.y;
      document.roundedRect(margin, y - 4, contentWidth, height, 7).fill("#EFF7F0");
      document.rect(margin, y - 4, 4, height).fill(accent);
      document.font(theme.body).fontSize(12).fillColor(colors.forest).text(text, margin + 15, y + 6, { width: contentWidth - 28, lineGap: 3 });
      document.y = y + height + 4;
      index++;
      continue;
    }
    const bullet = raw.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    const numbered = raw.match(/^(\d+)\.\s+/);
    const listIndent = bullet ? (numbered ? 24 : 17) : 0;
    const text = stripMarkdown(bullet?.[1] || raw);
    const width = contentWidth - listIndent - 1;
    document.font(theme.body).fontSize(12);
    const height = document.heightOfString(text, { width, lineGap: 3 }) + 5;
    ensureSpace(height + 2);
    if (numbered) {
      const numberY = document.y;
      document.font(bodyBold).fontSize(12).fillColor(accent).text(`${numbered[1]}.`, margin, numberY, { width: 22, height: 14, lineBreak: false });
      document.y = numberY;
    } else if (bullet) document.circle(margin + 5, document.y + 7, 2.2).fill(accent);
    document.font(theme.body).fontSize(12).fillColor(colors.ink).text(text, margin + listIndent, document.y, { width, lineGap: 3, paragraphGap: 3 });
    document.moveDown(0.45);
    index++;
  }

  if (withToc) {
    document.switchToPage(1);
    drawRunningHeader();
    document.font(theme.display).fontSize(23).fillColor(colors.forest).text("Sumário", margin, 62, { width: contentWidth, height: 30, lineBreak: false });
    const colW = (contentWidth - 48) / 2;
    tocEntries.slice(0, 16).forEach((entry, i) => {
      const x = margin + (i < 8 ? 0 : colW + 48);
      const y = 130 + (i % 8) * 46;
      document.font(theme.display).fontSize(10).fillColor(accent).text(String(i + 1).padStart(2, "0"), x, y + 2, { width: 26, height: 12, lineBreak: false });
      document.font(theme.body).fontSize(13).fillColor(colors.ink).text(entry.text, x + 30, y, { width: colW - 66, height: 32, ellipsis: true, lineGap: 2 });
      document.font(bodyBold).fontSize(11).fillColor(colors.muted).text(String(entry.page), x + colW - 30, y + 1, { width: 30, height: 14, align: "right", lineBreak: false });
      document.moveTo(x + 30, y + 38).lineTo(x + colW, y + 38).lineWidth(0.4).strokeColor(colors.line).stroke();
    });
  }

  const range = document.bufferedPageRange();
  for (let page = 0; page < range.count; page++) {
    document.switchToPage(range.start + page);
    if (page === 0) continue;
    document.save();
    if (style !== "minimalista") document.moveTo(margin, footerY).lineTo(pageWidth - margin, footerY).lineWidth(0.5).strokeColor(colors.line).stroke();
    document.font(theme.body).fontSize(8).fillColor(colors.muted).text(normalizedTitle.slice(0, 70), margin, footerY + 10, { width: contentWidth * 0.72, height: 12, lineBreak: false });
    document.text(`${page} / ${range.count - 1}`, pageWidth - margin - 50, footerY + 10, { width: 50, height: 12, align: "right", lineBreak: false });
    document.restore();
  }
  document.end();
  const buffer = await result;
  if (buffer.length > 5_000_000) throw new Error("ARTIFACT_TOO_LARGE");
  return buffer;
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
