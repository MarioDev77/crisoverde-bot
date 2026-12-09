"use client";

import { useEffect, useRef, type Ref } from "react";
import { registerMascot } from "@/lib/mascotInteraction";

/**
 * Logotipo/mascote da CRISO.AI: robô de corpo claro com visor escuro, olhos verdes e um broto.
 * SVG puro com cores fixas da marca (funciona igual nos temas claro e escuro), sem imagem externa.
 *
 * Estados:
 * - parado (padrão): ícone estático.
 * - `animated` (pensando/gerando): balança de um lado para o outro, dá um giro 360° de lado e uma
 *   volta por cima (aparece a parte de trás dele), olha ao redor e solta interrogações na frente.
 *   Tudo acontece dentro da própria caixa do ícone, sem mexer no layout.
 * - `mood="happy"` (entrega): pulinho, olhos sorridentes, bochechas e brilhinhos.
 * - `mood="oops"` (erro): sobrancelhas preocupadas, gota de suor e uma balançadinha de "não".
 * - `interactive`: os olhos seguem o cursor, ele inclina a cabeça enquanto a pessoa digita, acena ao
 *   enviar, pula ao clicar (no 3º clique dá um giro) e cochila depois de um tempo sem ninguém mexer.
 */
export type MascotMood = "idle" | "happy" | "oops";

function Sprout({ animated }: { animated: boolean }) {
  return (
    <>
      <path d="M60 37 C60 31 60 27 60 23" stroke="#087A35" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path className={animated ? "criso-mascot-leaf criso-mascot-leaf--left" : ""} d="M59 26 C50 12 33 13 29 17 C31 31 47 35 59 26Z" fill="#16A34A" />
      <path className={animated ? "criso-mascot-leaf criso-mascot-leaf--right" : ""} d="M61 25 C66 10 84 7 91 11 C89 27 75 34 61 25Z" fill="#087A35" />
    </>
  );
}

function Headphones() {
  return (
    <>
      <rect className="criso-m-phone" x="11" y="58" width="11" height="24" rx="5.5" fill="#16A34A" />
      <rect className="criso-m-phone" x="98" y="58" width="11" height="24" rx="5.5" fill="#16A34A" />
    </>
  );
}

function Spark({ x, y, delay }: { x: number; y: number; delay: string }) {
  return (
    <path
      className="criso-mascot-spark"
      style={{ animationDelay: delay }}
      d={`M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2}Z`}
      fill="#22C55E"
    />
  );
}

function FrontFace({ animated, mood, interactive = false, eyesRef }: { animated: boolean; mood: MascotMood; interactive?: boolean; eyesRef?: Ref<SVGGElement> }) {
  const happy = mood === "happy";
  return (
    <>
      <Sprout animated={animated} />
      <Headphones />
      {/* cabeça */}
      <rect x="19.5" y="36.5" width="81" height="66" rx="30" fill="#F3F6F4" stroke="#D3DCD6" />
      {/* visor */}
      <rect x="29" y="47" width="62" height="44" rx="21" fill="#0F2A1C" />
      {happy ? (
        <>
          {/* olhos sorridentes ^ ^ */}
          <path d="M39.5 72 Q47 61 54.5 72" stroke="#22C55E" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <path d="M65.5 72 Q73 61 80.5 72" stroke="#22C55E" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          {/* sorriso e bochechas */}
          <path d="M53 80 Q60 87.5 67 80" stroke="#22C55E" strokeWidth="3" strokeLinecap="round" fill="none" />
          <circle cx="37.5" cy="79" r="3.2" fill="#22C55E" opacity=".35" />
          <circle cx="82.5" cy="79" r="3.2" fill="#22C55E" opacity=".35" />
        </>
      ) : mood === "oops" ? (
        <>
          {/* olhos preocupados, sobrancelhas inclinadas e boca ondulada */}
          <circle cx="47" cy="70" r="5.5" fill="#22C55E" />
          <circle cx="73" cy="70" r="5.5" fill="#22C55E" />
          <path d="M39 59 L54 63.5" stroke="#22C55E" strokeWidth="3" strokeLinecap="round" />
          <path d="M81 59 L66 63.5" stroke="#22C55E" strokeWidth="3" strokeLinecap="round" />
          <path d="M51 83 Q55.5 79 60 83 T69 83" stroke="#22C55E" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <path className="criso-mascot-drop" d="M97 44 Q102 52 97 57.5 Q92 52 97 44Z" fill="#7DD3FC" />
        </>
      ) : (
        <>
          <g ref={eyesRef} className={`criso-m-eyes ${animated ? "criso-mascot-look" : ""}`}>
            <circle className={animated ? "criso-mascot-eye" : ""} cx="47" cy="69" r="6.5" fill="#22C55E" />
            <circle className={animated ? "criso-mascot-eye" : ""} cx="73" cy="69" r="6.5" fill="#22C55E" />
          </g>
          {interactive && (
            <>
              {/* cochilando: olhos fechados e "z" subindo */}
              <g className="criso-m-closed" aria-hidden="true">
                <path d="M40 70 Q47 76 54 70" stroke="#22C55E" strokeWidth="3.5" strokeLinecap="round" fill="none" />
                <path d="M66 70 Q73 76 80 70" stroke="#22C55E" strokeWidth="3.5" strokeLinecap="round" fill="none" />
              </g>
              <g className="criso-m-zs" aria-hidden="true" fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="800">
                <text className="criso-m-z criso-m-z--1" x="92" y="44" fontSize="16" fill="#22C55E">z</text>
                <text className="criso-m-z criso-m-z--2" x="101" y="30" fontSize="21" fill="#4ADE80">Z</text>
              </g>
            </>
          )}
        </>
      )}
      {/* brilho do visor */}
      <path d="M38 56 C44 51 54 50 60 50" stroke="#fff" strokeOpacity="0.18" strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* interrogações na frente: ele "pensando" no que está gerando */}
      {animated && !happy && (
        <g aria-hidden="true" fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="800" textAnchor="middle">
          <text className="criso-mascot-q criso-mascot-q--1" x="44" y="76" fontSize="24" fill="#4ADE80">?</text>
          <text className="criso-mascot-q criso-mascot-q--2" x="62" y="76" fontSize="30" fill="#22C55E">?</text>
          <text className="criso-mascot-q criso-mascot-q--3" x="79" y="76" fontSize="22" fill="#86EFAC">?</text>
        </g>
      )}
      {/* brilhinhos de entrega */}
      {happy && (
        <g aria-hidden="true">
          <Spark x={14} y={34} delay="0s" />
          <Spark x={106} y={30} delay=".25s" />
          <Spark x={100} y={104} delay=".5s" />
        </g>
      )}
    </>
  );
}

