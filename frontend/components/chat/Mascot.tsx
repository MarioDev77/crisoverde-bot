/**
 * Logotipo/mascote da CRISO.AI: robô de corpo claro com visor escuro, olhos verdes e um broto.
 * SVG puro com cores fixas da marca (funciona igual nos temas claro e escuro), sem imagem externa.
 */
export function Mascot({
  size = 96,
  className = "",
  decorative = false,
  animated = false,
}: {
  size?: number;
  className?: string;
  /** Quando o nome "CRISO.AI" já aparece em texto ao lado, o ícone não precisa ser lido de novo. */
  decorative?: boolean;
  /** Movimento curto no estado de carregamento, sem mudar o espaço do ícone. */
  animated?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={`${className} ${animated ? "criso-mascot--animated" : ""}`}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": "CRISO.AI" })}
    >
      {/* broto */}
      <path d="M60 37 C60 31 60 27 60 23" stroke="#087A35" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path className={animated ? "criso-mascot-leaf criso-mascot-leaf--left" : ""} d="M59 26 C50 12 33 13 29 17 C31 31 47 35 59 26Z" fill="#16A34A" />
      <path className={animated ? "criso-mascot-leaf criso-mascot-leaf--right" : ""} d="M61 25 C66 10 84 7 91 11 C89 27 75 34 61 25Z" fill="#087A35" />
      {/* fones */}
      <rect x="11" y="58" width="11" height="24" rx="5.5" fill="#16A34A" />
      <rect x="98" y="58" width="11" height="24" rx="5.5" fill="#16A34A" />
      {/* cabeça */}
      <rect x="19.5" y="36.5" width="81" height="66" rx="30" fill="#F3F6F4" stroke="#D3DCD6" />
      {/* visor */}
      <rect x="29" y="47" width="62" height="44" rx="21" fill="#0F2A1C" />
      {/* olhos */}
      <circle className={animated ? "criso-mascot-eye" : ""} cx="47" cy="69" r="6.5" fill="#22C55E" />
      <circle className={animated ? "criso-mascot-eye" : ""} cx="73" cy="69" r="6.5" fill="#22C55E" />
      {/* brilho do visor */}
      <path d="M38 56 C44 51 54 50 60 50" stroke="#fff" strokeOpacity="0.18" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}
