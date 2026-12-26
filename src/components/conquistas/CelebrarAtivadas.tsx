"use client";

// Troféus ganhos fora do treino (ex.: Olhar de Águia ativado pelo personal):
// comemora no início do app, uma vez só, e marca como visto.
import { useState } from "react";
import { CelebracaoMedalha, type ConquistaCelebravel } from "@/components/chalala/CelebracaoMedalha";
import { useMontado } from "@/lib/ui/montado";

// `aoToque` (Início, 26/12/2026): em vez de abrir por cima da tela ao entrar, mostra uma faixa
// “Você ganhou N troféus · Abrir” e a comemoração começa quando a pessoa toca.
export function CelebrarAtivadas({ conquistas, nome, aoToque }: { conquistas: Array<ConquistaCelebravel & { id: string }>; nome: string; aoToque?: boolean }) {
  const [abertas, setAbertas] = useState(conquistas);
  const [tocou, setTocou] = useState(!aoToque);
  // Só depois de montar no aparelho (a comemoração usa a tela inteira).
  const montado = useMontado();
  if (!montado || !abertas.length) return null;
  const fechar = () => {
    fetch("/api/conquistas/vistas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: abertas.map((c) => c.id) }) }).catch(() => undefined);
    setAbertas([]);
  };
  if (!tocou) return <FaixaTrofeus n={abertas.length} onAbrir={() => setTocou(true)} />;
  return <CelebracaoMedalha conquistas={abertas} nome={nome} onFechar={fechar} />;
}

export function FaixaTrofeus({ n, onAbrir, tribo }: { n: number; onAbrir: () => void; tribo?: boolean }) {
  return (
    <button type="button" onClick={onAbrir} className="touch flex min-h-14 w-full items-center gap-3 rounded-xl border border-accent bg-accent/15 px-4 py-3 text-left">
      <span aria-hidden className="text-2xl">🏆</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{n === 1 ? `Você ganhou 1 troféu${tribo ? " da Tribo" : ""}!` : `Você ganhou ${n} troféus${tribo ? " da Tribo" : ""}!`}</span>
        <span className="block text-xs text-fg-muted">Toque para abrir e comemorar</span>
      </span>
      <span className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-bold text-bg">Abrir</span>
    </button>
  );
}
