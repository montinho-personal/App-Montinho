// ============================================================================
// Resultado de cada bloco (Multimodalidade, fase 3) — regras PURAS.
// Cada formato guarda só o que faz sentido para ele; a comparação é JUSTA:
// RX só com RX, Scaled só com Scaled, a mesma versão do benchmark, e o
// simulado HYROX parcial nunca com o completo. Adaptado não entra em ranking.
// ============================================================================
import { relogioTexto } from "./relogio";
import { chaveBenchmark } from "./blocos";
import type { Condicao, Formato, TipoBloco } from "./tipos";

export type ResultadoBloco = {
  bloco_id: string;
  tipo: TipoBloco;
  formato?: Formato | null;
  condicao?: Condicao | null;
  concluido: boolean;
  tempo_seg?: number | null;
  time_cap_seg?: number | null;
  rounds?: number | null;
  reps?: number | null;
  carga_kg?: number | null;
  distancia_m?: number | null;
  calorias?: number | null;
  /** EMOM/Tabata: o que saiu em cada intervalo (reps) ou se completou (1/0). No intervalado POR TEMPO (`placarPorTempo`), os segundos de cada round. */
  intervalos?: number[] | null;
  modificacoes?: string | null;
  esforco?: number | null;
  /** Chave do benchmark (ver `chaveBenchmark`). */
  benchmark?: string | null;
  /** Como a pessoa escreveu o nome (“Diane”); sem ele, o nome sai da chave. */
  benchmark_nome?: string | null;
  benchmark_versao?: number | null;
  /** HYROX: simulado completo (8 estações) ou parcial. */
  completo?: boolean | null;
};

/** Blocos que pedem resultado (os outros só são marcados como feitos). */
export const TIPOS_COM_RESULTADO: ReadonlySet<TipoBloco> = new Set(["metcon", "circuito", "corrida", "estacao"]);
export const pedeResultado = (tipo: TipoBloco) => TIPOS_COM_RESULTADO.has(tipo);

/**
 * Força “do WOD” (28/11/2026, caso da Laís: “8' to find 5RM back squat” não cabia
 * no WOD livre): bloco de Força COM movimentos escritos no próprio bloco pede
 * resultado (a maior carga e as repetições). A Força do treino montado pelo
 * personal continua sem movimentos (as séries ficam nas linhas de exercício).
 */
export const ehForcaDoWod = (b: { tipo: TipoBloco; movimentos?: ReadonlyArray<unknown> | null }) => b.tipo === "forca" && (b.movimentos?.length ?? 0) > 0;
/** O bloco pede resultado? (os de WOD/circuito/corrida/estação e a Força do WOD). */
export const blocoPedeResultado = (b: { tipo: TipoBloco; movimentos?: ReadonlyArray<unknown> | null }) => pedeResultado(b.tipo) || ehForcaDoWod(b);
/** Tipos guardados em `sessao_blocos` que somam como “série feita” (a Força só é gravada quando é do WOD). */
export const TIPOS_QUE_CONTAM = ["metcon", "circuito", "corrida", "estacao", "forca"] as const;
export const linhaConta = (tipo: TipoBloco) => (TIPOS_QUE_CONTAM as readonly string[]).includes(tipo);

/** O que o aluno preenche em cada formato (nada além disso). */
export function camposDoResultado(tipo: TipoBloco, formato?: Formato | null): Array<"tempo" | "rounds" | "reps" | "carga" | "intervalos" | "distancia" | "calorias"> {
  if (tipo === "forca") return ["carga", "reps"];
  if (tipo === "corrida") return ["tempo", "distancia"];
  if (tipo === "estacao") return ["tempo", "carga"];
  switch (formato) {
    case "amrap":
      return ["rounds", "reps", "carga"];
    case "emom":
      return ["intervalos", "carga"];
    case "for_time":
    case "rounds_for_time":
    case "chipper":
    case "ladder":
      return ["tempo", "reps", "carga"];
    case "tabata":
    case "intervalo":
      return ["reps", "carga"];
    case "death_by":
      return ["rounds"];
    case "circuito":
      return ["rounds"];
    default:
      return ["tempo", "reps", "carga"];
  }
}

/**
 * Intervalado por tempo (01/01/2027, pedido de aluna: “5 rounds de até 3 min, o
 * score é a soma do tempo de cada round”). A marca é o `tempo_seg` preenchido:
 * aí `intervalos` guarda os segundos de cada round, nunca repetições.
 */
