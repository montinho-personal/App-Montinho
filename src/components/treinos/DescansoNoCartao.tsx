"use client";

import { useEffect, useState } from "react";

/** Descanso também dentro do cartão do exercício (iPhone: o flutuante às vezes fica fora da tela). */
export function DescansoNoCartao({ fim, pausadoSeg, onPular }: { fim: number; pausadoSeg?: number; onPular: () => void }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const resta = pausadoSeg ?? Math.max(0, Math.ceil((fim - agora) / 1000));
  if (!resta) return null;
  // Uma linha discreta: o relógio de verdade é o flutuante, embaixo da tela (26/12/2026: eram dois relógios iguais).
  return (
    <p role="status" className="flex items-center justify-between gap-3 px-1 text-xs text-fg-muted">
      <span>⏱ Descansando: <span className="font-mono tabular-nums font-semibold text-fg">{Math.floor(resta / 60)}:{String(resta % 60).padStart(2, "0")}</span>{pausadoSeg != null ? " · pausado" : ""}</span>
      <button type="button" onClick={onPular} className="alvo rounded-md px-2 font-semibold underline underline-offset-2">Pular</button>
    </p>
  );
}
