// Coleção completa recolhida por tema (29/12/2026, análise de experiência, item 9):
// cada tema mostra quantos já foram ganhos e abre com um toque; nada some, só fica fechado.
import { CATEGORIA_EMOJI, CATEGORIA_ROTULO, CONTEUDO, type Categoria } from "@/lib/conquistas/conteudo";
import type { Medalha } from "@/lib/conquistas/vitrine";
import { VitrineMedalhas } from "./VitrineMedalhas";

type Props = {
  medalhas: Medalha[];
  nome: string;
  reconhecimentos?: Record<string, { mensagem: string; data: string }>;
  /** Medalha que já abre no detalhe (link direto ?m=). */
  inicial?: string | null;
  comPrevia?: boolean;
};

export function ColecaoPorTema({ medalhas, nome, reconhecimentos, inicial = null, comPrevia = false }: Props) {
  return (
    <div className="space-y-2">
      {(Object.keys(CATEGORIA_ROTULO) as Categoria[]).map((cat) => {
        const doTema = medalhas.filter((m) => CONTEUDO[m.codigo]?.categoria === cat);
        if (!doTema.length) return null;
        const ganhas = doTema.filter((m) => m.conquistada).length;
        const novas = doTema.filter((m) => m.nova).length;
        return (
          <details key={cat} className="group rounded-xl border border-border bg-card">
            <summary className="touch flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="text-2xl" aria-hidden>{CATEGORIA_EMOJI[cat]}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold">{CATEGORIA_ROTULO[cat]}{novas ? <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-accent px-1.5 text-[10px] font-bold uppercase text-bg">{novas === 1 ? "Nova" : `${novas} novas`}</span> : null}</span>
                  <span className="shrink-0 font-mono text-xs text-fg-muted">{ganhas}/{doTema.length}</span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-border" aria-hidden>
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(ganhas / doTema.length) * 100}%` }} />
                </span>
              </span>
              <span className="text-fg-subtle transition-transform group-open:rotate-180" aria-hidden>▾</span>
            </summary>
            <div className="border-t border-border px-2 py-3">
              <VitrineMedalhas medalhas={doTema} nome={nome} reconhecimentos={reconhecimentos} comPrevia={comPrevia} inicial={doTema.some((m) => m.codigo === inicial) ? inicial : null} />
            </div>
          </details>
        );
      })}
    </div>
  );
}
