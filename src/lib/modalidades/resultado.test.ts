import { describe, expect, it } from "vitest";
import { blocoPedeResultado, camposDoResultado, comparaveis, diferenca, linhaConta, melhorou, placarPorTempo, pontuacao, rankingDoWod, somaDosRounds, textoResultado, type ResultadoBloco } from "./resultado";

const r = (x: Partial<ResultadoBloco>): ResultadoBloco => ({ bloco_id: "b3", tipo: "metcon", formato: "for_time", condicao: "rx", concluido: true, ...x });

describe("resultado por formato", () => {
  it("texto de cada formato", () => {
    expect(textoResultado(r({ formato: "amrap", rounds: 7, reps: 5 }))).toBe("7 rounds + 5 reps");
    expect(textoResultado(r({ tempo_seg: 512 }))).toBe("8:32");
    expect(textoResultado(r({ concluido: false, time_cap_seg: 600, reps: 95 }))).toBe("Time cap (10:00) · 95 reps");
    expect(textoResultado(r({ formato: "emom", intervalos: [1, 1, 1, 0, 1] }))).toBe("4 de 5 intervalos");
    expect(textoResultado(r({ formato: "tabata", intervalos: [12, 11, 10, 10, 9, 9, 8, 8] }))).toBe("77 reps · menor round 8");
    expect(textoResultado(r({ tipo: "corrida", formato: null, tempo_seg: 270, distancia_m: 1000 }))).toBe("4:30 · 1 km");
  });
});

describe("comparação justa", () => {
  it("RX nunca com Scaled; adaptado nunca entra", () => {
    expect(comparaveis(r({}), r({ condicao: "scaled" }))).toBe(false);
    expect(comparaveis(r({ condicao: "adaptado" }), r({ condicao: "adaptado" }))).toBe(false);
    expect(melhorou(r({ tempo_seg: 300 }), r({ condicao: "scaled", tempo_seg: 400 }))).toBe(false);
  });
  it("benchmark só com a mesma versão; HYROX parcial nunca com completo", () => {
    expect(comparaveis(r({ benchmark: "fran", benchmark_versao: 1 }), r({ benchmark: "fran", benchmark_versao: 2 }))).toBe(false);
    expect(comparaveis(r({ tipo: "estacao", formato: null, completo: true }), r({ tipo: "estacao", formato: null, completo: false }))).toBe(false);
  });
  it("For Time: menor tempo vence; quem terminou fica na frente de quem estourou o cap", () => {
    expect(melhorou(r({ tempo_seg: 420 }), r({ tempo_seg: 480 }))).toBe(true);
    expect(melhorou(r({ concluido: false, reps: 120 }), r({ tempo_seg: 590 }))).toBe(false);
    expect(diferenca(r({ tempo_seg: 420 }), r({ tempo_seg: 480 }))).toBe("−1:00");
  });
  it("AMRAP: mais rounds e depois mais reps", () => {
    expect(melhorou(r({ formato: "amrap", rounds: 8, reps: 0 }), r({ formato: "amrap", rounds: 7, reps: 20 }))).toBe(true);
    expect(diferenca(r({ formato: "amrap", rounds: 9 }), r({ formato: "amrap", rounds: 7 }))).toBe("+2 rounds");
  });
  it("ranking do dia: RX e Scaled separados, adaptado fora", () => {
    const k = rankingDoWod([r({ tempo_seg: 500 }), r({ tempo_seg: 400 }), r({ condicao: "scaled", tempo_seg: 300 }), r({ condicao: "adaptado", tempo_seg: 200 })]);
    expect(k.rx.map((x) => x.tempo_seg)).toEqual([400, 500]);
    expect(k.scaled).toHaveLength(1);
  });
});

