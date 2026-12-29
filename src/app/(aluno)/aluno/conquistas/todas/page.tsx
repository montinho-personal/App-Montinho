// Todas as minhas conquistas: em andamento (as 3 mais perto) → conquistados →
// coleção completa recolhida por tema; recordes e retomadas em seções próprias.
import { contagemDeTrofeus } from "@/lib/conquistas/contagem";
import Link from "next/link";
import { requireAlunoPage } from "@/lib/auth/session";
import { getAluno } from "@/lib/db";
import { progressoCardio } from "@/lib/data/cardio";
import { listarReconhecimentos, progressoExtras, resumoMensalDoAluno } from "@/lib/data/conquistas";
import { DESAFIADORAS, proximasMedalhas, vitrineDeMedalhas } from "@/lib/conquistas/vitrine";
import { CONTEUDO, CATEGORIA_ROTULO, type Categoria } from "@/lib/conquistas/conteudo";
import { dataLocal } from "@/lib/aderencia/calcular";
import { VitrineMedalhas } from "@/components/conquistas/VitrineMedalhas";
import { ColecaoPorTema } from "@/components/conquistas/ColecaoPorTema";
import { Acordeao } from "@/components/relatorios/Acordeao";
import { ColecaoVista } from "./ColecaoVista";
import { CategoriasTrofeus } from "@/components/conquistas/CategoriasTrofeus";

export const metadata = { title: "Todas as minhas conquistas" };
const fmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });

const ABAS = [
  { id: "todas", rotulo: "Todas" },
  { id: "recentes", rotulo: "🕒 Últimos conquistados" },
  { id: "temas", rotulo: "Por tema" },
  { id: "desafiadores", rotulo: "Mais desafiadores" },
] as const;

