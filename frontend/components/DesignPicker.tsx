"use client";

import type { PdfDesign } from "@/lib/types";

const STYLES: Array<[NonNullable<PdfDesign["style"]>, string]> = [["editorial", "Editorial"], ["executivo", "Executivo"], ["minimalista", "Minimalista"], ["moderno", "Moderno"]];
const PALETTES: Array<[NonNullable<PdfDesign["palette"]>, string]> = [["azul", "Azul"], ["verde", "Verde"], ["vermelho", "Vermelho"], ["roxo", "Roxo"], ["laranja", "Laranja"], ["rosa", "Rosa"], ["grafite", "Grafite"]];
const selectClass = "w-full rounded-[var(--ds-radius-control)] border border-criso-line bg-criso-bg px-2.5 py-1.5 text-criso-text outline-none focus:border-criso-accent focus:ring-2 focus:ring-criso-accent/20 disabled:opacity-50";

interface Props {
  value: PdfDesign;
  onChange: (next: PdfDesign) => void;
  /** Texto da opção vazia: no formulário o estilo sai do pedido; na prévia é o padrão. */
  styleAuto?: string;
  paletteAuto?: string;
  labeled?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Escolha do estilo e da cor do PDF. */
export function DesignPicker({ value, onChange, styleAuto = "Automático", paletteAuto = "Pelo assunto", labeled, disabled, className = "" }: Props) {
  const style = (
    <select aria-label="Estilo do PDF" className={selectClass} disabled={disabled} value={value.style ?? ""} onChange={(e) => onChange({ ...value, style: (e.target.value || undefined) as PdfDesign["style"] })}>
      <option value="">{styleAuto}</option>
      {STYLES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  );
  const palette = (
    <select aria-label="Cor do PDF" className={selectClass} disabled={disabled} value={value.palette ?? ""} onChange={(e) => onChange({ ...value, palette: (e.target.value || undefined) as PdfDesign["palette"] })}>
      <option value="">{paletteAuto}</option>
      {PALETTES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  );
  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`}>
      {labeled ? <label className="text-xs font-medium text-criso-muted">Estilo<span className="mt-1 block">{style}</span></label> : style}
      {labeled ? <label className="text-xs font-medium text-criso-muted">Cor<span className="mt-1 block">{palette}</span></label> : palette}
    </div>
  );
}