describe("corrida do HYROX como cardio", () => {
  it("soma só as corridas; estações ficam de fora", async () => {
    const { corridaDaSessao } = await import("./resultado");
    const c = corridaDaSessao([
      { tipo: "corrida", tempo_seg: 300, distancia_m: 1000 },
      { tipo: "estacao", tempo_seg: 240, distancia_m: 50 },
      { tipo: "corrida", tempo_seg: 330, distancia_m: 1000 },
    ]);
    expect(c).toEqual({ minutos: 11, km: 2 });
    expect(corridaDaSessao([{ tipo: "corrida", tempo_seg: 40, distancia_m: 200 }])).toBeNull();
  });
});

describe("Força do WOD (28/11/2026, caso da Laís)", () => {
  it("força com movimento pede resultado; a do treino montado (sem movimento) não", () => {
    expect(blocoPedeResultado({ tipo: "forca", movimentos: [{ nome: "Back Squat" }] })).toBe(true);
    expect(blocoPedeResultado({ tipo: "forca", movimentos: [] })).toBe(false);
    expect(blocoPedeResultado({ tipo: "metcon", movimentos: [] })).toBe(true);
    expect(blocoPedeResultado({ tipo: "aquecimento", movimentos: [{ nome: "x" }] })).toBe(false);
  });
  it("pede a maior carga e as repetições; texto “80 kg × 5 reps”", () => {
    expect(camposDoResultado("forca", null)).toEqual(["carga", "reps"]);
    expect(textoResultado({ bloco_id: "b", tipo: "forca", concluido: true, carga_kg: 80, reps: 5 })).toBe("80 kg × 5 reps");
    expect(textoResultado({ bloco_id: "b", tipo: "forca", concluido: true, carga_kg: 62.5 })).toBe("62,5 kg");
    expect(linhaConta("forca")).toBe(true);
    expect(linhaConta("aquecimento")).toBe(false);
  });
});

describe("Intervalado por tempo (01/01/2027: a soma do tempo dos rounds é o placar)", () => {
  const t = (x: Partial<ResultadoBloco>) => r({ formato: "intervalo", ...x });
  const porTempo = t({ tempo_seg: 382, intervalos: [70, 72, 75, 80, 85] });
  const porReps = t({ intervalos: [25, 25, 25, 24, 24] });
  it("soma os rounds e diz qual falta", () => {
    expect(somaDosRounds([70, 72, 75, 80, 85])).toEqual({ total: 382, faltam: [] });
    expect(somaDosRounds([70, 0, 75])).toEqual({ total: 145, faltam: [2] });
    expect(somaDosRounds([0, 0])).toEqual({ total: null, faltam: [] });
  });
  it("texto em tempo; o de repetições continua igual", () => {
    expect(textoResultado(porTempo)).toBe("6:22 · 5 rounds");
    expect(textoResultado(t({ tempo_seg: 382 }))).toBe("6:22");
    expect(textoResultado(porReps)).toBe("123 reps · menor round 24");
    expect(placarPorTempo(r({ formato: "tabata", tempo_seg: 240 }))).toBe(false);
  });
  it("menor tempo vence; tempo nunca se compara com repetições", () => {
    const melhor = t({ tempo_seg: 360 });
    expect(melhorou(melhor, porTempo)).toBe(true);
    expect(diferenca(melhor, porTempo)).toBe("−0:22");
    expect(comparaveis(porTempo, porReps)).toBe(false);
    expect(pontuacao(porReps)).toBe(123);
  });
  it("ranking: vale o jeito que mais gente anotou", () => {
    const k = rankingDoWod([porTempo, t({ tempo_seg: 360 }), porReps]);
    expect(k.rx.map((x) => x.tempo_seg)).toEqual([360, 382]);
    expect(k.outroPlacar).toBe(1);
    expect(rankingDoWod([porTempo, porReps, t({ reps: 130 })]).rx.map(pontuacao)).toEqual([130, 123]);
    expect(rankingDoWod([r({ tempo_seg: 400 })]).outroPlacar).toBe(0);
  });
});