export default async function TodasConquistasPage({ searchParams }: { searchParams: Promise<{ m?: string; aba?: string; tema?: string }> }) {
  const sessao = await requireAlunoPage();
  const aluno = await getAluno(sessao.alunoId);
  if (!aluno) return null;
  const { m, aba: abaPedida, tema: temaPedido } = await searchParams;
  const tema = temaPedido && temaPedido in CATEGORIA_ROTULO ? (temaPedido as Categoria) : null;
  const aba = ABAS.some((a) => a.id === abaPedida) ? abaPedida! : "todas";
  const [{ conquistas, sessoes, aderencia }, reconhecimentos, cardio] = await Promise.all([resumoMensalDoAluno(aluno), listarReconhecimentos(aluno.id), progressoCardio(aluno.id).catch(() => null)]);
  const extras = await progressoExtras(aluno.id).catch(() => null);
  const medalhas = vitrineDeMedalhas({ conquistas, sessoes, aderencia, hoje: dataLocal(new Date()), cardio, extras });
  const codigoPorId = new Map(conquistas.map((c) => [c.id, c.codigo]));
  const porCodigo: Record<string, { mensagem: string; data: string }> = {};
  for (const r of [...reconhecimentos].reverse()) {
    const cod = r.conquista_id ? codigoPorId.get(r.conquista_id) : null;
    if (cod) porCodigo[cod] = { mensagem: r.mensagem, data: r.created_at };
  }
  const recordes = conquistas.filter((c) => c.codigo === "recorde");
  const voltas = conquistas.filter((c) => c.codigo === "eu_voltei");
  // Só os ganhos, do mais novo para o mais antigo.
  const recentes = medalhas.filter((x) => x.conquistada && x.data).sort((a, b) => (a.data! < b.data! ? 1 : a.data! > b.data! ? -1 : 0));
  const emAndamento = proximasMedalhas(medalhas, 3);
  const contagem = contagemDeTrofeus(medalhas, conquistas);
  const ganhas = contagem.ganhos;
  const nome = (aluno.profile?.nome ?? sessao.nome).split(" ")[0];

  return (
    <div className="space-y-5">
      <ColecaoVista />
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Todas as minhas conquistas</h1>
        <Link href="/aluno/conquistas" className="alvo shrink-0 whitespace-nowrap text-sm text-fg-muted hover:text-fg">← Voltar</Link>
      </div>
      <p className="text-sm text-fg-muted">A ordem é uma jornada sugerida: cada medalha tem o seu critério e nenhuma depende de outra. <span className="font-semibold text-fg">{ganhas} de {contagem.total}</span> conquistadas{contagem.extras ? " (com os recordes e as voltas, que ficam no fim da página)" : ""}.</p>

      <nav className="flex gap-1.5 overflow-x-auto pb-1" aria-label="Organizar troféus">
        {ABAS.map((a) => (
          <Link key={a.id} href={`/aluno/conquistas/todas${a.id === "todas" ? "" : `?aba=${a.id}`}`} aria-current={aba === a.id ? "page" : undefined} className={`alvo shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${aba === a.id ? "border-accent bg-accent/15 text-accent" : "border-border text-fg-muted hover:text-fg"}`}>
            {a.id === "desafiadores" ? "🔥 " : ""}{a.rotulo}
          </Link>
        ))}
        <Link href="/aluno/ranking" className="alvo shrink-0 rounded-full border border-border px-3 py-1.5 text-sm font-semibold text-fg-muted hover:text-fg">🏆 Ranking</Link>
      </nav>

      {aba === "temas" ? <CategoriasTrofeus medalhas={medalhas} atual={tema} /> : null}

      {aba === "temas" && !tema ? (
        <ColecaoPorTema medalhas={medalhas} nome={nome} reconhecimentos={porCodigo} />
      ) : aba === "temas" ? (
        (Object.keys(CATEGORIA_ROTULO) as Categoria[]).filter((cat) => cat === tema).map((cat) => {
          const doTema = medalhas.filter((x) => CONTEUDO[x.codigo]?.categoria === cat);
          if (!doTema.length) return null;
          return (
            <section key={cat} className="space-y-2" aria-labelledby={`tema-${cat}`}>
              <h2 id={`tema-${cat}`} className="flex items-baseline justify-between gap-2 text-xs font-bold uppercase tracking-wider text-fg-muted">
                <span>{CATEGORIA_ROTULO[cat]}</span>
                <span className="font-mono normal-case tracking-normal text-fg-subtle">{doTema.filter((x) => x.conquistada).length}/{doTema.length}</span>
              </h2>
              <VitrineMedalhas medalhas={doTema} nome={nome} reconhecimentos={porCodigo} />
            </section>
          );
        })
      ) : aba === "recentes" ? (
        recentes.length ? (
            <section className="space-y-2" aria-label="Últimos troféus conquistados">
              <p className="text-sm text-fg-muted">Do mais novo para o mais antigo. Toque em um troféu para ver os detalhes e compartilhar.</p>
              <VitrineMedalhas medalhas={recentes} nome={nome} reconhecimentos={porCodigo} />
            </section>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">Nenhum troféu ainda. O primeiro sai no próximo treino! <Link href="/aluno/treinar" className="font-semibold text-accent">Treinar agora →</Link></p>
          )
      ) : aba === "desafiadores" ? (
        <section className="space-y-3">
          <div className="rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-4 py-3 text-sm">
            <p className="font-bold text-[#f5c451]">Troféus de disciplina</p>
            <p className="text-fg-muted">Só saem com meses de treino e constância. Poucas pessoas chegam aqui: cada um vale muito.</p>
          </div>
          <VitrineMedalhas medalhas={DESAFIADORAS.map((c) => medalhas.find((x) => x.codigo === c)).filter((x): x is (typeof medalhas)[number] => !!x)} nome={nome} reconhecimentos={porCodigo} />
        </section>
      ) : (
        <>
          {emAndamento.length ? (
            <section className="space-y-2" aria-labelledby="andamento-titulo">
              <h2 id="andamento-titulo" className="text-base font-bold">🎯 Em andamento</h2>
              <p className="text-sm text-fg-muted">Os que estão mais perto de sair.</p>
              <VitrineMedalhas medalhas={emAndamento} nome={nome} reconhecimentos={porCodigo} />
            </section>
          ) : null}
          {recentes.length ? (
            <section className="space-y-2" aria-labelledby="ganhos-titulo">
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="ganhos-titulo" className="text-base font-bold">🏆 Conquistados</h2>
                {recentes.length > 6 ? <Link href="/aluno/conquistas/todas?aba=recentes" className="alvo text-sm font-semibold text-accent">Ver os {recentes.length} →</Link> : null}
              </div>
              <VitrineMedalhas medalhas={recentes.slice(0, 6)} nome={nome} reconhecimentos={porCodigo} />
            </section>
          ) : null}
          <section className="space-y-2" aria-labelledby="colecao-titulo">
            <h2 id="colecao-titulo" className="text-base font-bold">📚 Coleção completa</h2>
            <p className="text-sm text-fg-muted">Toque em um tema para ver os troféus dele.</p>
            <ColecaoPorTema medalhas={medalhas} nome={nome} reconhecimentos={porCodigo} inicial={m ?? null} />
          </section>
        </>
      )}

      <Acordeao titulo={`${CONTEUDO.recorde.nome} · ${CATEGORIA_ROTULO.desempenho}`} resumo={`${recordes.length} ${recordes.length === 1 ? "treino" : "treinos"} com recorde`}>
          <div className="space-y-2 pt-2 text-sm">
            <p className="text-fg-muted">{CONTEUDO.recorde.importancia}</p>
            {recordes.length ? (
              <ul className="space-y-1">
                {recordes.slice(0, 20).map((c) => (
                  <li key={c.id} className="flex justify-between gap-2"><span className="min-w-0">{(c.dados.recordes ?? []).map((r) => r.exercicio).join(", ") || c.descricao}</span><time className="shrink-0 text-xs text-fg-subtle">{fmt.format(new Date(c.conquistado_em))}</time></li>
                ))}
              </ul>
            ) : <p className="text-xs text-fg-subtle">{CONTEUDO.recorde.comoConquistar}</p>}
            <p className="text-[11px] text-fg-subtle">{recordes.length} treino(s) com recorde. {CONTEUDO.recorde.explicacao}</p>
          </div>
      </Acordeao>

      <Acordeao titulo={`${CONTEUDO.eu_voltei.nome} · ${CATEGORIA_ROTULO.retomada}`} resumo={voltas.length ? `${voltas.length} ${voltas.length === 1 ? "retomada" : "retomadas"}` : "nenhuma retomada ainda"}>
          <div className="space-y-2 pt-2 text-sm">
            <p className="text-fg-muted">{CONTEUDO.eu_voltei.importancia} {CONTEUDO.eu_voltei.explicacao}</p>
            {voltas.length ? (
              <ul className="space-y-1">
                {voltas.map((c) => <li key={c.id} className="flex justify-between gap-2"><span>Retomada{c.dados.diasAfastado ? ` depois de ${c.dados.diasAfastado} dias` : ""}</span><time className="text-xs text-fg-subtle">{fmt.format(new Date(c.conquistado_em))}</time></li>)}
              </ul>
            ) : <p className="text-xs text-fg-subtle">{CONTEUDO.eu_voltei.comoConquistar}</p>}
          </div>
      </Acordeao>
    </div>
  );
}
