"use client";

import { useEffect, useRef, useState } from "react";

type Tab = {
  key: string;
  label: string;
  content: React.ReactNode;
};

type TabsProps = {
  tabs: Tab[];
  initial?: string;
  className?: string;
  /** Abas presas no topo ao rolar (ficha do aluno): no celular ficam logo abaixo da barra do painel. */
  fixas?: boolean;
};

export function Tabs({ tabs, initial, className = "", fixas = false }: TabsProps) {
  const [active, setActive] = useState(initial ?? tabs[0]?.key);
  const caixa = useRef<HTMLDivElement>(null);
  // Abre a aba indicada no endereço (#chave) — links diretos, ex.: …#acompanhamento.
  useEffect(() => {
    const chave = window.location.hash.slice(1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o endereço só existe no navegador
    if (chave && tabs.some((t) => t.key === chave)) setActive(chave);
    // Links internos (#acompanhamento, #checkins…) também trocam a aba.
    const aoMudar = () => {
      const k = window.location.hash.slice(1);
      if (k && tabs.some((t) => t.key === k)) {
        setActive(k);
        caixa.current?.scrollIntoView({ block: "start" });
      }
    };
    window.addEventListener("hashchange", aoMudar);
    return () => window.removeEventListener("hashchange", aoMudar);
  }, [tabs]);
  const current = tabs.find((t) => t.key === active);
  return (
    <div ref={caixa} className={`${fixas ? "scroll-mt-20 md:scroll-mt-4" : "scroll-mt-4"} ${className}`}>
      <div className={`flex gap-1 border-b border-border overflow-x-auto ${fixas ? "sticky top-[calc(4rem+env(safe-area-inset-top,0px))] z-30 -mx-4 bg-bg px-4 md:top-0 md:mx-0 md:px-0" : ""}`}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActive(tab.key);
              // Com as abas presas, a aba nova começa do topo dela (não no meio da anterior).
              if (fixas && caixa.current && caixa.current.getBoundingClientRect().top < 0) caixa.current.scrollIntoView({ block: "start" });
              window.history.replaceState(null, "", `#${tab.key}`);
            }}
            className={`px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors border-b-2 -mb-px ${
              active === tab.key
                ? "border-accent text-accent"
                : "border-transparent text-fg-muted hover:text-fg"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="pt-6">{current?.content}</div>
    </div>
  );
}
