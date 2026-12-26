"use client";

// Início enxuto (26/12/2026): a primeira tela fica com a missão de hoje, a semana e UM destaque.
// O resto (troféus, desafios, evolução, aprender, convites) continua aqui, a um toque — nada foi tirado.
// O que está fechado nem é montado, então nenhum cartão conta como “visto” sem a pessoa abrir.
import { useState, type ReactNode } from "react";
import { useMontado } from "@/lib/ui/montado";

const CHAVE = "montinho-inicio-mais";
function guardado(): boolean {
  try {
    return sessionStorage.getItem(CHAVE) === "1";
  } catch {
    return false;
  }
}

export function MaisDoDia({ children, resumo }: { children: ReactNode; resumo: string }) {
  const [escolha, setEscolha] = useState<boolean | null>(null);
  const montado = useMontado();
  // Sem escolha nesta tela: vale o que ficou guardado nesta visita (abriu antes, continua aberto).
  const aberto = escolha ?? (montado && guardado());
  const trocar = () => {
    const novo = !aberto;
    setEscolha(novo);
    try {
      sessionStorage.setItem(CHAVE, novo ? "1" : "0");
    } catch {}
  };
  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={trocar}
        aria-expanded={aberto}
        className="touch flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-left"
      >
        <span className="min-w-0">
          <span className="block text-sm font-bold">{aberto ? "Mostrar menos" : "Ver mais do seu dia"}</span>
          {aberto ? null : <span className="block text-xs text-fg-muted">{resumo}</span>}
        </span>
        <span aria-hidden className={`shrink-0 text-accent transition-transform ${aberto ? "rotate-180" : ""}`}>▾</span>
      </button>
      {aberto ? children : null}
    </div>
  );
}
