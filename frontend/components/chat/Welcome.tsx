import { GraduationCap } from "lucide-react";
import { Mascot } from "./Mascot";

/**
 * Tela inicial: só a marca, a saudação e um convite. Nada de cartões — o campo de mensagem
 * (renderizado logo abaixo, pelo ChatApp) é o destaque.
 */
export function Welcome({ onOpenLearn }: { onOpenLearn: () => void }) {
  return (
    <div className="animate-criso-in mx-auto flex w-full max-w-2xl flex-col items-center px-6 pb-8 text-center">
      <Mascot size={68} interactive />
      <h1 className="mt-6 text-[1.75rem] font-semibold leading-tight tracking-tight sm:text-4xl">
        Olá, eu sou a <span className="text-criso-link">CRISO.AI</span>.
      </h1>
      <p className="mt-2.5 text-base text-criso-muted sm:text-lg">Sua assistente inteligente da Crisoverde Digital.</p>
      <p className="mt-1 text-[15px] text-criso-faint">Escreva abaixo para começar uma conversa.</p>
      <button
        onClick={onOpenLearn}
        className="mt-5 inline-flex items-center gap-2 rounded-full border border-criso-line px-4 py-2 text-sm text-criso-muted transition-colors hover:border-criso-accent hover:text-criso-link"
      >
        <GraduationCap size={16} aria-hidden="true" />
        Aprender: quiz, desafios e exercícios
      </button>
    </div>
  );
}