export const placarPorTempo = (r: Pick<ResultadoBloco, "formato" | "tempo_seg">): boolean => r.formato === "intervalo" && (r.tempo_seg ?? 0) > 0;

/** Soma dos rounds: null se nenhum foi preenchido; `faltam` = rounds (1, 2…) ainda sem tempo. */
export function somaDosRounds(seg: ReadonlyArray<number>): { total: number | null; faltam: number[] } {
  const total = seg.reduce((t, x) => t + Math.max(0, x), 0);
  if (!total) return { total: null, faltam: [] };
  return { total, faltam: seg.flatMap((x, i) => (x > 0 ? [] : [i + 1])) };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** “7 rounds + 5 reps”, “8:32”, “Time cap (10:00) · 95 reps”, “9 de 10 intervalos”. */
export function textoResultado(r: ResultadoBloco): string {
  if (r.tipo === "corrida" || r.tipo === "estacao") {
    const partes = [r.tempo_seg ? relogioTexto(r.tempo_seg) : "Feito"];
    if (r.distancia_m) partes.push(r.distancia_m >= 1000 ? `${String(r.distancia_m / 1000).replace(".", ",")} km` : `${r.distancia_m} m`);
    if (r.carga_kg) partes.push(`${String(r.carga_kg).replace(".", ",")} kg`);
    return partes.join(" · ");
  }
  if (r.tipo === "forca") {
    const kg = r.carga_kg ? `${String(r.carga_kg).replace(".", ",")} kg` : null;
    if (kg && r.reps) return `${kg} × ${r.reps} reps`;
    return kg ?? (r.reps ? `${r.reps} reps` : "Feito");
  }
  if (!pedeResultado(r.tipo)) return "Feito";
  switch (r.formato) {
    case "amrap": {
      const base = `${plural(r.rounds ?? 0, "round", "rounds")}${r.reps ? ` + ${r.reps} reps` : ""}`;
      return r.carga_kg ? `${base} · ${String(r.carga_kg).replace(".", ",")} kg` : base;
    }
    case "emom": {
      const feitos = (r.intervalos ?? []).filter((x) => x > 0).length;
      return r.intervalos?.length ? `${feitos} de ${r.intervalos.length} intervalos` : r.concluido ? "Todos os intervalos" : "Feito";
    }
    case "for_time":
    case "rounds_for_time":
    case "chipper":
    case "ladder":
      if (r.concluido && r.tempo_seg) return relogioTexto(r.tempo_seg);
      return `Time cap${r.time_cap_seg ? ` (${relogioTexto(r.time_cap_seg)})` : ""}${r.reps ? ` · ${r.reps} reps` : ""}`;
    case "tabata":
    case "intervalo": {
      const v = r.intervalos?.filter((x) => x >= 0) ?? [];
      if (placarPorTempo(r)) return v.length > 1 ? `${relogioTexto(r.tempo_seg)} · ${v.length} rounds` : relogioTexto(r.tempo_seg);
      if (v.length) return `${v.reduce((t, x) => t + x, 0)} reps · menor round ${Math.min(...v)}`;
      return r.reps ? `${r.reps} reps` : "Feito";
    }
    case "death_by":
      return r.rounds ? `Chegou ao minuto ${r.rounds}` : "Feito";
    case "circuito":
      return r.rounds ? plural(r.rounds, "round", "rounds") : "Feito";
    default:
      return r.tempo_seg ? relogioTexto(r.tempo_seg) : r.reps ? `${r.reps} reps` : "Feito";
  }
}

/** Dá para comparar os dois? Mesmo formato, mesma condição (RX × RX), mesmo benchmark e versão; HYROX completo só com completo. */
export function comparaveis(a: ResultadoBloco, b: ResultadoBloco): boolean {
  if (!a.condicao || !b.condicao || a.condicao !== b.condicao || a.condicao === "adaptado") return false;
  if ((a.formato ?? null) !== (b.formato ?? null)) return false;
  if (placarPorTempo(a) !== placarPorTempo(b)) return false;
  if (chaveBenchmark(a.benchmark) !== chaveBenchmark(b.benchmark)) return false;
  if (a.benchmark && (a.benchmark_versao ?? 1) !== (b.benchmark_versao ?? 1)) return false;
  if (a.completo != null || b.completo != null) return !!a.completo === !!b.completo;
  return true;
}

/** Pontuação para ordenar (maior = melhor). null = sem como comparar. */
export function pontuacao(r: ResultadoBloco): number | null {
  switch (r.formato) {
    case "amrap":
      return (r.rounds ?? 0) * 10000 + (r.reps ?? 0);
    case "emom":
      return (r.intervalos ?? []).filter((x) => x > 0).length || null;
    case "for_time":
    case "rounds_for_time":
    case "chipper":
    case "ladder":
      // Terminou: menor tempo é melhor; não terminou fica atrás de todos que terminaram, por reps.
      if (r.concluido && r.tempo_seg) return 1_000_000 - r.tempo_seg;
      return r.reps ?? 0;
    case "tabata":
    case "intervalo": {
      if (placarPorTempo(r)) return 1_000_000 - r.tempo_seg!; // menor soma é melhor
      const v = r.intervalos ?? [];
      return v.length ? v.reduce((t, x) => t + x, 0) : (r.reps ?? null);
    }
    case "death_by":
    case "circuito":
      return r.rounds ?? null;
  }
  if ((r.tipo === "corrida" || r.tipo === "estacao") && r.tempo_seg) return 1_000_000 - r.tempo_seg;
  return null;
}

/** O novo é melhor que o anterior? Só quando são comparáveis. */
export function melhorou(novo: ResultadoBloco, anterior: ResultadoBloco): boolean {
  if (!comparaveis(novo, anterior)) return false;
  const a = pontuacao(novo);
  const b = pontuacao(anterior);
  return a != null && b != null && a > b;
}

/** Diferença legível: “−0:42” no tempo, “+2 rounds”… (só entre comparáveis). */
export function diferenca(novo: ResultadoBloco, anterior: ResultadoBloco): string | null {
  if (!comparaveis(novo, anterior)) return null;
  if (novo.formato === "amrap") {
    const d = ((novo.rounds ?? 0) - (anterior.rounds ?? 0)) * 1000 + ((novo.reps ?? 0) - (anterior.reps ?? 0));
    if (!d) return "igual";
    const r = (novo.rounds ?? 0) - (anterior.rounds ?? 0);
    return r ? `${r > 0 ? "+" : ""}${plural(r, "round", "rounds")}` : `${d > 0 ? "+" : ""}${d} reps`;
  }
  if (novo.tempo_seg && anterior.tempo_seg && novo.concluido && anterior.concluido) {
    const d = novo.tempo_seg - anterior.tempo_seg;
    return d === 0 ? "igual" : `${d < 0 ? "−" : "+"}${relogioTexto(Math.abs(d))}`;
  }
  return null;
}

/** Ranking do dia de um WOD: separado por condição, só comparáveis, melhor primeiro. Adaptado fica fora. No intervalado, tempo e repetições não se misturam: vale o jeito que mais gente anotou (`outroPlacar` conta quem ficou de fora). */
export function rankingDoWod<T extends ResultadoBloco>(resultados: T[]): Record<"rx" | "scaled", T[]> & { outroPlacar: number } {
  const disputam = resultados.filter((r) => (r.condicao === "rx" || r.condicao === "scaled") && pontuacao(r) != null);
  const noTempo = disputam.filter(placarPorTempo).length;
  const noReps = disputam.filter((r) => r.formato === "intervalo").length - noTempo;
  const valeTempo = noTempo > 0 && noTempo >= noReps;
  const entra = (r: T) => r.formato !== "intervalo" || placarPorTempo(r) === valeTempo;
  const por = (c: "rx" | "scaled") =>
    disputam
      .filter((r) => r.condicao === c && entra(r))
      .sort((a, b) => (pontuacao(b) ?? 0) - (pontuacao(a) ?? 0));
  return { rx: por("rx"), scaled: por("scaled"), outroPlacar: disputam.filter((r) => !entra(r)).length };
}

/**
 * Corrida do HYROX como cardio (decisão 4 da auditoria): soma SÓ os trechos de
 * corrida da sessão e vira 1 cardio ligado a ela (nunca as estações, nunca duas
 * vezes). Menos de 1 minuto não gera nada.
 */
export function corridaDaSessao(resultados: Array<Pick<ResultadoBloco, "tipo" | "tempo_seg" | "distancia_m">>): { minutos: number; km: number | null } | null {
  const corridas = resultados.filter((r) => r.tipo === "corrida" && (r.tempo_seg ?? 0) > 0);
  const seg = corridas.reduce((t, r) => t + (r.tempo_seg ?? 0), 0);
  if (seg < 60) return null;
  const metros = corridas.reduce((t, r) => t + (r.distancia_m ?? 0), 0);
  return { minutos: Math.max(1, Math.round(seg / 60)), km: metros > 0 ? Math.round(metros / 10) / 100 : null };
}