/** Parte de trás da cabeça: aparece quando ele gira 360° ou dá a volta por cima. */
function BackFace({ animated }: { animated: boolean }) {
  return (
    <>
      <Sprout animated={animated} />
      <Headphones />
      <rect x="19.5" y="36.5" width="81" height="66" rx="30" fill="#E6ECE8" stroke="#D3DCD6" />
      {/* placa traseira com aberturas de ventilação */}
      <rect x="36" y="52" width="48" height="36" rx="16" fill="#D3DCD6" />
      <path d="M46 62 H74 M44 70 H76 M46 78 H74" stroke="#9FB0A5" strokeWidth="3" strokeLinecap="round" />
      {/* LED de atividade */}
      <circle className="criso-mascot-led" cx="60" cy="93" r="2.8" fill="#22C55E" />
    </>
  );
}

export function Mascot({
  size = 96,
  className = "",
  decorative = false,
  animated = false,
  mood = "idle",
  interactive = false,
}: {
  size?: number;
  className?: string;
  /** Quando o nome "CRISO.AI" já aparece em texto ao lado, o ícone não precisa ser lido de novo. */
  decorative?: boolean;
  /** Estado de carregamento: giros, olhares e interrogações, sem mudar o espaço do ícone. */
  animated?: boolean;
  /** "happy": carinha de entrega (pulinho, olhos sorridentes e brilhinhos). */
  mood?: MascotMood;
  /** Reage à pessoa: olhos seguem o cursor, escuta enquanto digita, acena ao enviar, pula ao clicar, cochila. */
  interactive?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const eyesRef = useRef<SVGGElement>(null);
  const clicks = useRef(0);
  const clickTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!interactive || animated || !svgRef.current) return;
    return registerMascot(svgRef.current, eyesRef.current);
  }, [interactive, animated, mood]);

  function poke() {
    const el = svgRef.current;
    if (!el) return;
    clicks.current += 1;
    const spin = clicks.current % 3 === 0;
    el.classList.remove("criso-mascot--hop", "criso-mascot--spin", "criso-mascot--sleep");
    void el.getBoundingClientRect();
    el.classList.add(spin ? "criso-mascot--spin" : "criso-mascot--hop");
    clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => el.classList.remove("criso-mascot--hop", "criso-mascot--spin"), 900);
  }

  const a11y = decorative ? { "aria-hidden": true as const } : { role: "img" as const, "aria-label": "CRISO.AI" };

  if (animated) {
    return (
      <span
        className={`criso-m3d ${className}`}
        style={{ width: size, height: size, perspective: size * 6 }}
        {...a11y}
      >
        <span className="criso-m3d-body">
          <svg className="criso-m3d-face criso-m3d-front" viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
            <FrontFace animated mood="idle" />
          </svg>
          <svg className="criso-m3d-face criso-m3d-back" viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
            <BackFace animated />
          </svg>
        </span>
      </span>
    );
  }

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={`${className} ${mood === "happy" ? "criso-mascot--happy" : ""} ${mood === "oops" ? "criso-mascot--oops" : ""} ${interactive ? "criso-mascot--ix" : ""}`}
      onClick={interactive ? poke : undefined}
      {...a11y}
    >
      <FrontFace animated={false} mood={mood} interactive={interactive} eyesRef={eyesRef} />
    </svg>
  );
}
