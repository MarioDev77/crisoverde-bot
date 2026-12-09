/**
 * Indicadores de carregamento "futuristas" da CRISO.AI (SVG puro, cor do tema via currentColor).
 * - think:  hexágono de circuito com núcleo pulsante e nós em órbita (pensando).
 * - search: radar com varredura e pontos detectados (pesquisando na internet).
 * - build:  barras de dados em onda (montando um PDF/documento).
 */
export type LoaderVariant = "think" | "search" | "build";

export function FuturisticLoader({ variant = "think", size = 26, className = "" }: { variant?: LoaderVariant; size?: number; className?: string }) {
  return (
    <svg className={`criso-fl criso-fl--${variant} ${className}`} viewBox="0 0 32 32" width={size} height={size} fill="none" aria-hidden="true">
      {variant === "think" && (
        <>
          <path className="criso-fl-wire" d="M16 3.5 26.8 9.75v12.5L16 28.5 5.2 22.25V9.75Z" />
          <path className="criso-fl-trace" d="M16 3.5 26.8 9.75v12.5L16 28.5 5.2 22.25V9.75Z" pathLength={100} />
          <g className="criso-fl-spin">
            <circle className="criso-fl-node" cx="16" cy="9" r="1.7" />
            <circle className="criso-fl-node criso-fl-node--b" cx="16" cy="23" r="1.7" />
          </g>
          <g className="criso-fl-spin criso-fl-spin--rev">
            <circle className="criso-fl-node criso-fl-node--c" cx="22" cy="16" r="1.2" />
          </g>
          <circle className="criso-fl-core" cx="16" cy="16" r="2.6" />
        </>
      )}
      {variant === "search" && (
        <>
          <circle className="criso-fl-wire" cx="16" cy="16" r="12" />
          <circle className="criso-fl-wire" cx="16" cy="16" r="6.5" />
          <path className="criso-fl-wire" d="M16 4v24M4 16h24" />
          <g className="criso-fl-spin criso-fl-spin--slow">
            <path className="criso-fl-sweep" d="M16 16V4a12 12 0 0 1 10.4 6Z" />
            <path className="criso-fl-needle" d="M16 16V4" />
          </g>
          <circle className="criso-fl-node criso-fl-blip" cx="22" cy="11" r="1.6" />
          <circle className="criso-fl-node criso-fl-blip criso-fl-blip--b" cx="10.5" cy="21" r="1.4" />
        </>
      )}
      {variant === "build" && (
        <>
          {[5, 10.5, 16, 21.5, 27].map((x, i) => (
            <rect key={x} className="criso-fl-bar" style={{ animationDelay: `${i * 0.12}s` }} x={x - 1.6} y="6" width="3.2" height="20" rx="1.6" />
          ))}
          <path className="criso-fl-wire" d="M3 28.5h26" />
        </>
      )}
    </svg>
  );
}
