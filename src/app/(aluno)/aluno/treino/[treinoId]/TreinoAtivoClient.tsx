"use client";

// ============================================================================
// Treino ativo do aluno.
//  • Inicia uma SESSÃO real (client_key idempotente) e registra cada série com
//    client_key própria: reenviar nunca duplica, perder rede nunca apaga.
//  • Fila local (localStorage) com indicador "pendente de sincronização".
//  • Última carga/reps do mesmo exercício como referência (não substitui a escolha).
//  • Timer de descanso opcional que inicia ao concluir a série.
//  • "Não consegui" → pedido de adaptação. Finalização com resumo real.
// ============================================================================

import { BlocosWod } from "@/components/wod/BlocosWod";
import { EscolherParceirosBloco } from "@/components/montador/EscolherParceirosBloco";
import type { BlocoTreino } from "@/lib/modalidades/tipos";
import { RecadosAoVivo } from "@/components/ao-vivo/RecadosAoVivo";
import { MicroVitoriaFaixa } from "@/components/treinos/MicroVitoria";
import { microVitoria, TEXTO_MICRO, type MicroVitoria } from "@/lib/treino/micro-vitoria";
import { linkExecucao, textoExecucao } from "@/lib/treino/execucao-whatsapp";
import { TelaAcesaTreino } from "@/components/treinos/TelaAcesa";
import { COR_TECNICA, descreverTecnica, METODOS } from "@/lib/volume/tecnicas";
import { conferirSerie, virgulaPerdida, type Alerta } from "@/lib/treino/conferencia";
import { gruposDoTreino, proximoNoBloco, rodadaDoBloco, rotulosDosExercicios, type ItemTreino } from "@/lib/treino/blocos";
import { codigoBloco, juntarBlocosAdjacentes, parceiroParaBiset, sugestaoDeBiset, type ItemJuntar } from "@/lib/treino/tecnica-aluno";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { RestTimer } from "@/components/ui/RestTimer";
import { DescansoNoCartao } from "@/components/treinos/DescansoNoCartao";
import { LembretePush } from "@/components/aluno/LembretePush";
import { BotaoVideoTelaCheia, VideoTelaCheia } from "@/components/ui/VideoTelaCheia";
import { useToast } from "@/components/ui/Toast";
import { drenar, enfileirar, gerarClientKey, lerFila, type OperacaoFila } from "@/lib/sync/fila";
import { listarSeries, verificarPendencias } from "@/lib/treino/pendencias";
import { conviteSerieExtra, type Deficit } from "@/lib/treino/serie-extra";
import { CABECALHO_ALUNO } from "@/lib/auth/cabecalho";
import type { OpcaoTroca, TrocasDoExercicio } from "@/lib/treino/troca";
import { GRUPO_LABEL } from "@/lib/grupos";
import { RitmoTreino } from "@/components/aluno/RitmoTreino";
import { NotaDoPersonal } from "@/components/aluno/NotaDoPersonal";
import { estimarPrescricao, descansoAposSerie } from "@/lib/tempo/prescricao";
import { planoDaSessao } from "@/lib/tempo/plano-sessao";
import { offsetRelogio } from "@/lib/tempo/ritmo";
import { descansoDaRodada, mesclarParametros, type ParametrosTempo } from "@/lib/tempo/estimar";
import { aplicarRascunho, gravarRascunho, lerRascunho, limparRascunho, primeiroPendente, rascunhoDasSeries } from "@/lib/sync/rascunho";
import { dataBR } from "@/lib/format";
import type { SessaoCompleta, UltimaExecucao } from "@/lib/data/sessoes";
import { DICA_SUBIR_PESO, lerMeta, linhasSubirPeso, rotuloMeta, seriesQuePassaram, textoSubirPeso } from "@/lib/treino/meta-reps";
import { guardarTela } from "@/lib/offline/paginas";
import { conviteLiberado } from "@/lib/visitante/campanhas";
import type { CampanhaVisitante } from "@/lib/data/campanhas";
import { ConviteAmigo } from "@/components/visitante/ConviteAmigo";
import { PedirAvaliacao } from "@/components/visitante/PedirAvaliacao";
import { OfertaVisitante } from "@/components/visitante/OfertaVisitante";
import { useTravaVisitante } from "@/components/visitante/TravaVisitante";
import type { ExercicioPrescrito, SerieTipo, SessionSet } from "@/lib/supabase/types-sessoes";
import type { VideoSource } from "@/lib/video";
import { BRAND } from "@/config/brand";
import { PulsoCard } from "@/components/pulso/PulsoCard";
import { CancelarTreino } from "@/components/treinos/CancelarTreino";
import type { ContextoPulsoAluno } from "@/lib/data/pulso";
import { TelaChalala, type BaseConclusao } from "@/components/chalala/TelaChalala";
import { CardioDoTreino } from "@/components/strava/CardioDoTreino";
import { CardioAposTreino } from "@/components/cardio/CardioAposTreino";
import { OfertaPlano } from "@/components/ofertas/OfertaPlano";
import { OfertaNoDescanso } from "@/components/ofertas/OfertaNoDescanso";
import { travouNoHistorico } from "@/lib/ofertas/regras";
import { IncentivoIndicacao } from "@/components/indicacao/IncentivoIndicacao";
import { OPCOES_TEMPO_MIN, encurtarDescanso, ganhoDescansoReduzido, treinoPossivel } from "@/lib/treino/possivel";
import { dataLocal } from "@/lib/aderencia/calcular";
import { avaliarSerie, podeAvisar, principal, resumirExercicio, type Descoberta, type ExecucaoAnterior, type SerieReg } from "@/lib/evolucao/motor";
import { normalizarTecnica } from "@/lib/evolucao/adaptar";
import type { ConfigEvolucao } from "@/lib/data/evolucao";
import { AvisoEvolucao } from "@/components/evolucao/AvisoEvolucao";
import { bipe, usePrefsEvolucao } from "@/components/evolucao/preferencias";
import { LeituraRapida, marcarSugestao, sugestoesDaSessao, type ItemRapido } from "@/components/desbloqueia/LeituraRapida";
import { CHAMADA_CONTEXTO, REGRAS_DESBLOQUEIA, REPS_ALTAS, repsPrescritas, type PacoteTreino } from "@/lib/desbloqueia/motor";
import type { ContextoConhecimento } from "@/lib/desbloqueia/tipos";
import { enviarEvento } from "@/components/chalala/evento";
import { ehPorTempo, segundosPrevistos } from "@/lib/treino/medida";
import { FRASE_FACIL, LIMITE_FACIL, conviteVaiQueTaFacil } from "@/lib/chalala/facil";
import { CronometroSerie } from "./CronometroSerie";
import { SerieEmBlocos, type BlocoDigitado } from "./SerieEmBlocos";
import { ajusteDeBlocos, arredondarCarga, blocosComQuantidade, blocosPlanejados, configEfetiva, instrucaoTecnica, podeFinalizar, registraEmBlocos, blocosDaUltimaVez, repsParaSugerir, resumoTecnica, seriesDeFinalizacao, somaBlocos, type BlocoPlanejado } from "@/lib/treino/tecnica-config";
import { FRASES_CONFIANCA, confiancaAntesDoTreino, confiancaNoFim, podeMostrarConfianca } from "@/lib/chalala/confianca";
import { FRACAO_CONCLUSAO } from "@/lib/aderencia/calcular";
import { samuraiNoTreino, trofeusNoTreino, type ItemAlcance } from "@/lib/conquistas/ao-alcance";
import { ehHorarioSamurai } from "@/lib/conquistas/regras";
import type { DadosAlcance } from "@/lib/data/conquistas";
import { TrofeusDoTreino } from "@/components/conquistas/TrofeusDoTreino";
import { FRASES, avaliarProgressao, chalalaDaDescoberta, fraseDaTecnica, podeIntervir, serieDaTecnica, textoProgressao, type Registro } from "@/lib/chalala/treino";
import type { PercepcaoExercicio } from "@/lib/supabase/types-sessoes";
import { PRAZO_LEITURA_MS, fetchComPrazo } from "@/lib/sync/rede";
import { PADRAO_CARGA_VAZIO, anotaCarga, instrucaoPadrao, resumoPadrao, rotuloColunaCarga, tipoDePeso, type PadraoCarga, type TipoPeso, ehMaquina, instrucaoMaquina } from "@/lib/treino/padrao-carga";
import { EscolherPadraoCarga, LembreteAparelho, salvarPadraoCarga } from "@/components/treinos/PadraoCarga";
import { EscolherExercicio, type ItemBusca } from "@/components/livre/EscolherExercicio";
import { ehExercicioExtra, exercicioDoExtra, extrasQueCabem } from "@/lib/treino/exercicio-extra";

const CHAVE_OUTRO_APARELHO = "montinho:outro-aparelho";

/** Modo aula presencial: o personal registra o treino do aluno pelo painel. */
export type Presencial = { alunoId: string; nomeAluno: string; voltarHref: string; /** Prévia do montador: só mostra a tela que o aluno vê, sem começar nada. */ previa?: boolean };

type ExercicioView = ExercicioPrescrito & { video: VideoSource | null; instrucoes: string[]; descricao: string | null; /** Equipamentos da biblioteca (padrão de carga e lembrete do aparelho). */ equipamento?: string[]; /** Trocado hoje pelo aluno. */ trocado?: boolean };

type Props = {
  treino: { id: string; letra: string; nome: string; observacoes: string | null; tempos: Partial<ParametrosTempo>; /** 0133: blocos do WOD/HYROX/circuito (multimodalidade ligada). */ blocos?: BlocoTreino[] };
  exercicios: ExercicioView[];
  /** Biblioteca para o “＋ Exercício extra” (busca igual à do treino livre). */
  itensExtra?: ItemBusca[];
  /** Horário do servidor na renderização (corrige relógio do aparelho). */
  agoraServidor: number;
  ultimas: Record<string, UltimaExecucao | null>;
  /** Séries que ficaram para trás nos últimos dias (convite da série extra). */
  perdidas?: Record<string, Deficit>;
  /** Aula presencial (painel do personal). */
  presencial?: Presencial | null;
  /** Montinho Pulso (check-in de bem-estar); ausente na aula presencial. */
  pulso?: ContextoPulsoAluno | null;
  /** Visitante: oferta do fim do acesso e convite de amigo (0068), no fim do treino. */
  campanha?: (CampanhaVisitante & { ofertaHref: string | null }) | null;
  /** Aluno: incentivo da indicação premiada (0102/0103), alternando com o convite de desafio. */
  indicacao?: { aluno: boolean; fecharam: number } | null;
  /** Opções de troca por exercício do plano (regras do personal/catálogo). */
  trocas?: Record<string, TrocasDoExercicio>;
  /** Última execução de cada opção de troca (para vir preenchido). */
  ultimasTroca?: Record<string, UltimaExecucao | null>;
  sessaoInicial: SessaoCompleta | null;
  outraSessao: { id: string; treinoId: string | null; nome: string | null; series?: number } | null;
  sessaoConcluida: SessaoCompleta | null;
  /** Primeiro nome (só aparece no card se o aluno ativar). */
  nomeAluno?: string;
  /** “Meu treino possível hoje”: regra do personal (programa). */
  versaoReduzida?: { permitida: boolean; prioridades: string[] };
  /** Treino extra liberado que usa este treino (vem de /aluno/extra). */
  extra?: { id: string; titulo: string; recuperacao: string | null; tempoDisponivelMin: number | null } | null;
  /** Evolução Inteligente: histórico comparável por exercício e regras do personal. */
  historico?: Record<string, ExecucaoAnterior[]>;
  configEvolucao?: ConfigEvolucao;
  /** Montinho Desbloqueia: sugestões por momento e “por quê” escrito pelo personal. */
  desbloqueia?: PacoteTreino & { porques: Record<string, string> };
  /** Exercícios que já receberam o “Essa carga merece um chalalá!” nos últimos 14 dias. */
  progressoesRecentes?: string[];
  /** “É impossível dar errado!”: histórico do aluno para escolher o momento. */
  confianca?: { concluidas: number; diasDesdeUltimo: number | null; fichaNova: boolean } | null;
  /** Como o aluno anota o peso de anilhas e halteres (0070). */
  padraoCarga?: PadraoCarga;
  /** Troféus ao alcance: aviso de quantos dá para ganhar ao começar o treino. */
  alcance?: DadosAlcance | null;
};

const METRICA: Record<Descoberta["tipo"], string> = { recorde_carga: "recorde", recorde_reps: "recorde", mais_carga: "mais_carga", mais_reps: "mais_reps", acima_media: "acima_media" };
const identidade = (ex: ExercicioView) => ({ exercicioId: ex.trocado ? null : ex.id, bibliotecaId: ex.biblioteca_id ?? null, nome: ex.nome, tecnica: normalizarTecnica(ex.tecnica) });

type SerieLocal = {
  clientKey: string;
  serie: number;
  /** valida/aquecimento; séries de finalização usam o tipo da técnica (rest_pause, dropset, myo_reps). */
  tipo: SerieTipo;
  /** Pedaços digitados de uma série em blocos (rest-pause, drop-set, myo-reps, cluster, 3/7). */
  blocos?: BlocoDigitado[];
  carga: string;
  reps: string;
  /** O que fez da última vez: aparece apagadinho no campo e vale se tocar no ✓ sem digitar. */
  sugCarga?: string;
  sugReps?: string;
  rir: string;
  desconforto: string;
  concluida: boolean;
  sincronizada: boolean;
};

type EstadoSync = "sincronizado" | "pendente" | "enviando" | "offline" | "erro";

const CHECKIN_OPCOES = [
  { v: "muito_bem", l: "Muito bem" },
  { v: "normal", l: "Normal" },
  { v: "cansado", l: "Cansado" },
  { v: "desconforto", l: "Com desconforto" },
  { v: "prefiro_nao", l: "Prefiro não responder" },
] as const;

const TECNICA_LABEL: Record<string, string> = {
  normal: "",
  superset: "Superset: faça junto com o exercício do mesmo bloco, sem descanso entre eles.",
  biset: "Bi-set: dois exercícios em sequência, sem descanso entre eles.",
  dropset: "Drop set: ao chegar perto da falha, reduza a carga e continue sem descanso.",
  rest_pause: "Rest-pause: pause 10–15 s ao chegar perto da falha e continue até completar as reps.",
  cluster: "Cluster: divida a série em blocos curtos com pausas de 10–20 s.",
  piramide: "Pirâmide: a carga e as repetições mudam a cada série (veja a prescrição de cada uma).",
  isometria: "Isometria: segure a posição pelo tempo indicado.",
  unilateral: "Unilateral: faça um lado de cada vez. Registre uma série por lado ou o total.",
  myo_reps: "Myo-reps: faça a série até perto da falha, descanse 3–5 respirações e faça mini-séries curtas com a mesma carga.",
  piramide_decrescente: "Pirâmide decrescente: comece mais pesado e vá tirando peso, com mais repetições a cada série (veja a prescrição de cada uma).",
  triset: "Tri-set: três exercícios em sequência, sem descanso entre eles. Descanse só no fim da rodada.",
  combinado: "Combinado: dois exercícios feitos em sequência, sem descanso entre eles.",
  pre_exaustao: "Pré-exaustão: primeiro o exercício isolado, depois o composto, sem descanso entre eles.",
  tres_sete: "3/7: faça 3 repetições, descanse 15 s, depois 4, 5, 6 e 7 repetições, sempre com 15 s de pausa e a mesma carga.",
  super_slow: "Super slow: movimento bem lento, uns 4–5 s subindo e 4–5 s descendo, sem embalo.",
  negativo: "Negativo: capriche na descida, devagar e controlada (3–4 s); a subida pode ser normal.",
};

/** Prescrição de UMA série: “10-12/8-10/6-8” vale por posição (pirâmide escrita numa linha). */
function prescritoDaSerie(ex: ExercicioPrescrito, serie: number): string {
  const r = repsDaSerie(ex, serie) || ex.reps || "";
  const partes = r.split("/").map((x) => x.trim()).filter(Boolean);
  return partes.length > 1 ? (partes[serie - 1] ?? partes[partes.length - 1]) : r;
}

function repsDaSerie(ex: ExercicioPrescrito, serie: number): string {
  const cfg = ex.series_config as { modo?: string; series?: Array<{ ordem: number; reps: string }> } | null | undefined;
  if (cfg?.modo === "detalhado" && cfg.series?.length) return cfg.series[serie - 1]?.reps ?? ex.reps;
  return ex.reps;
}

/**
 * Pedaços planejados desta série quando ela é registrada em blocos (técnica
 * configurada no montador); null = série comum. Finalização: as séries a mais.
 * Nas principais: as últimas N séries válidas (cluster e 3/7: todas).
 */
function blocosDaSerie(ex: ExercicioPrescrito, s: SerieLocal, lista: SerieLocal[]): BlocoPlanejado[] | null {
  if (!ex.tecnica_config || !registraEmBlocos(ex.tecnica) || s.tipo === "aquecimento") return null;
  if (s.tipo !== "valida") return blocosPlanejados(ex.tecnica, ex.tecnica_config, prescritoDaSerie(ex, s.serie));
  const cfg = configEfetiva(ex.tecnica, ex.tecnica_config)!;
  if (podeFinalizar(ex.tecnica) && cfg.aplicar === "finalizacao") return null;
  const validas = lista.filter((x) => x.tipo === "valida");
  const pos = validas.findIndex((x) => x.clientKey === s.clientKey) + 1;
  const n = podeFinalizar(ex.tecnica) ? Math.max(1, cfg.series) : validas.length;
  return pos > validas.length - n ? blocosPlanejados(ex.tecnica, ex.tecnica_config, prescritoDaSerie(ex, s.serie)) : null;
}

const blocosDoSalvo = (b: SessionSet["blocos"] | undefined): BlocoDigitado[] | undefined =>
  Array.isArray(b) && b.length ? b.map((x) => ({ carga: x.carga != null ? String(x.carga).replace(".", ",") : "", reps: x.reps != null ? String(x.reps) : "" })) : undefined;

export function TreinoAtivoClient({ treino, exercicios: exerciciosPlano, ultimas: ultimasPlano, itensExtra = [], perdidas = {}, presencial = null, trocas = {}, ultimasTroca = {}, sessaoInicial, outraSessao, sessaoConcluida, agoraServidor, nomeAluno = "", versaoReduzida = { permitida: false, prioridades: [] }, extra = null, historico = {}, configEvolucao, desbloqueia, progressoesRecentes = [], confianca = null, campanha = null, indicacao = null, padraoCarga, alcance = null, pulso = null }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [prefsEvo] = usePrefsEvolucao();
  const [aviso, setAviso] = useState<Descoberta | null>(null);
  // A evolução também fica escrita no cartão do exercício (o aviso de cima some sozinho).
  const [evolucaoEx, setEvolucaoEx] = useState<Record<string, Descoberta>>({});
  // Ecossistema Chalalá no treino (lib/chalala/treino): frase do aviso, recado de
  // início, incentivo de progressão e técnica avançada. No máx. 2 por treino.
  const [chalalaAviso, setChalalaAviso] = useState<string | null>(null);
  const [inicioChalala, setInicioChalala] = useState<string | null>(null);
  const [trofeusAgora, setTrofeusAgora] = useState<ItemAlcance[] | null>(null);
  const [confiancaFim, setConfiancaFim] = useState<string | null>(null);
  const [progressaoChalala, setProgressaoChalala] = useState<Record<string, string>>({});
  const [tecnicaChalala, setTecnicaChalala] = useState<Record<string, number>>({});
  // “Vai que tá fácil!”: convite antes da última série (seId → índice da série e texto).
  const [facilChalala, setFacilChalala] = useState<Record<string, { idx: number; texto: string }>>({});
  const [sugestaoAviso, setSugestaoAviso] = useState<{ id: string; chamada: string } | null>(null);
  const [sugestaoDescanso, setSugestaoDescanso] = useState<{ id: string; chamada: string } | null>(null);
  const [leitura, setLeitura] = useState<ItemRapido | null>(null);
  const [sessao, setSessao] = useState<SessaoCompleta | null>(sessaoInicial);
  // “＋ Exercício extra” (04/11/2026): os exercícios a mais da sessão viram “exercícios do plano”
  // só nesta tela (id = o da linha da sessão); a ficha do personal não muda.
  const [ultimasExtras, setUltimasExtras] = useState<Record<string, UltimaExecucao | null>>({});
  const [buscandoExtra, setBuscandoExtra] = useState(false);
  const [adicionandoExtra, setAdicionandoExtra] = useState(false);
  const exercicios = useMemo<ExercicioView[]>(() => {
    const extras = (sessao ?? sessaoConcluida)?.exercicios.filter((se) => ehExercicioExtra(se) && !exerciciosPlano.some((e) => e.id === se.id)) ?? [];
    return extras.length ? [...exerciciosPlano, ...extras.map((se) => exercicioDoExtra(se, treino.id) as unknown as ExercicioView)] : exerciciosPlano;
  }, [exerciciosPlano, sessao, sessaoConcluida, treino.id]);
  const ultimas = useMemo(() => ({ ...ultimasPlano, ...ultimasExtras }), [ultimasPlano, ultimasExtras]);
  const [iniciando, setIniciando] = useState(false);
  const [series, setSeries] = useState<Record<string, SerieLocal[]>>({}); // session_exercise_id → séries
  const [aberto, setAberto] = useState<string | null>(() => sessaoInicial?.exercicios.find((e) => e.status === "pendente")?.id ?? sessaoInicial?.exercicios[0]?.id ?? null);
  // `fim` (epoch ms) permite retomar o descanso se o app fechar no meio dele.
  const [timer, setTimer] = useState<{ seg: number; key: number; fim: number; pausadoSeg?: number } | null>(null);
  // Padrão de carga (total × por lado) e “Outro aparelho hoje” por exercício da sessão.
  const [padrao, setPadrao] = useState<PadraoCarga>(padraoCarga ?? PADRAO_CARGA_VAZIO);
  const [trocandoPadrao, setTrocandoPadrao] = useState<TipoPeso | null>(null);
  const [outroAparelho, setOutroAparelho] = useState<Record<string, boolean>>({});
  // Sobrevive a recarregar a tela no meio do treino (só neste aparelho).
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const salvo = JSON.parse(sessionStorage.getItem(CHAVE_OUTRO_APARELHO) ?? "{}") as Record<string, boolean>;
        if (Object.keys(salvo).length) setOutroAparelho(salvo);
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);
  function marcarOutroAparelho(seId: string, v: boolean) {
    setOutroAparelho((cur) => {
      const novo = { ...cur, [seId]: v };
      if (!v) delete novo[seId];
      try {
        sessionStorage.setItem(CHAVE_OUTRO_APARELHO, JSON.stringify(novo));
      } catch {}
      return novo;
    });
  }
  async function escolherPadrao(tipo: TipoPeso, modo: PadraoCarga["anilhas"]) {
    const antes = padrao;
    setPadrao((p) => ({ ...p, [tipo]: modo }));
    setTrocandoPadrao(null);
    const salvo = await salvarPadraoCarga({ [tipo]: modo }, cab);
    if (salvo) setPadrao(salvo);
    else {
      setPadrao(antes);
      toast.warn("Não deu para salvar agora. Tente de novo com internet.");
    }
  }
  const [sync, setSync] = useState<EstadoSync>("sincronizado");
  const [pendentes, setPendentes] = useState(0);
  const [finalizando, setFinalizando] = useState(false);
  const [concluida, setConcluida] = useState<SessaoCompleta | null>(sessaoConcluida);
  const [feedback, setFeedback] = useState<"leve" | "ok" | "pesado" | "dor" | null>(null);
  const [adaptacaoAberta, setAdaptacaoAberta] = useState<string | null>(null);
  // Status marcado nesta tela (pular / não consegui) antes do servidor confirmar.
  const [statusEx, setStatusEx] = useState<Record<string, string>>({});
  // Microvitórias (Fase 1): 1º exercício e metade, no máximo 2 por treino.
  const [micro, setMicro] = useState<string | null>(null);
  // “⚡ Juntar em bi-set”: abre as caixinhas para escolher COM QUAL exercício (11/11/2026; antes juntava sozinho com o de baixo).
  const [escolhendoBiset, setEscolhendoBiset] = useState<string | null>(null);
  const microVistas = useRef(new Set<MicroVitoria>());
  const limparMicro = useCallback(() => setMicro(null), []);
  // Ritmo do treino (do cronômetro): “atrasado” destaca o atalho do bi-set.
  const [ritmoEstado, setRitmoEstado] = useState<string | null>(null);
  const [percepcaoEx, setPercepcaoEx] = useState<Record<string, PercepcaoExercicio>>({});
  const trava = useTravaVisitante();
  const [perguntandoEsforco, setPerguntandoEsforco] = useState<string | null>(null);
  // Conferência ao concluir: mostra o que falta marcar antes de finalizar.
  const [conferindo, setConferindo] = useState(false);
  const conferenciaRef = useRef<HTMLDivElement>(null);
  // Marcação fora do padrão aguardando confirmação do aluno.
  const [conferenciaSerie, setConferenciaSerie] = useState<{ seId: string; idx: number; alerta: Alerta } | null>(null);
  // Ritmo: pausas do treino (persistidas no rascunho) e correção do relógio do aparelho.
  const [pausas, setPausas] = useState<{ totalMs: number; desde: number | null }>({ totalMs: 0, desde: null });
  const [offsetMs, setOffsetMs] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- relógio do aparelho só existe no navegador
    setOffsetMs(offsetRelogio(agoraServidor, Date.now()));
  }, [agoraServidor]);
  const [checkinPre, setCheckinPre] = useState<(typeof CHECKIN_OPCOES)[number]["v"] | null>(pulso?.checkinPreHoje ?? null);
  const [checkinNota, setCheckinNota] = useState("");
  // Aula presencial: toda chamada leva o aluno da aula (validado no servidor).
  const alunoAula = presencial?.alunoId ?? null;
  const cab = useMemo((): Record<string, string> => { const h: Record<string, string> = {}; if (alunoAula) h[CABECALHO_ALUNO] = alunoAula; return h; }, [alunoAula]);
  const voltarHref = presencial ? presencial.voltarHref : "/aluno/treinar";
  // Meu treino possível hoje: tempo disponível (min) escolhido antes de começar.
  const [tempoDisp, setTempoDisp] = useState<number | null>(null);
  const [tempoOutro, setTempoOutro] = useState("");
  // “🎲 Livre” no tempo de hoje: em vez da ficha, um treino livre (sem tempo fixo).
  const [livreHoje, setLivreHoje] = useState(false);
  const [ajusteAberto, setAjusteAberto] = useState(false);
  // Modo foco (26/12/2026): durante o treino, o celular esconde o topo e o menu de baixo.
  const emFoco = !presencial && sessao?.status === "em_andamento";
  useEffect(() => {
    if (!emFoco) return;
    document.body.classList.add("treino-foco");
    return () => document.body.classList.remove("treino-foco");
  }, [emFoco]);
  const [abrindoLivre, setAbrindoLivre] = useState(false);
  async function comecarLivre() {
    if (trava.travado) return trava.abrir();
    setAbrindoLivre(true);
    const r = await fetch("/api/livre", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_key: `livre-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` }) }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (r?.ok && d?.id) return router.push(`/aluno/livre/${d.id}`);
    setAbrindoLivre(false);
    toast.error(d?.error ?? "Não foi possível começar agora.");
  }
  const [pedidoTempo, setPedidoTempo] = useState(false);
  // Opção do aluno para encaixar mais exercícios: descansos 20% menores.
  const [descansoMenor, setDescansoMenor] = useState(false);
  // Troca de exercício: painel aberto e trocas feitas nesta tela (seId → biblioteca_id; null = original).
  const [trocaAberta, setTrocaAberta] = useState<string | null>(null);
  // Tela do treino mais limpa (pedido do Montinho, 02/11/2026): o que não é a série de agora
  // fica no “⋯ Mais” do exercício; o detalhe do “subir o peso” e a explicação da técnica, a um toque.
  const [maisAberto, setMaisAberto] = useState<string | null>(null);
  // Lista antes de começar (03/11/2026, pedido do Montinho): tocar no exercício mostra o vídeo
  // (ou os passos, quando não tem vídeo), só para ver qual é.
  const [vendoVideo, setVendoVideo] = useState<ExercicioView | null>(null);
  const [vendoPassos, setVendoPassos] = useState<string | null>(null);
  const [subirAberto, setSubirAberto] = useState<Record<string, boolean>>({});
  const [tecnicaAberta, setTecnicaAberta] = useState<Record<string, boolean>>({});
  const [trocadoLocal, setTrocadoLocal] = useState<Record<string, string | null>>({});
  const [trocando, setTrocando] = useState(false);
  const drenando = useRef(false);
  // Rascunho (o que ainda não foi concluído): só é gravado depois de restaurado,
  // para a tela vazia do primeiro render não apagar o que estava guardado.
  const hidratadaRef = useRef<string | null>(null);
  const planejadasRef = useRef<Record<string, number>>({});
  const storage = typeof window !== "undefined" ? window.localStorage : null;

  // ------------------------------------------------------------------------
  // Estado local a partir da sessão (reconciliação com o servidor)
  // ------------------------------------------------------------------------
  const hidratar = useCallback(
    (s: SessaoCompleta) => {
      const fila = storage ? lerFila(storage, s.id) : [];
      const pendentesPorKey = new Map(fila.filter((f) => f.tipo === "serie").map((f) => [f.clientKey, f]));
      const next: Record<string, SerieLocal[]> = {};
      for (const [idx, se] of s.exercicios.entries()) {
        // O que o aluno fez da última vez aparece apagadinho no campo (não precisa apagar para digitar);
        // tocar no ✓ sem digitar usa esse valor.
        const exDoPlano = exercicios.find((e) => e.id === (se.exercicio_id ?? se.id)) ?? exercicios[idx];
        const anterior = se.substituido_de && se.biblioteca_id ? (ultimasTroca[se.biblioteca_id] ?? null) : exDoPlano ? ultimas[exDoPlano.id] : null;
        // Série a série do último treino: 1ª com a 1ª, 2ª com a 2ª… (aquecimentos fora); série a mais repete a última.
        const validasAntes = anterior?.series.filter((u) => u.tipo !== "aquecimento").sort((a, b) => a.serie - b.serie) ?? [];
        const daUltimaVez = (n: number) => validasAntes[n - 1] ?? validasAntes.at(-1) ?? null;
        const planejadas = Math.max(1, se.series_planejadas + ((se.prescricao as { series_aquecimento?: number })?.series_aquecimento ?? 0));
        // Séries de finalização (rest-pause/drop-set/myo-reps a mais, configuradas no montador).
        const nFin = exDoPlano && !se.substituido_de ? seriesDeFinalizacao(exDoPlano.tecnica, exDoPlano.tecnica_config) : 0;
        const tipoFin = (exDoPlano?.tecnica ?? "valida") as SerieTipo;
        const porSerie = new Map<number, SessionSet>();
        for (const x of se.series) porSerie.set(x.serie, x);
        const lista: SerieLocal[] = [];
        const aquec = (se.prescricao as { series_aquecimento?: number })?.series_aquecimento ?? 0;
        for (let i = 1; i <= Math.max(planejadas + nFin, se.series.length); i++) {
          const salvo = porSerie.get(i);
          const keyBase = `set:${se.id}:${i}`;
          const pend = [...pendentesPorKey.values()].find((f) => f.payload.session_exercise_id === se.id && f.payload.serie === i);
          const p = pend?.payload as { carga_kg?: number | null; reps?: number | null; rir?: number | null; desconforto?: number | null; blocos?: SessionSet["blocos"] } | undefined;
          lista.push({
            clientKey: salvo?.client_key ?? pend?.clientKey ?? keyBase,
            serie: i,
            tipo: salvo ? salvo.tipo : i <= aquec ? "aquecimento" : i > planejadas && i <= planejadas + nFin ? tipoFin : "valida",
            blocos: blocosDoSalvo(p?.blocos ?? salvo?.blocos),
            carga: p?.carga_kg != null ? String(p.carga_kg) : salvo?.carga_kg != null ? String(salvo.carga_kg) : "",
            reps: p?.reps != null ? String(p.reps) : salvo?.reps != null ? String(salvo.reps) : "",
            sugCarga: i <= aquec || daUltimaVez(i - aquec)?.carga_kg == null ? undefined : String(daUltimaVez(i - aquec)!.carga_kg).replace(".", ","),
            sugReps: (() => {
              if (i <= aquec) return undefined;
              const tipoHoje = salvo ? salvo.tipo : i > planejadas && i <= planejadas + nFin ? tipoFin : "valida";
              const r = repsParaSugerir(daUltimaVez(i - aquec), tipoHoje);
              return r == null ? undefined : String(r);
            })(),
            rir: p?.rir != null ? String(p.rir) : salvo?.rir != null ? String(salvo.rir) : "",
            desconforto: p?.desconforto != null ? String(p.desconforto) : salvo?.desconforto != null ? String(salvo.desconforto) : "",
            concluida: Boolean(salvo) || Boolean(pend),
            sincronizada: Boolean(salvo) && !pend,
          });
        }
        next[se.id] = lista;
        planejadasRef.current[se.id] = Math.max(planejadas + nFin, se.series.length);
      }
      // Volta de onde parou: valores digitados, séries extras, exercício aberto e descanso.
      const primeiraVez = hidratadaRef.current !== s.id;
      // O que foi digitado e ainda não marcado volta sempre do aparelho (também quando a
      // sessão é recarregada do servidor), para nada sumir.
      const rascunho = storage ? lerRascunho(storage, s.id) : null;
      const { series: comRascunho, restaurou } = aplicarRascunho(next, rascunho);
      setSeries(comRascunho);
      setPendentes(fila.length);
      setSync(fila.length ? "pendente" : "sincronizado");
      if (primeiraVez) {
        const ordem = s.exercicios.map((e) => e.id);
        setAberto(rascunho?.aberto && ordem.includes(rascunho.aberto) ? rascunho.aberto : primeiroPendente(ordem, comRascunho));
        if (rascunho?.pausas) setPausas(rascunho.pausas);
        const resta = rascunho?.descansoAte ? Math.ceil((rascunho.descansoAte - Date.now()) / 1000) : 0;
        if (resta > 0) setTimer({ seg: resta, key: Date.now(), fim: rascunho!.descansoAte! });
        const jaFez = Object.values(comRascunho).some((l) => l.some((x) => x.concluida));
        if (restaurou || jaFez) toast.success("Você voltou de onde parou. Nada do que registrou foi perdido.");
        hidratadaRef.current = s.id;
      }
    },
    [storage, toast, exercicios, ultimas, ultimasTroca]
  );

  // Chalalá: “Bora treinar?” uma vez por sessão (some na primeira série ou no ✕).
  useEffect(() => {
    if (!sessao || sessao.status !== "em_andamento" || presencial) return;
    const k = `montinho-chalala-inicio:${sessao.id}`;
    try {
      if (localStorage.getItem(k)) return;
      localStorage.setItem(k, "1");
    } catch {
      return;
    }
    // Momento de dúvida (1º treino, volta, ficha nova, cansaço, tempo curto)? A frase da
    // confiança substitui o “Bora treinar?” — no máx. 1 por dia e 3 por semana.
    const ctx = confianca ? confiancaAntesDoTreino({ ...confianca, checkin: sessao.checkin_pre, tempoCurto: !!sessao.tempo_disponivel_min }) : null;
    const usar = ctx && podeMostrarConfianca(lerConfianca(), new Date()) ? ctx : null;
    if (usar) gravarConfianca();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- recado de uma vez por sessão, guardado no aparelho
    setInicioChalala(usar ? FRASES_CONFIANCA[usar] : FRASES.inicio);
    enviarEvento({ tipo: "chalala_workout_started", origem: "treino", ref: usar ? `confianca_${usar}` : "bora" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao, presencial]);

  // Chalalá: “Essa carga merece um chalalá!” ao abrir o exercício (antes da 1ª série),
  // só com histórico real e sem dor/cansaço, no máx. 1 por treino e 1 a cada 14 dias.
  useEffect(() => {
    if (!sessao || sessao.status !== "em_andamento" || presencial || !aberto || progressaoChalala[aberto]) return;
    const i = sessao.exercicios.findIndex((x) => x.id === aberto);
    const se = sessao.exercicios[i];
    const ex = se ? (exercicios.find((e) => e.id === (se.exercicio_id ?? se.id)) ?? exercicios[i]) : undefined;
    if (!se || !ex || trocaAtiva(se) || (series[aberto] ?? []).some((x) => x.tipo === "valida" && x.concluida)) return;
    const ref = ex.biblioteca_id || ex.id;
    if (!podeIntervir(lerChalala(), "progressao", ex.nome)) return;
    const r = avaliarProgressao({
      atual: identidade(ex),
      historico: historico[ex.id] ?? [],
      repsPrescritas: ex.reps,
      hoje: dataLocal(new Date()),
      dorHoje: sessao.checkin_pre === "desconforto" || sessao.checkin_pre === "cansado",
      bloqueado: configEvolucao?.avisos_ativos === false || !prefsEvo.durante,
      mostradoRecente: progressoesRecentes.includes(ref),
    });
    if (!r.ok) return;
    registrarChalala({ tipo: "progressao", exercicio: ex.nome });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- decidido uma vez ao abrir o exercício
    setProgressaoChalala((p) => ({ ...p, [aberto]: textoProgressao(r) }));
    enviarEvento({ tipo: "chalala_progression_shown", ref, origem: "treino" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, sessao?.id, sessao?.status]);

  // Grava o rascunho a cada mudança (digitação, exercício aberto, descanso).
  useEffect(() => {
    if (!sessao || !storage || hidratadaRef.current !== sessao.id) return;
    gravarRascunho(storage, sessao.id, { series: rascunhoDasSeries(series, planejadasRef.current), aberto, descansoAte: timer?.fim ?? null, pausas });
  }, [series, aberto, timer, sessao, storage, pausas]);

  // Reconciliação com a fila local (localStorage é um sistema externo: sincroniza fora do render)
  useEffect(() => {
    if (!sessao) return;
    const id = window.setTimeout(() => hidratar(sessao), 0);
    return () => window.clearTimeout(id);
  }, [sessao, hidratar]);

  // Ao abrir ou voltar para a tela (botão “voltar”, trocar de app, desbloquear o celular),
  // busca a sessão no servidor: a página pode ter vindo de uma cópia antiga do navegador,
  // sem as séries já gravadas (aula do Denis, 27/10/2026). Sem internet, segue com o que tem.
  // A cópia antiga pode ser até de ANTES do “Começar” (sessão vazia): aí o id vem do endereço (?sessao=…).
  const sessaoId = sessao?.id ?? null;
  useEffect(() => {
    let vivo = true;
    const atualizar = () => {
      const id = sessaoId ?? new URLSearchParams(window.location.search).get("sessao");
      if (!id || presencial?.previa) return;
      fetchComPrazo(`/api/sessoes/${id}`, { headers: cab }, PRAZO_LEITURA_MS)
        .then((r) => (r.ok ? (r.json() as Promise<SessaoCompleta>) : null))
        .then((d) => {
          if (!vivo || !d || d.id !== id || d.status !== "em_andamento" || d.treino_id !== treino.id) return;
          setSessao((cur) => {
            if (cur && cur.id !== d.id) return cur;
            if (!cur) return d;
            const n = (x: SessaoCompleta) => x.exercicios.reduce((t, e) => t + e.series.length, 0) + x.exercicios.length * 1000;
            return n(d) !== n(cur) ? d : cur;
          });
        })
        .catch(() => undefined);
    };
    atualizar();
    const aoMostrar = (e: PageTransitionEvent) => { if (e.persisted) atualizar(); };
    const aoVer = () => { if (document.visibilityState === "visible") atualizar(); };
    window.addEventListener("pageshow", aoMostrar);
    document.addEventListener("visibilitychange", aoVer);
    return () => {
      vivo = false;
      window.removeEventListener("pageshow", aoMostrar);
      document.removeEventListener("visibilitychange", aoVer);
    };
  }, [sessaoId, cab, treino.id, presencial?.previa]);

  const online = useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true
  );

  // ------------------------------------------------------------------------
  // Envio idempotente da fila
  // ------------------------------------------------------------------------
  const enviar = useCallback(async (op: OperacaoFila) => {
    try {
      let res: Response;
      if (op.tipo === "serie") {
        res = await fetchComPrazo(`/api/sessoes/${op.sessionId}/series`, { method: "POST", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ ...op.payload, client_key: op.clientKey }) });
      } else if (op.tipo === "exercicio") {
        res = await fetchComPrazo(`/api/sessoes/${op.sessionId}/exercicios/${op.payload.session_exercise_id}`, { method: "PATCH", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify(op.payload.patch) });
      } else {
        res = await fetchComPrazo(`/api/sessoes/${op.sessionId}`, { method: "PATCH", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify(op.payload) });
      }
      if (res.ok) return { ok: true as const };
      const body = await res.json().catch(() => ({}));
      const definitivo = res.status === 400 || res.status === 404 || res.status === 409 || res.status === 403;
      return { ok: false as const, definitivo, erro: body.error ?? `HTTP ${res.status}` };
    } catch {
      return { ok: false as const, erro: "sem conexão" };
    }
  }, [cab]);

  const sincronizar = useCallback(async () => {
    if (!sessao || !storage || drenando.current) return;
    drenando.current = true;
    setSync("enviando");
    const r = await drenar(storage, sessao.id, enviar);
    drenando.current = false;
    setPendentes(r.restantes.length);
    if (r.restantes.length === 0) {
      setSync("sincronizado");
      setSeries((cur) => {
        const next: Record<string, SerieLocal[]> = {};
        for (const [k, v] of Object.entries(cur)) next[k] = v.map((s) => (s.concluida ? { ...s, sincronizada: true } : s));
        return next;
      });
    } else {
      setSync(online ? "erro" : "offline");
    }
    if (r.erro && r.restantes.length === 0) toast.warn(`Uma operação foi rejeitada pelo servidor: ${r.erro}`);
  }, [sessao, storage, enviar, online, toast]);

  // Acabou de salvar tudo no servidor: atualiza a cópia do treino guardada no celular
  // (a tela aberta com internet já é guardada pelo service worker; no máx. 1×/min).
  const copiaRef = useRef<{ sync: EstadoSync; em: number }>({ sync: "sincronizado", em: 0 });
  useEffect(() => {
    const antes = copiaRef.current.sync;
    copiaRef.current.sync = sync;
    if (!sessao || presencial || !online || sync !== "sincronizado" || antes === "sincronizado") return;
    const agora = Date.now();
    if (agora - copiaRef.current.em < 60_000) return;
    copiaRef.current.em = agora;
    void guardarTela(window.location.pathname + window.location.search);
  }, [sync, online, sessao, presencial]);

  // tenta drenar quando volta a conexão / a cada 20 s se houver pendências
  useEffect(() => {
    if (!sessao || !online || pendentes === 0) return;
    const inicial = window.setTimeout(() => void sincronizar(), 0);
    const id = window.setInterval(() => void sincronizar(), 20_000);
    return () => {
      window.clearTimeout(inicial);
      window.clearInterval(id);
    };
  }, [online, pendentes, sessao, sincronizar]);

  // ------------------------------------------------------------------------
  // Ações
  // ------------------------------------------------------------------------
  async function iniciar() {
    // Visitante depois dos 30 dias: em vez de começar, abre o convite para o WhatsApp.
    if (trava.travado && !presencial) return trava.abrir();
    setIniciando(true);
    try {
      const chave = `sess:${treino.id}:${new Date().toISOString().slice(0, 10)}:${gerarClientKey("s").slice(2, 10)}`;
      const res = await fetch("/api/sessoes", { method: "POST", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ treino_id: treino.id, client_key: chave, checkin_pre: checkinPre, checkin_pre_nota: checkinPre === "desconforto" && checkinNota.trim() ? checkinNota.trim() : null, tempo_disponivel_min: extra ? extra.tempoDisponivelMin : possivel && possivel.status !== "inviavel" && possivel.status !== "nao_autorizado" ? tempoDisp : null, descanso_reduzido: !extra && !!possivel?.descansoReduzido && possivel.status !== "inviavel", extra_id: extra?.id ?? null, recuperacao: extra?.recuperacao ?? null }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Não foi possível iniciar");
      setSessao(data as SessaoCompleta);
      setAberto((data as SessaoCompleta).exercicios[0]?.id ?? null);
      // Troféus que este treino pode dar (o Samurai vale pelo horário gravado pelo servidor).
      if (alcance && !presencial) {
        const reduzido = !extra && possivel?.status === "reduzido";
        const adiados = new Set(reduzido && possivel?.status === "reduzido" ? possivel.adiados.map((a) => a.id) : []);
        const itens = trofeusNoTreino({ medalhas: alcance.medalhas, aderencia: alcance.aderencia, tecnicasFeitas: new Set(alcance.tecnicasFeitas), treino: { exercicios: exercicios.filter((x) => !adiados.has(x.id)), extra: !!extra, reduzido } });
        const samurai = samuraiNoTreino(alcance.medalhas, ehHorarioSamurai((data as SessaoCompleta).iniciado_em));
        if (samurai) itens.push(samurai);
        if (itens.length) setTrofeusAgora(itens);
      }
      window.history.replaceState(null, "", `?sessao=${(data as SessaoCompleta).id}`);
      // Guarda no celular a tela do treino já começado (abre mesmo se a internet cair).
      if (!presencial) void guardarTela(window.location.pathname + window.location.search);
    } catch (e) {
      toast.error(
        typeof navigator !== "undefined" && !navigator.onLine
          ? "Para começar, o app precisa de internet só por um instante. Depois de começar, pode marcar as séries mesmo sem conexão."
          : e instanceof Error
            ? e.message
            : "Sem conexão para iniciar o treino. Tente de novo."
      );
    } finally {
      setIniciando(false);
    }
  }

  function atualizar(seId: string, idx: number, patch: Partial<SerieLocal>) {
    setSeries((cur) => ({ ...cur, [seId]: cur[seId].map((s, i) => (i === idx ? { ...s, ...patch } : s)) }));
  }

  // Bi-set/tri-set: exercícios do mesmo bloco viram uma coisa só na tela.
  // O bi-set que o aluno monta na hora (bloco_aluno) vale por cima do plano e fica lado a lado.
  function itensDoTreino(): ItemTreino[] {
    if (!sessao) return [];
    return juntarBlocosAdjacentes(
      sessao.exercicios.map((se, i) => {
        const e = exercicios.find((x) => x.id === (se.exercicio_id ?? se.id)) ?? exercicios[i];
        const doAluno = blocoDoAluno(se);
        return doAluno ? { id: se.id, bloco: doAluno, tecnica: "biset" } : { id: se.id, bloco: e?.bloco ?? null, tecnica: e?.tecnica ?? null };
      })
    );
  }
  const blocoDoAluno = (se: { prescricao?: unknown }) => ((se.prescricao as { bloco_aluno?: string | null } | null)?.bloco_aluno ?? null);

  /** Exercícios que ainda podem virar bi-set: com séries a fazer e fora de bi-set/tri-set. */
  function itensParaJuntar(): ItemJuntar[] {
    if (!sessao) return [];
    const grupos = gruposDoTreino(itensDoTreino());
    const cont = contagemSeries();
    return itensDoTreino().map((it) => {
      const se = sessao.exercicios.find((x) => x.id === it.id);
      const st = statusEx[it.id] ?? se?.status;
      const emGrupo = grupos.some((g) => g.ids.length > 1 && g.ids.includes(it.id));
      const c = cont[it.id];
      return { id: it.id, livre: !emGrupo && st !== "pulado" && st !== "nao_consegui" && !!c && c.feitas < c.planejadas, grupo: (se?.grupo_muscular as string | null) ?? null };
    });
  }

  /** Aluno junta dois exercícios em bi-set para ganhar tempo (grava na sessão; volta ao normal com “Separar”). */
  async function juntarEmBiset(a: string, b: string) {
    if (!sessao) return;
    const codigo = codigoBloco(sessao.exercicios.map((x) => blocoDoAluno(x)));
    setSessao((cur) => (cur ? { ...cur, exercicios: cur.exercicios.map((x) => (x.id === a || x.id === b ? { ...x, prescricao: { ...((x.prescricao as Record<string, unknown> | null) ?? {}), bloco_aluno: codigo } } : x)) } : cur));
    irParaExercicio(a);
    for (const id of [a, b]) await fetch(`/api/sessoes/${sessao.id}/exercicios/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bloco_aluno: codigo }) }).catch(() => undefined);
  }
  async function separarBiset(codigo: string) {
    if (!sessao) return;
    const ids = sessao.exercicios.filter((x) => blocoDoAluno(x) === codigo).map((x) => x.id);
    setSessao((cur) => (cur ? { ...cur, exercicios: cur.exercicios.map((x) => (ids.includes(x.id) ? { ...x, prescricao: { ...((x.prescricao as Record<string, unknown> | null) ?? {}), bloco_aluno: null } } : x)) } : cur));
    for (const id of ids) await fetch(`/api/sessoes/${sessao.id}/exercicios/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bloco_aluno: null }) }).catch(() => undefined);
  }
  function contagemSeries(mais?: string): Record<string, { feitas: number; planejadas: number }> {
    const c: Record<string, { feitas: number; planejadas: number }> = {};
    for (const [id, l] of Object.entries(series)) {
      const validas = l.filter((x) => x.tipo === "valida");
      c[id] = { feitas: validas.filter((x) => x.concluida).length + (id === mais ? 1 : 0), planejadas: validas.length };
    }
    return c;
  }
  function irParaExercicio(seId: string) {
    setAberto(seId);
    requestAnimationFrame(() => document.getElementById(`ex-${seId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function concluirSerie(seId: string, idx: number, ex: ExercicioView, silencioso = false, confirmado = false, correcao?: { carga?: number; reps?: number }) {
    // Fecha o teclado antes do descanso aparecer (no iPhone ele empurrava o descanso para fora da tela).
    if (!silencioso) (document.activeElement as HTMLElement | null)?.blur?.();
    if (!sessao || !storage) return;
    const sLocal = series[seId][idx];
    // Campo vazio + ✓ = repetiu o da última vez (o valor que aparece apagadinho).
    const usarSug = !sLocal.blocos?.length && ((!sLocal.carga.trim() && !!sLocal.sugCarga) || (!sLocal.reps.trim() && !!sLocal.sugReps));
    const s0 = usarSug ? { ...sLocal, carga: sLocal.carga.trim() || sLocal.sugCarga || "", reps: sLocal.reps.trim() || sLocal.sugReps || "" } : sLocal;
    if (usarSug && !correcao) atualizar(seId, idx, { carga: s0.carga, reps: s0.reps });
    const s1 = correcao ? { ...s0, ...(correcao.carga != null ? { carga: String(correcao.carga).replace(".", ",") } : {}), ...(correcao.reps != null ? { reps: String(correcao.reps) } : {}) } : s0;
    if (correcao) atualizar(seId, idx, { carga: s1.carga, reps: s1.reps });
    // Vírgula que sumiu (12/11/2026, caso da Brigida: teclado sem vírgula, 58,5 virou 585):
    // onde não dá para perguntar (concluir tudo de uma vez e séries em blocos), corrige sozinho e avisa.
    const s = (() => {
      if (correcao || outroAparelho[seId]) return s1;
      const nV = (v: string | undefined | null) => Number(String(v ?? "").replace(",", "."));
      const refs = [
        ...(series[seId] ?? []).filter((_, k) => k !== idx).flatMap((x) => [nV(x.carga), nV(x.blocos?.[0]?.carga)]),
        ...(ex.trocado ? [] : (ultimas[ex.id]?.series ?? []).map((x) => x.carga_kg ?? 0)),
      ].filter((n) => Number.isFinite(n) && n > 0);
      const fmtV = (n: number) => String(n).replace(".", ",");
      const trocas: string[] = [];
      const fix = (v: string) => {
        const c = virgulaPerdida(v.trim() ? nV(v) : null, refs, ex.grupo_muscular ?? null);
        if (c == null) return v;
        trocas.push(`${v} → ${fmtV(c)} kg`);
        return fmtV(c);
      };
      let r = s1;
      if (s1.blocos?.length) r = { ...s1, blocos: s1.blocos.map((b) => ({ ...b, carga: fix(b.carga) })) };
      else if (silencioso) r = { ...s1, carga: fix(s1.carga) };
      if (!trocas.length) return s1;
      atualizar(seId, idx, { carga: r.carga, blocos: r.blocos });
      toast.success(`Corrigimos a carga: ${trocas.join(", ")} (parece que faltou a vírgula). Se não era isso, ajuste antes de terminar.`);
      return r;
    })();
    // Série em blocos: reps = soma dos pedaços; carga = a do 1º pedaço (drop-set guarda cada uma).
    const planosBase = blocosDaSerie(ex, s, series[seId]);
    // O aluno pode ter posto ou tirado um drop: a carga sugerida de cada um segue a quantidade dele.
    const planosBlocos = planosBase && s.blocos && s.blocos.length !== planosBase.length ? blocosComQuantidade(ex.tecnica, ex.tecnica_config, prescritoDaSerie(ex, s.serie), s.blocos.length) : planosBase;
    const nBloco = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
    // Drop-set: drop sem carga digitada usa a carga sugerida (a que aparece em cinza).
    const c0 = nBloco((s.blocos?.[0]?.carga ?? s.carga) || "");
    const emBlocos = planosBlocos
      ? (s.blocos ?? [{ carga: s.carga, reps: "" }]).map((b, k) => (ex.tecnica === "dropset" && k > 0 && !b.carga.trim() && b.reps.trim() && c0 != null ? { ...b, carga: String(arredondarCarga(c0 * (planosBlocos[k]?.fracaoCarga ?? 1))) } : b))
      : null;
    const blocosPayload = emBlocos ? emBlocos.map((b) => ({ carga: nBloco(b.carga), reps: nBloco(b.reps) != null ? Math.round(nBloco(b.reps)!) : null })).filter((b) => b.reps != null || b.carga != null) : null;
    const reps = emBlocos ? (blocosPayload!.some((b) => b.reps != null) ? somaBlocos(emBlocos.map((b) => b.reps)) : null) : s.reps.trim() === "" ? null : Number(s.reps.replace(",", "."));
    // Outro aparelho hoje: só as repetições; a carga de referência fica a do aparelho de sempre.
    const outro = !!outroAparelho[seId];
    if (outro && blocosPayload) blocosPayload.forEach((b) => (b.carga = null));
    const carga = outro ? null : emBlocos ? (blocosPayload![0]?.carga ?? null) : s.carga.trim() === "" ? null : Number(s.carga.replace(",", "."));
    if (reps === null && carga === null && ex.tecnica !== "isometria") {
      toast.warn("Informe pelo menos as repetições para concluir a série.");
      return;
    }
    // Conferência: valor bem fora do padrão do aluno → pergunta antes de gravar.
    if (!silencioso && !confirmado && s.tipo === "valida" && !emBlocos && !outro) {
      const hoje = series[seId].filter((x, k) => k !== idx && x.concluida && x.tipo === "valida").map((x) => Number(x.carga.replace(",", ".")));
      const ult = ex.trocado ? [] : (ultimas[ex.id]?.series ?? []).filter((x) => x.tipo === "valida").map((x) => x.carga_kg ?? 0);
      const tp = ehPorTempo(ex) ? null : tipoDePeso({ nome: ex.nome, equipamento: ex.trocado ? [] : (ex.equipamento ?? []), unilateral: ex.unilateral });
      const alerta = conferirSerie({ carga, reps, repsPrescritas: repsDaSerie(ex, s.serie) || ex.reps, cargasReferencia: [...hoje, ...ult], grupo: ex.grupo_muscular ?? null, emSegundos: ehPorTempo(ex), padrao: tp ? { tipo: tp, modo: padrao[tp] } : null });
      if (alerta) {
        setConferenciaSerie({ seId, idx, alerta });
        requestAnimationFrame(() => document.getElementById(`confere-${seId}-${idx}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        return;
      }
    }
    setConferenciaSerie(null);
    const payload = {
      session_exercise_id: seId,
      serie: s.serie,
      tipo: s.tipo,
      carga_kg: Number.isFinite(carga as number) ? carga : null,
      reps: Number.isFinite(reps as number) ? Math.round(reps as number) : null,
      rir: s.rir === "" ? null : Number(s.rir),
      desconforto: s.desconforto === "" ? null : Number(s.desconforto),
      concluida_em: new Date().toISOString(),
      ...(blocosPayload?.length ? { blocos: blocosPayload } : {}),
    };
    enfileirar(storage, sessao.id, { tipo: "serie", sessionId: sessao.id, clientKey: s.clientKey, payload });
    atualizar(seId, idx, { concluida: true, sincronizada: false, ...(emBlocos ? { carga: carga != null ? String(carga).replace(".", ",") : "", reps: reps != null ? String(reps) : "" } : {}) });
    // Última série do exercício: leva a pessoa ao botão “Concluir exercício e ir para o próximo”.
    if (!silencioso && (series[seId] ?? []).every((x, k) => k === idx || x.tipo === "aquecimento" || x.concluida)) {
      setTimeout(() => document.getElementById(`concluir-${seId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
    }
    setPendentes((n) => n + 1);
    setSync("pendente");
    const ordem = sessao.exercicios.map((x) => x.id);
    // Descanso da versão do dia (pode ter sido encurtado ao começar).
    const doDia = (sessao.snapshot as { exercicios?: ExercicioPrescrito[] } | null)?.exercicios?.find((x) => x.id === ex.id) ?? ex;
    let descanso = descansoAposSerie(doDia, s.serie, ordem.indexOf(seId) === ordem.length - 1, temposSessao);
    // Próxima é uma série de finalização: descanso entre séries (ou o configurado entre finalizações).
    const proxFin = series[seId][idx + 1];
    if (proxFin && proxFin.tipo !== "valida" && proxFin.tipo !== "aquecimento") {
      const cfgFin = configEfetiva(ex.tecnica, ex.tecnica_config);
      descanso = s.tipo === "valida" ? (doDia.descanso_seg ?? mesclarParametros(temposSessao).descansoEntreSeriesSeg) : (cfgFin?.descansoSeg ?? 90);
    }
    // No bi-set: sem descanso entre os exercícios; vai direto para o próximo da rodada.
    let irPara: string | null = null;
    const grupo = s.tipo === "valida" ? gruposDoTreino(itensDoTreino()).find((g) => g.ids.length > 1 && g.ids.includes(seId)) : undefined;
    if (grupo) {
      const r = proximoNoBloco(grupo, seId, contagemSeries(seId));
      irPara = r.proximo !== seId ? r.proximo : null;
      if (!r.fimDaRodada) descanso = null;
      // Fim da rodada com mais rodadas pela frente: descanso padrão (1min30) do bi-set.
      else if (r.proximo) descanso = descansoDaRodada(descanso, mesclarParametros(temposSessao));
    }
    if (!silencioso && descanso && descanso > 0) {
      const seg = descanso;
      const fim = new Date().getTime() + seg * 1000;
      setTimer((t) => ({ seg, key: (t?.key ?? 0) + 1, fim }));
    }
    if (!silencioso && irPara) irParaExercicio(irPara);
    if (!silencioso && navigator.vibrate) navigator.vibrate(30);
    if (!silencioso) {
      const avisou = avisarEvolucao(seId, ex, { serie: s.serie, tipo: s.tipo, carga: payload.carga_kg, reps: payload.reps });
      // Próxima série é a da técnica avançada prescrita? Recado ANTES dela (nunca junto de outro aviso).
      if (!avisou && !avisarTecnica(seId, idx, ex)) avisarVaiQueTaFacil(seId, idx, ex);
      // Descanso: só depois de algumas séries e se nada foi sugerido nesta sessão.
      const feitas = Object.values(series).flat().filter((x) => x.concluida).length + 1;
      if (!avisou && descanso && descanso > 0 && feitas >= 3) setSugestaoDescanso(proporSugestao("descanso"));
    }
    void sincronizar();
  }

  /** Desbloqueia: no máximo 1 sugestão automática por sessão, só do que o aluno ainda não explorou. */
  function proporSugestao(ctx: ContextoConhecimento): { id: string; chamada: string } | null {
    const id = desbloqueia?.porContexto[ctx];
    if (!sessao || !id) return null;
    const ja = sugestoesDaSessao(sessao.id);
    if (ja.length >= REGRAS_DESBLOQUEIA.sugestoesPorSessao || ja.includes(id)) return null;
    marcarSugestao(sessao.id, id);
    enviarEvento({ tipo: "sugestao_vista", modelo: id, origem: "treino" });
    return { id, chamada: CHAMADA_CONTEXTO[ctx] };
  }
  function abrirLeitura(id: string | null | undefined) {
    const item = id ? desbloqueia?.itens[id] : null;
    if (item) setLeitura(item);
  }

  /** Opção de troca ativa neste exercício da sessão (ou null = o do plano). */
  function trocaAtiva(se: SessaoCompleta["exercicios"][number]): OpcaoTroca | null {
    const bid = se.id in trocadoLocal ? trocadoLocal[se.id] : se.substituido_de ? se.biblioteca_id : null;
    if (!bid) return null;
    const op = (trocas[se.exercicio_id ?? ""]?.opcoes ?? []).find((o) => o.id === bid);
    return op ?? { id: bid, nome: se.nome, grupo: (se.grupo_muscular ?? "outro") as OpcaoTroca["grupo"], rapido: false, motivo: "", alerta: null, video: null };
  }

  /** Troca (ou desfaz) e já preenche peso/reps com a última vez do novo exercício. */
  async function trocarExercicio(se: SessaoCompleta["exercicios"][number], bibliotecaId: string | null) {
    if (!sessao) return;
    const jaFez = (series[se.id] ?? []).some((x) => x.tipo !== "aquecimento" && x.concluida);
    if (jaFez && pendentes > 0) {
      toast.warn("Espere suas séries sincronizarem (precisa de internet) e tente trocar de novo.");
      return;
    }
    setTrocando(true);
    const res = await fetch(`/api/sessoes/${sessao.id}/exercicios/${se.id}/trocar`, { method: "POST", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ biblioteca_id: bibliotecaId, original: { nome: se.substituido_de?.nome ?? exercicios.find((e) => e.id === (se.exercicio_id ?? se.id))?.nome ?? se.nome, biblioteca_id: se.substituido_de ? se.substituido_de.biblioteca_id : (exercicios.find((e) => e.id === (se.exercicio_id ?? se.id))?.biblioteca_id ?? null) } }) }).catch(() => null);
    setTrocando(false);
    const corpo = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) {
      toast.error(corpo.error ?? "Sem conexão: não deu para trocar agora.");
      return;
    }
    if (jaFez) {
      // Dividido no servidor: recarrega a sessão (exercício anterior fechado + o novo com as séries que faltam).
      const nova = await fetch(`/api/sessoes/${sessao.id}`, { headers: cab }).then((r) => (r.ok ? (r.json() as Promise<SessaoCompleta>) : null)).catch(() => null);
      setTrocaAberta(null);
      if (nova) {
        setSessao(nova);
        const novoId = (corpo as { exercicio?: { id?: string } }).exercicio?.id;
        if (novoId) setAberto(novoId);
      }
      toast.success("Exercício trocado! As séries feitas ficaram no anterior; as que faltam seguem no novo.");
      return;
    }
    setTrocadoLocal((cur) => ({ ...cur, [se.id]: bibliotecaId }));
    setTrocaAberta(null);
    const exDoPlano = exercicios.find((e) => e.id === (se.exercicio_id ?? se.id));
    const anterior = bibliotecaId ? ultimasTroca[bibliotecaId] : exDoPlano ? ultimas[exDoPlano.id] : null;
    const validasAntes = anterior?.series.filter((u) => u.tipo !== "aquecimento").sort((a, b) => a.serie - b.serie) ?? [];
    setSeries((cur) => {
      let n = 0;
      return {
        ...cur,
        [se.id]: (cur[se.id] ?? []).map((x) => {
          if (x.concluida || x.tipo === "aquecimento") return x;
          const u = validasAntes[n++] ?? validasAntes.at(-1) ?? null;
          const r = repsParaSugerir(u, x.tipo);
          return { ...x, carga: "", reps: "", sugCarga: u?.carga_kg != null ? String(u.carga_kg).replace(".", ",") : undefined, sugReps: r != null ? String(r) : undefined };
        }),
      };
    });
    toast.success(bibliotecaId ? "Exercício trocado. Séries e repetições continuam as do seu treino." : "Voltou para o exercício do plano.");
  }

  // “É impossível dar errado!”: quando já apareceu neste aparelho (limite por dia/semana).
  function lerConfianca(): string[] {
    try {
      return JSON.parse(localStorage.getItem("montinho-confianca") ?? "[]") as string[];
    } catch {
      return [];
    }
  }
  function gravarConfianca() {
    try {
      localStorage.setItem("montinho-confianca", JSON.stringify([...lerConfianca(), new Date().toISOString()].slice(-10)));
    } catch {
      /* ignora */
    }
  }

  // Registro local do orquestrador do Chalalá (por sessão).
  function lerChalala(): Registro[] {
    if (!sessao) return [];
    try {
      return JSON.parse(localStorage.getItem(`montinho-chalala:${sessao.id}`) ?? "[]") as Registro[];
    } catch {
      return [];
    }
  }
  function registrarChalala(r: Registro) {
    if (!sessao) return;
    try {
      localStorage.setItem(`montinho-chalala:${sessao.id}`, JSON.stringify([...lerChalala(), r]));
    } catch {
      /* ignora */
    }
  }
  function avisarTecnica(seId: string, idx: number, ex: ExercicioView): boolean {
    const lista = series[seId] ?? [];
    const prox = lista[idx + 1];
    if (seriesDeFinalizacao(ex.tecnica, ex.tecnica_config)) {
      // Finalização: o recado vem antes da 1ª série a mais (rest-pause/drop-set).
      if (!fraseDaTecnica(ex.tecnica) || !prox || prox.concluida || prox.tipo === "valida" || prox.tipo === "aquecimento" || lista[idx]?.tipo !== "valida") return false;
    } else {
      const validas = lista.filter((x) => x.tipo === "valida").length;
      const alvo = serieDaTecnica({ tecnica: ex.tecnica, tecnicaExtras: ex.tecnica_extras, tecnicaSeries: ex.tecnica_series }, validas);
      if (!alvo || !prox || prox.tipo !== "valida" || prox.concluida) return false;
      if (lista.slice(0, idx + 2).filter((x) => x.tipo === "valida").length !== alvo) return false;
    }
    if (!podeIntervir(lerChalala(), "tecnica", ex.nome)) return false;
    registrarChalala({ tipo: "tecnica", exercicio: ex.nome });
    setTecnicaChalala((t) => ({ ...t, [seId]: idx + 1 }));
    enviarEvento({ tipo: "chalala_advanced_technique_shown", ref: ex.tecnica, origem: "treino" });
    return true;
  }

  /** “Vai que tá fácil!”: só antes da ÚLTIMA série válida, se as de hoje saíram fáceis (lib/chalala/facil). */
  function avisarVaiQueTaFacil(seId: string, idx: number, ex: ExercicioView) {
    if (!sessao || facilChalala[seId]) return;
    const lista = (series[seId] ?? []).map((x, k) => (k === idx ? { ...x, concluida: true } : x));
    const pendentes = lista.map((x, k) => ({ x, k })).filter(({ x }) => x.tipo === "valida" && !x.concluida);
    if (pendentes.length !== 1) return;
    const prox = pendentes[0];
    const validas = lista.filter((x) => x.tipo === "valida").length;
    const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
    const texto = conviteVaiQueTaFacil({
      feitas: lista.filter((x) => x.tipo === "valida" && x.concluida).map((x) => ({ reps: num(x.reps), rir: num(x.rir), desconforto: num(x.desconforto), prescrito: prescritoDaSerie(ex, x.serie) })),
      proximaEhUltima: true,
      porTempo: ehPorTempo(ex),
      temCarga: lista.some((x) => x.concluida && (num(x.carga) ?? 0) > 0),
      checkin: sessao.checkin_pre,
      tempoCurto: !!sessao.tempo_disponivel_min,
      ultimaComTecnica: serieDaTecnica({ tecnica: ex.tecnica, tecnicaExtras: ex.tecnica_extras, tecnicaSeries: ex.tecnica_series }, validas) === validas,
      desligado: configEvolucao?.vai_que_ta_facil === false,
    });
    if (!texto) return;
    let ja: string[] = [];
    try {
      ja = JSON.parse(localStorage.getItem(`montinho-facil:${sessao.id}`) ?? "[]") as string[];
    } catch {
      ja = [];
    }
    if (ja.length >= LIMITE_FACIL.porTreino || ja.includes(seId)) return;
    try {
      localStorage.setItem(`montinho-facil:${sessao.id}`, JSON.stringify([...ja, seId]));
    } catch {
      /* ignora */
    }
    setFacilChalala((f) => ({ ...f, [seId]: { idx: prox.k, texto } }));
    enviarEvento({ tipo: "chalala_vai_que_ta_facil", origem: "treino" });
  }

  /** Evolução Inteligente: no máximo 1 aviso por exercício e 3 por sessão (limites do personal). */
  function avisarEvolucao(seId: string, ex: ExercicioView, serie: SerieReg): boolean {
    if (!sessao || !prefsEvo.durante || configEvolucao?.avisos_ativos === false) return false;
    const permitidas = configEvolucao?.metricas ?? ["recorde", "mais_carga", "mais_reps", "acima_media"];
    const ds = avaliarSerie({ ...identidade(ex), serie, dor: sessao.checkin_pre === "desconforto" }, historico[ex.id] ?? []).filter((d) => permitidas.includes(METRICA[d.tipo] as never));
    const d = principal(ds, { soRecordes: prefsEvo.modo === "recordes" });
    if (!d) return false;
    const chave = `montinho-evo-avisos:${sessao.id}`;
    let mostrados: Array<{ exercicio: string }> = [];
    try {
      mostrados = JSON.parse(localStorage.getItem(chave) ?? "[]");
    } catch {
      mostrados = [];
    }
    if (!podeAvisar(mostrados, ex.nome, { porExercicio: configEvolucao?.max_por_exercicio ?? 1, porSessao: configEvolucao?.max_por_sessao ?? 3 })) return false;
    try {
      localStorage.setItem(chave, JSON.stringify([...mostrados, { exercicio: ex.nome }]));
    } catch {
      /* ignora */
    }
    setAviso(d);
    setEvolucaoEx((cur) => ({ ...cur, [seId]: d }));
    const c = chalalaDaDescoberta(d.tipo);
    if (c && podeIntervir(lerChalala(), c.tipo, ex.nome)) {
      registrarChalala({ tipo: c.tipo, exercicio: ex.nome });
      setChalalaAviso(c.frase);
      enviarEvento({ tipo: c.tipo === "recorde" ? "chalala_record_unlocked" : "chalala_reps_evolution_shown", origem: "treino" });
    } else setChalalaAviso(null);
    setSugestaoAviso(d.tipo.startsWith("recorde") ? proporSugestao("recorde") : d.tipo === "mais_reps" ? proporSugestao("mais_reps") : null);
    if (prefsEvo.sons) bipe();
    return true;
  }

  /** “＋ Exercício extra”: entra um exercício da biblioteca no fim do treino (3 séries de 10–12). */
  async function adicionarExercicioExtra(it: ItemBusca) {
    if (!sessao || adicionandoExtra) return;
    setAdicionandoExtra(true);
    setBuscandoExtra(false);
    try {
      const r = await fetch(`/api/sessoes/${sessao.id}/exercicios`, { method: "POST", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ client_key: gerarClientKey("x"), biblioteca_id: it.id }) });
      const j = (await r.json().catch(() => ({}))) as { exercicio?: SessaoCompleta["exercicios"][number]; ultima?: UltimaExecucao | null; error?: string };
      if (!r.ok || !j.exercicio) {
        toast.error(j.error ?? "Não foi possível adicionar agora. Confira a internet e tente de novo.");
        return;
      }
      const novo = { ...j.exercicio, series: j.exercicio.series ?? [] };
      setUltimasExtras((cur) => ({ ...cur, [novo.id]: j.ultima ?? null }));
      setSessao((cur) => (cur && !cur.exercicios.some((x) => x.id === novo.id) ? { ...cur, exercicios: [...cur.exercicios, novo] } : cur));
      setAberto(novo.id);
      toast.success(`${novo.nome} entrou no treino. Bom bônus! 💪`);
    } finally {
      setAdicionandoExtra(false);
    }
  }

  /** Tira uma série extra ainda não feita (tocou em “+ Série extra” sem querer). */
  function removerSerieExtra(seId: string, idx: number) {
    setSeries((cur) => {
      const lista = cur[seId] ?? [];
      if (!lista[idx] || lista[idx].concluida) return cur;
      const depois = lista.slice(idx + 1);
      const renumerar = !depois.some((x) => x.concluida);
      return { ...cur, [seId]: [...lista.slice(0, idx), ...depois.map((x) => (renumerar ? { ...x, serie: x.serie - 1 } : x))] };
    });
  }

  function adicionarSerieExtra(seId: string) {
    const sufixo = gerarClientKey("x").slice(2, 8); // gerado fora do updater (updater precisa ser puro)
    setSeries((cur) => {
      const lista = cur[seId] ?? [];
      const n = lista.length + 1;
      return { ...cur, [seId]: [...lista, { clientKey: `set:${seId}:${n}:${sufixo}`, serie: n, tipo: "valida", carga: "", reps: "", rir: "", desconforto: "", concluida: false, sincronizada: false }] };
    });
  }

  function marcarExercicio(seId: string, status: "pendente" | "pulado" | "nao_consegui" | "concluido", percepcao?: PercepcaoExercicio | null) {
    if (!sessao || !storage) return;
    const patch = percepcao !== undefined ? { status, percepcao } : { status };
    enfileirar(storage, sessao.id, { tipo: "exercicio", sessionId: sessao.id, clientKey: `ex:${seId}:${status}:${percepcao ?? "-"}`, payload: { session_exercise_id: seId, patch } });
    setStatusEx((cur) => ({ ...cur, [seId]: status }));
    if (percepcao) setPercepcaoEx((cur) => ({ ...cur, [seId]: percepcao }));
    setPendentes((n) => n + 1);
    void sincronizar();
  }

  /** Finaliza o exercício com a percepção de esforço e já abre o próximo pendente. */
  function finalizarExercicio(seId: string, percepcao: PercepcaoExercicio | null) {
    if (!sessao) return;
    marcarExercicio(seId, "concluido", percepcao);
    if (!presencial) {
      const feitos = sessao.exercicios.filter((se) => se.id === seId || (statusEx[se.id] ?? se.status) === "concluido").length;
      const mv = microVitoria(feitos, sessao.exercicios.length, microVistas.current, checkinPre === "desconforto");
      if (mv) {
        microVistas.current.add(mv);
        setMicro(TEXTO_MICRO[mv]);
      }
    }
    setPerguntandoEsforco(null);
    abrirProximo(seId);
  }

  /** Fecha o exercício e abre o próximo ainda pendente (ou fecha tudo, se não houver). */
  function abrirProximo(seId: string) {
    if (!sessao) return;
    const ordem = sessao.exercicios.map((x) => x.id);
    const proximo = ordem.slice(ordem.indexOf(seId) + 1).find((id) => {
      const st = statusEx[id] ?? sessao.exercicios.find((x) => x.id === id)?.status;
      return st !== "concluido" && st !== "pulado" && st !== "nao_consegui" && (series[id] ?? []).some((x) => x.tipo === "valida" && !x.concluida);
    });
    setAberto(proximo ?? null);
    if (proximo) setTimeout(() => document.getElementById(`ex-${proximo}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }

  /**
   * "Pular hoje": antes o toque registrava, mas nada mudava na tela (o aviso
   * ficava no cabeçalho, fora da vista, e a contagem de séries não descontava).
   * Agora confirma, segue para o próximo e dá para desfazer abrindo o exercício.
   */
  function pularExercicio(seId: string, nome: string) {
    marcarExercicio(seId, "pulado");
    toast.success(`${nome}: pulado hoje. Para desfazer, toque nele de novo.`);
    abrirProximo(seId);
  }
  function desfazerPulo(seId: string) {
    marcarExercicio(seId, "pendente");
    setAberto(seId);
  }

  async function pedirAdaptacao(ex: ExercicioView, seId: string, motivo: "nao_consegui" | "desconforto" | "sem_equipamento", descricao: string) {
    try {
      if (presencial) {
        // Na aula o personal já está vendo: só registra, sem abrir pedido de ajuste.
        marcarExercicio(seId, "nao_consegui");
        setAdaptacaoAberta(null);
        toast.success("Marcado como não feito hoje.");
        abrirProximo(seId);
        return;
      }
      const res = await fetch("/api/adaptacoes", { method: "POST", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ session_id: sessao?.id ?? null, session_exercise_id: seId, exercicio_id: ex.id, exercicio_nome: ex.nome, motivo, descricao: descricao || null }) });
      if (!res.ok) throw new Error();
      marcarExercicio(seId, "nao_consegui");
      toast.success(`Pedido enviado. O ${BRAND.name} vai revisar este exercício.`);
      setAdaptacaoAberta(null);
      abrirProximo(seId);
    } catch {
      toast.error("Não foi possível enviar agora. Tente de novo quando a conexão voltar.");
    }
  }

  async function finalizar(status: "concluida" | "abandonada") {
    if (!sessao || !storage) return;
    setFinalizando(true);
    enfileirar(storage, sessao.id, { tipo: "finalizar", sessionId: sessao.id, clientKey: `fim:${sessao.id}`, payload: { status, feedback_percepcao: feedback, pausado_seg: Math.round((pausas.totalMs + (pausas.desde ? new Date().getTime() + offsetMs - pausas.desde : 0)) / 1000) } });
    setPendentes((n) => n + 1);
    // Nada aqui pode deixar o botão girando para sempre: cada envio tem prazo
    // (fetchComPrazo) e qualquer falha devolve o botão ao aluno.
    let r: Awaited<ReturnType<typeof drenar>>;
    try {
      r = await drenar(storage, sessao.id, enviar);
    } catch {
      r = { confirmadas: 0, restantes: lerFila(storage, sessao.id), erro: "sem conexão" };
    }
    setPendentes(r.restantes.length);
    if (r.restantes.length) {
      setSync(online ? "erro" : "offline");
      setFinalizando(false);
      toast.warn("Suas séries ficaram guardadas no aparelho. Assim que a conexão voltar, finalizamos o treino automaticamente.");
      return;
    }
    limparRascunho(storage, sessao.id);
    // O treino já está salvo; o resumo do servidor é só um extra (sem ele, usa o daqui).
    const data = await fetchComPrazo(`/api/sessoes/${sessao.id}`, { headers: cab }, PRAZO_LEITURA_MS)
      .then((res) => (res.ok ? (res.json() as Promise<SessaoCompleta>) : null))
      .catch(() => null);
    setConcluida(data ?? { ...sessao, status });
    if (!presencial) {
      const parcial = status === "abandonada" || (totalPlanejado > 0 && totalFeito / totalPlanejado < FRACAO_CONCLUSAO);
      const ctx = confiancaNoFim({ parcial, dor: sessao.checkin_pre === "desconforto" });
      const usar = ctx && podeMostrarConfianca(lerConfianca(), new Date()) ? ctx : null;
      if (usar) {
        gravarConfianca();
        setConfiancaFim(FRASES_CONFIANCA[usar]);
      }
      if (status === "concluida" || usar) enviarEvento({ tipo: "chalala_workout_completed", origem: "fim_treino", ...(usar ? { ref: `confianca_${usar}` } : {}) });
    }
    setFinalizando(false);
    router.refresh();
  }

  // ------------------------------------------------------------------------
  // Telas
  // ------------------------------------------------------------------------
  // Exercício pulado ou "não consegui" sai da conta de séries: senão o
  // "X séries ainda sem marcar" não mudava depois de pular.
  const fora = (seId: string) => { const st = statusEx[seId] ?? sessao?.exercicios.find((x) => x.id === seId)?.status; return st === "pulado" || st === "nao_consegui"; };
  // Série extra (“+ Série extra” ou exercício extra) ainda não feita é opcional: não entra
  // na conta nem fica “faltando” (pedido do Montinho, 04/11/2026). Limite = séries previstas.
  const limites: Record<string, number> = {};
  for (const [i, se] of (sessao?.exercicios ?? []).entries()) {
    if (ehExercicioExtra(se)) { limites[se.id] = 0; continue; }
    const exDo = exercicios.find((e) => e.id === (se.exercicio_id ?? se.id)) ?? exercicios[i];
    const aquecSe = (se.prescricao as { series_aquecimento?: number } | null)?.series_aquecimento ?? 0;
    const fin = exDo && !se.substituido_de ? seriesDeFinalizacao(exDo.tecnica, exDo.tecnica_config) : 0;
    limites[se.id] = Math.max(1, se.series_planejadas + aquecSe) + fin;
  }
  const ehExtraAberta = (seId: string, s: { serie: number; concluida: boolean }) => !s.concluida && s.serie > (limites[seId] ?? Infinity);
  const seriesContadas = Object.entries(series).filter(([id]) => !fora(id)).flatMap(([id, l]) => l.filter((s) => !ehExtraAberta(id, s)));
  const totalPlanejado = seriesContadas.filter((s) => s.tipo === "valida").length;
  const totalFeito = seriesContadas.filter((s) => s.tipo === "valida" && s.concluida).length;
  // Plano de tempo congelado no início da sessão (snapshot); sem snapshot, usa o treino atual.
  // (o React Compiler memoriza estes cálculos)
  const blocosSessao = (sessao?.snapshot as { blocos?: BlocoTreino[] } | null | undefined)?.blocos ?? [];
  const snapshotSessao = sessao?.snapshot as { treino?: { tempos?: Partial<ParametrosTempo> }; exercicios?: ExercicioPrescrito[] } | null | undefined;
  const temposSessao: Partial<ParametrosTempo> = snapshotSessao?.treino?.tempos ?? treino.tempos ?? {};
  // Bi-set montado pelo aluno e “＋ Exercício extra” entram na previsão (planoDaSessao).
  const plano = estimarPrescricao(planoDaSessao((snapshotSessao?.exercicios ?? exercicios) as ExercicioPrescrito[], sessao?.exercicios, exercicios as unknown as ExercicioPrescrito[]), temposSessao);
  const descansoDoDia = (ex: ExercicioPrescrito) => snapshotSessao?.exercicios?.find((x) => x.id === ex.id)?.descanso_seg ?? ex.descanso_seg;
  const exerciciosFeitos = sessao
    ? sessao.exercicios.filter((se) => {
        const st = statusEx[se.id] ?? se.status;
        if (st === "pulado" || st === "nao_consegui") return true;
        const l = (series[se.id] ?? []).filter((x) => x.tipo === "valida" && !(ehExercicioExtra(se) && !x.concluida) && !(x.serie > (limites[se.id] ?? Infinity) && !x.concluida));
        return l.length > 0 && l.every((x) => x.concluida);
      }).length
    : 0;
  function pausar() {
    const agora = new Date().getTime() + offsetMs;
    setPausas((p) => (p.desde ? p : { ...p, desde: agora }));
  }
  function retomar() {
    const agora = new Date().getTime() + offsetMs;
    setPausas((p) => (p.desde ? { totalMs: p.totalMs + Math.max(0, agora - p.desde), desde: null } : p));
  }
  const pendencias = useMemo(
    () => (sessao ? verificarPendencias(sessao.exercicios.map((se, i) => ({ seId: se.id, nome: (exercicios.find((e) => e.id === (se.exercicio_id ?? se.id)) ?? exercicios[i])?.nome ?? "Exercício", status: statusEx[se.id] ?? se.status })), series, limites) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- limites sai de sessao/exercicios
    [sessao, exercicios, series, statusEx]
  );
  const totalPreenchidas = pendencias.reduce((n, p) => n + p.preenchidas.length, 0);
  const totalFaltam = pendencias.reduce((n, p) => n + p.faltam.length, 0);

  function tentarConcluir() {
    if (!pendencias.length) return void finalizar("concluida");
    setConferindo(true);
    if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
    window.setTimeout(() => conferenciaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  function irPara(seId: string) {
    setAberto(seId);
    window.setTimeout(() => document.getElementById(`ex-${seId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function marcarPreenchidasEConcluir() {
    if (!sessao) return;
    for (const p of pendencias) {
      const se = sessao.exercicios.find((x) => x.id === p.seId);
      const ex = se ? exercicios.find((e) => e.id === (se.exercicio_id ?? se.id)) : undefined;
      if (!ex) continue;
      for (const n of p.preenchidas) {
        const idx = (series[p.seId] ?? []).findIndex((x) => x.serie === n);
        if (idx >= 0) concluirSerie(p.seId, idx, ex, true);
      }
    }
    void finalizar("concluida");
  }

  if (concluida) {
    const base: BaseConclusao = {
      sessaoId: concluida.id,
      status: concluida.status === "abandonada" ? "abandonada" : "concluida",
      nomeTreino: concluida.nome_treino ?? treino.nome,
      series: concluida.series_concluidas,
      seriesPlanejadas: concluida.series_planejadas,
      duracaoMin: concluida.duracao_seg ? Math.max(1, Math.round(concluida.duracao_seg / 60)) : null,
      data: dataLocal(concluida.finalizado_em ?? concluida.iniciado_em),
    };
    if (presencial) {
      // Mesma comemoração do app do aluno (medalhas com "toque para abrir"),
      // para o aluno ver na hora, durante a aula.
      return <TelaChalala base={base} nome={presencial.nomeAluno} presencial={{ nomeAluno: presencial.nomeAluno, voltarHref: presencial.voltarHref, cabecalhos: cab }} />;
    }
    // Pedido de avaliação no Google (visitante): só em treino concluído e nunca com dor/desconforto hoje.
    const pedirAvaliacao = !!campanha?.avaliacao && concluida.status === "concluida" && feedback !== "dor" && checkinPre !== "desconforto";
    return (
      <TelaChalala base={base} nome={nomeAluno} confianca={confiancaFim}>
          {concluida.status === "concluida" ? <CardioDoTreino sessionId={concluida.id} /> : null}
          {concluida.status === "concluida" ? <CardioAposTreino sessionId={concluida.id} nome={nomeAluno} dor={feedback === "dor" || checkinPre === "desconforto"} /> : null}
          <Card>
            <CardBody className="space-y-3">
              <p className="font-semibold text-sm">Como foi o treino? (opcional)</p>
              <div className="grid grid-cols-4 gap-2">
                {(["leve", "ok", "pesado", "dor"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={async () => {
                      setFeedback(f);
                      await fetch(`/api/sessoes/${concluida.id}`, { method: "PATCH", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ status: concluida.status === "abandonada" ? "abandonada" : "concluida", feedback_percepcao: f }) }).catch(() => undefined);
                    }}
                    aria-pressed={feedback === f}
                    className={`touch rounded-lg border px-2 py-2 text-sm font-semibold ${feedback === f ? "border-accent bg-accent/15 text-accent" : "border-border text-fg-muted hover:text-fg"}`}
                  >
                    {f === "leve" ? "Leve" : f === "ok" ? "Na medida" : f === "pesado" ? "Pesado" : "Senti dor"}
                  </button>
                ))}
              </div>
              {feedback === "dor" ? <p className="text-xs text-fg-muted">Obrigado por avisar. O {BRAND.name} verá isso antes do próximo treino. Se a dor for forte, procure avaliação.</p> : null}
              <RecadoDoTreino onSalvar={async (texto) => {
                const r = await fetch(`/api/sessoes/${concluida.id}`, { method: "PATCH", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ status: concluida.status === "abandonada" ? "abandonada" : "concluida", feedback_comentario: texto || null }) }).catch(() => null);
                return !!r?.ok;
              }} paraAluno={!presencial} />
            </CardBody>
          </Card>
          {pedirAvaliacao && campanha?.avaliacao ? (
            // Um convite por tela: o pedido de avaliação no Google fica no lugar do convite de amigo e da indicação.
            <PedirAvaliacao link={campanha.avaliacao} treinos={campanha.treinosConcluidos + (sessaoConcluida ? 0 : 1)} whatsapp={BRAND.contact.whatsapp || null} tela="fim_treino" />
          ) : campanha?.oferta && campanha.ofertaHref ? (
            <OfertaVisitante oferta={campanha.oferta} href={campanha.ofertaHref} tela="fim_treino" />
          ) : campanha && conviteLiberado(campanha.treinosConcluidos + (concluida.status === "concluida" && !sessaoConcluida ? 1 : 0), campanha.indicacao) ? (
            <ConviteAmigo amigos={campanha.indicacao.amigos} diasGanhos={campanha.indicacao.diasGanhos} tela="fim_treino" />
          ) : null}
          {concluida.status === "concluida" && feedback !== "dor" && !pedirAvaliacao && indicacao && [...concluida.id].reduce((h, c) => h + c.charCodeAt(0), 0) % 2 === 0 ? (
            // Um convite por tela: em metade dos treinos (pelo id da sessão), a indicação no lugar do desafio.
            <IncentivoIndicacao momento="fim_treino" aluno={indicacao.aluno} fecharam={indicacao.fecharam} />
          ) : concluida.status === "concluida" && feedback !== "dor" ? (
            <Link href="/aluno/desafios/novo" className="alvo flex items-center gap-3 rounded-2xl border border-accent/50 bg-card px-4 py-3">
              <span className="text-2xl" aria-hidden>⚔️</span>
              <span className="flex-1">
                <span className="block font-bold">Treino pago! Bora desafiar alguém?</span>
                <span className="block text-xs text-fg-muted">Quem pega mais peso hoje, quem treina mais na semana… escolha e chame a galera.</span>
              </span>
              <span aria-hidden className="text-fg-subtle">→</span>
            </Link>
          ) : null}
          {/* Oferta dos planos (Consultoria/Pacote Flexível): no pico do treino pago, com o limite e as pausas de src/lib/ofertas/regras.ts. */}
          {concluida.status === "concluida" && feedback !== "dor" && !presencial && !pedirAvaliacao && !campanha?.oferta && BRAND.contact.whatsapp ? <OfertaPlano tela="fim_treino" whatsapp={BRAND.contact.whatsapp} semDor={checkinPre !== "desconforto"} /> : null}
      </TelaChalala>
    );
  }

  const argsPossivel = tempoDisp && !extra ? { exercicios, tempos: treino.tempos, tempoDisponivelMin: tempoDisp, permiteReduzida: versaoReduzida.permitida, prioridadesMusculares: versaoReduzida.prioridades } : null;
  const possivelNormal = argsPossivel ? treinoPossivel(argsPossivel) : null;
  const possivelMenor = argsPossivel ? treinoPossivel({ ...argsPossivel, descansoReduzido: true }) : null;
  const ganhoDescanso = possivelNormal && possivelMenor ? ganhoDescansoReduzido(possivelNormal, possivelMenor) : { ajuda: false, recuperados: [] };
  const possivel = ganhoDescanso.ajuda && descansoMenor ? possivelMenor : possivelNormal;

  async function pedirAjusteTempo() {
    if (!possivel) return;
    const res = await fetch("/api/adaptacoes", { method: "POST", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ motivo: "sem_tempo", exercicio_nome: treino.nome, descricao: `Tenho ${possivel.tempoDisponivelMin} min hoje para o treino ${treino.letra} (estimado em ${Math.round(possivel.originalSeg / 60)} min). Pode sugerir uma versão?` }) }).catch(() => null);
    if (res?.ok) {
      setPedidoTempo(true);
      toast.success(`Pedido enviado. O ${BRAND.name} vai ver e responder.`);
    } else toast.error("Não foi possível enviar agora. Tente de novo.");
  }

  if (!sessao) {
    const completoMin = Math.round(estimarPrescricao(exercicios, treino.tempos).totalSeg / 60);
    const adiadosIds = new Set(possivel?.status === "reduzido" ? possivel.adiados.map((a) => a.id) : []);
    const cortesIds = new Set(possivel?.status === "reduzido" ? possivel.cortes.map((c) => c.id) : []);
    const bloqueado = possivel?.status === "inviavel" || possivel?.status === "nao_autorizado";
    return (
      <div className="space-y-5">
        <Link href={voltarHref} className="text-fg-muted text-sm hover:text-fg inline-flex items-center gap-1">
          ← {presencial ? presencial.nomeAluno : "Treinos"}
        </Link>
        <Card className="border-accent/40 bg-grain-strong">
          <CardBody className="space-y-3">
            {presencial?.previa ? <p className="rounded-md border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent">👁 Prévia: é assim que {presencial.nomeAluno} vê este treino ao abrir. Nada é registrado.</p> : presencial ? <p className="rounded-md border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent">👥 Aula presencial · registrando para {presencial.nomeAluno}</p> : null}
            <p className="text-[11px] uppercase tracking-wider text-accent font-bold">Treino {treino.letra}</p>
            <h1 className="text-2xl font-bold leading-tight">{treino.nome}</h1>
            <p className="text-sm text-fg-muted">{exercicios.length} {exercicios.length === 1 ? "exercício" : "exercícios"} · {exercicios.reduce((n, e) => n + e.series, 0)} {exercicios.reduce((n, e) => n + e.series, 0) === 1 ? "série" : "séries"}</p>
            {treino.observacoes ? <p className="text-sm text-fg-muted border-l-2 border-accent/50 pl-3">{treino.observacoes}</p> : null}
            {outraSessao ? (
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
                {presencial ? `${presencial.nomeAluno} tem` : "Você tem"} um treino em andamento ({outraSessao.nome}).{" "}
                <Link href={presencial ? `${presencial.voltarHref}/aula/${outraSessao.treinoId}?sessao=${outraSessao.id}` : outraSessao.treinoId ? `/aluno/treino/${outraSessao.treinoId}?sessao=${outraSessao.id}` : `/aluno/livre/${outraSessao.id}`} className="text-accent underline">
                  Continuar aquele
                </Link>{" "}
                ou comece este agora.
                {(outraSessao.series ?? 0) === 0 ? (
                  <div className="mt-2">
                    <CancelarTreino sessaoId={outraSessao.id} series={0} cabecalho={cab} rotulo="Cancelar aquele treino (nenhuma série marcada)" />
                  </div>
                ) : null}
              </div>
            ) : null}
            {presencial?.previa ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-fg-muted">Aqui o aluno responde “como está hoje” (Montinho Pulso) e toca em <strong className="text-fg">Começar treino</strong>. Na prévia, nada começa.</p>
            ) : pulso && !presencial ? (
              <PulsoCard
                ctx={pulso}
                momento="pre_treino"
                onCheckin={setCheckinPre}
                jaRespondidas={extra?.recuperacao ? ["recuperacao"] : []}
                aoDesconforto={<input value={checkinNota} onChange={(e) => setCheckinNota(e.target.value.slice(0, 300))} placeholder="Onde e como? (opcional)" className="h-10 w-full rounded-md border border-border bg-bg px-3 text-sm" aria-label="Descreva o desconforto" />}
              />
            ) : (
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">Como você está hoje? <span className="font-normal text-fg-subtle">(opcional)</span></legend>
                <div className="flex flex-wrap gap-1.5">
                  {CHECKIN_OPCOES.map((o) => (
                    <button key={o.v} type="button" aria-pressed={checkinPre === o.v} onClick={() => setCheckinPre(checkinPre === o.v ? null : o.v)} className={`touch rounded-full border px-3 py-1.5 text-xs font-semibold ${checkinPre === o.v ? "border-accent bg-accent/15 text-accent" : "border-border text-fg-muted"}`}>
                      {o.l}
                    </button>
                  ))}
                </div>
                {checkinPre === "desconforto" ? (
                  <div className="space-y-1.5">
                    <input value={checkinNota} onChange={(e) => setCheckinNota(e.target.value.slice(0, 300))} placeholder="Onde e como? (opcional)" className="h-10 w-full rounded-md border border-border bg-bg px-3 text-sm" aria-label="Descreva o desconforto" />
                    <p className="text-xs text-fg-muted">Respeite seus limites hoje. Se for dor forte ou diferente do normal, fale com o {BRAND.name} antes de treinar. Isso não substitui avaliação profissional.</p>
                  </div>
                ) : checkinPre === "cansado" ? (
                  <p className="text-xs text-fg-muted">Tudo bem. Faça o que for possível com boa execução; o {BRAND.name} verá como você chegou hoje.</p>
                ) : null}
              </fieldset>
            )}
            {extra ? (
              <div className="rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
                <p className="font-semibold">Treino extra: {extra.titulo}</p>
                <p className="text-xs text-fg-muted">Liberado pelas regras do {BRAND.name}. Fica registrado separado e não conta na meta semanal.</p>
              </div>
            ) : (
              !ajusteAberto && !tempoDisp && !tempoOutro && !livreHoje ? (
              <button type="button" onClick={() => setAjusteAberto(true)} className="touch flex w-full items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm font-semibold text-fg-muted">
                <span>⏱ Pouco tempo hoje? Ajustar o treino{!presencial ? " · 🎲 Livre" : ""}</span>
                <span aria-hidden>▾</span>
              </button>
              ) : (
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">
                  Quanto tempo você tem hoje? <span className="font-normal text-fg-subtle">(opcional · completo ≈ {completoMin} min)</span>
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {OPCOES_TEMPO_MIN.map((m) => (
                    <button key={m} type="button" aria-pressed={tempoDisp === m && !tempoOutro && !livreHoje} onClick={() => { setLivreHoje(false); setTempoOutro(""); setPedidoTempo(false); setTempoDisp(tempoDisp === m ? null : m); }} className={`touch rounded-full border px-3 py-1.5 text-xs font-semibold ${tempoDisp === m && !tempoOutro ? "border-accent bg-accent/15 text-accent" : "border-border text-fg-muted"}`}>
                      {m} min
                    </button>
                  ))}
                  <label className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-fg-muted">
                    outro
                    <input inputMode="numeric" value={tempoOutro} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 3); setTempoOutro(v); setPedidoTempo(false); setTempoDisp(v && Number(v) >= 10 ? Math.min(240, Number(v)) : null); }} className="w-10 bg-transparent text-center font-mono text-fg outline-none" aria-label="Tempo disponível em minutos" placeholder="—" />
                    min
                  </label>
                  {!presencial ? (
                    <button type="button" aria-pressed={livreHoje} onClick={() => { const v = !livreHoje; setLivreHoje(v); if (v) { setTempoDisp(null); setTempoOutro(""); } }} className={`touch rounded-full border px-3 py-1.5 text-xs font-semibold ${livreHoje ? "border-accent bg-accent/15 text-accent" : "border-border text-fg-muted"}`}>
                      🎲 Livre
                    </button>
                  ) : null}
                </div>
                {livreHoje ? (
                  <div className="space-y-2 rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
                    <p className="font-semibold">Treino livre hoje</p>
                    <p className="text-xs text-fg-muted">Sem tempo fixo: do mínimo até quando você precisar. Em vez desta ficha, você escolhe cada exercício na hora e anota as séries, cargas e técnicas. Conta como treino da semana.</p>
                    <Button variant="gold" className="w-full touch" loading={abrindoLivre} onClick={() => void comecarLivre()}>🎲 Começar treino livre</Button>
                  </div>
                ) : null}
                {possivel ? (
                  <div role="status" className={`rounded-lg border p-3 text-sm space-y-1 ${bloqueado || possivel.apertado ? "border-warning/40 bg-warning/10" : possivel.status === "reduzido" ? "border-accent/40 bg-accent/10" : "border-success/30 bg-success/10"}`}>
                    <p className="font-semibold">{possivel.status === "completo" ? (possivel.apertado ? "Dá para fazer completo, com tempo apertado" : "Cabe no seu tempo") : possivel.status === "reduzido" ? `Versão de hoje: cerca de ${Math.round(possivel.estimadoSeg / 60)} min` : "Sem versão segura para esse tempo"}</p>
                    {possivel.explicacao.slice(possivel.status === "reduzido" ? 1 : 0).map((t) => (
                      <p key={t} className="text-xs text-fg-muted">{t}</p>
                    ))}
                    {possivel.status === "reduzido" || possivel.apertado ? (() => {
                      const lentos = exercicios.filter((e) => !adiadosIds.has(e.id) && trocas[e.id]?.lento && trocas[e.id].opcoes.some((o) => o.rapido)).map((e) => e.nome);
                      return lentos.length ? <p className="text-xs text-fg-muted">⚡ Para ganhar tempo: {lentos.join(", ")} {lentos.length > 1 ? "levam" : "leva"} tempo para montar as anilhas. No treino, toque em “⇄ Trocar exercício” para usar halteres ou máquina.</p> : null;
                    })() : null}
                    {ganhoDescanso.ajuda && possivelMenor ? (
                      <div className="mt-2 space-y-2 rounded-md border border-border bg-bg/40 p-2.5">
                        <p className="text-xs font-semibold">{descansoMenor ? "⏱ Descanso 20% menor escolhido" : "⏱ Quer encaixar mais? Descanso 20% menor"}</p>
                        <p className="text-xs text-fg-muted">
                          Ex.: 1:30 vira 1:10 (nunca abaixo de 45 s).{" "}
                          {possivelMenor.status === "completo"
                            ? `Assim dá para fazer o treino completo em cerca de ${Math.round(possivelMenor.estimadoSeg / 60)} min.`
                            : `Assim cabe${ganhoDescanso.recuperados.length > 1 ? "m" : ""} também: ${ganhoDescanso.recuperados.join(", ")} (cerca de ${Math.round(possivelMenor.estimadoSeg / 60)} min).`}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Descanso de hoje">
                          {[false, true].map((v) => (
                            <button key={String(v)} type="button" aria-pressed={descansoMenor === v} onClick={() => setDescansoMenor(v)} className={`touch rounded-lg border px-2 py-1.5 text-xs font-semibold ${descansoMenor === v ? "border-accent bg-accent/15 text-accent" : "border-border text-fg-muted"}`}>
                              {v ? "Descanso 20% menor" : "Descanso normal"}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {bloqueado && !presencial ? (
                      pedidoTempo ? <p className="text-xs font-semibold text-success">Pedido de ajuste enviado.</p> : (
                        <button type="button" onClick={() => void pedirAjusteTempo()} className="alvo text-xs font-semibold text-accent underline-offset-2 hover:underline">
                          Pedir ajuste ao {BRAND.name}
                        </button>
                      )
                    ) : null}
                  </div>
                ) : null}
              </fieldset>
              )
            )}
            {!presencial ? (
              <p className="text-xs text-fg-muted">
                📶 <span className="font-semibold text-fg">Academia sem sinal?</span> Comece com internet (é só um instante). Depois pode marcar tudo sem conexão: fica guardado no celular e vai sozinho quando a internet voltar.
              </p>
            ) : null}
          </CardBody>
        </Card>
        {/* “Começar” sempre à vista, preso embaixo da tela (26/12/2026: ficava 2 telas abaixo no celular pequeno). */}
        {presencial?.previa ? null : (
          <div className={`flutua-treino fixed inset-x-3 z-[45] mx-auto max-w-xl drop-shadow-2xl ${presencial ? "bottom-[calc(0.75rem+var(--vv-fundo,0px))]" : "bottom-[calc(4.75rem+env(safe-area-inset-bottom)+var(--vv-fundo,0px))] md:bottom-4"}`}>
            {bloqueado ? (
              <Button variant="secondary" size="lg" className="w-full touch" loading={iniciando} onClick={() => { setTempoDisp(null); setTempoOutro(""); void iniciar(); }}>
                <Icon name="play" /> Fazer o treino completo mesmo assim
              </Button>
            ) : (
              <Button variant="primary" size="lg" className="w-full touch" loading={iniciando} onClick={iniciar}>
                <Icon name="play" /> {extra ? "Começar treino extra" : possivel?.status === "reduzido" ? `Começar versão de ${Math.round(possivel.estimadoSeg / 60)} min` : "Começar treino"}
              </Button>
            )}
          </div>
        )}
        {treino.blocos?.length ? <BlocosWod sessaoId="" blocos={treino.blocos} ativo={false} /> : null}
        <ol className="space-y-2" aria-label="Exercícios deste treino">
          {exercicios.map((e, i) => {
            const temVer = !!e.video || e.instrucoes.length > 0;
            const abrir = () => (e.video ? setVendoVideo(e) : setVendoPassos(vendoPassos === e.id ? null : e.id));
            return (
            <li key={e.id} className={`rounded-lg border border-border bg-card ${adiadosIds.has(e.id) ? "border-dashed bg-transparent" : ""}`}>
              <button type="button" disabled={!temVer} onClick={abrir} aria-label={e.video ? `Ver o vídeo de ${e.nome}` : temVer ? `Ver como é ${e.nome}` : undefined} className="flex w-full items-center gap-3 px-3 py-2.5 text-left enabled:active:scale-[0.99]">
                <span className="w-7 h-7 rounded-full bg-bg border border-border text-xs font-bold flex items-center justify-center text-fg-muted" aria-hidden>
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{e.nome}</p>
                  <p className="text-xs text-fg-subtle">
                    {cortesIds.has(e.id) ? e.series - 1 : e.series} × {e.reps}
                    {e.descanso_seg ? (possivel?.descansoReduzido && encurtarDescanso(e.descanso_seg) !== e.descanso_seg ? ` · descanso ${encurtarDescanso(e.descanso_seg)}s (era ${e.descanso_seg}s)` : ` · descanso ${e.descanso_seg}s`) : ""}
                    {adiadosIds.has(e.id) ? " · fica para outro dia" : cortesIds.has(e.id) ? " · 1 série a menos hoje" : e.prioridade === "essencial" && possivel?.status === "reduzido" ? " · essencial" : ""}
                  </p>
                </div>
                {e.video ? (
                  <span className="shrink-0 rounded-full border border-accent/50 bg-accent-soft/40 px-2.5 py-1 text-xs font-bold text-accent">▶ Ver</span>
                ) : temVer ? (
                  <span className="shrink-0 rounded-full border border-border px-2.5 py-1 text-xs font-bold text-fg-muted">{vendoPassos === e.id ? "Fechar" : "? Como é"}</span>
                ) : null}
              </button>
              {vendoPassos === e.id && !e.video ? (
                <ol className="mx-3 mb-3 list-decimal space-y-0.5 rounded-md bg-bg/60 py-2 pl-7 pr-3 text-xs text-fg-muted">
                  {e.instrucoes.map((t, k) => (
                    <li key={k}>{t}</li>
                  ))}
                </ol>
              ) : null}
            </li>
            );
          })}
        </ol>
        {vendoVideo?.video ? <VideoTelaCheia source={vendoVideo.video} titulo={vendoVideo.nome} onFechar={() => setVendoVideo(null)} /> : null}
        {presencial?.previa ? null : <div className="h-16" aria-hidden />}
      </div>
    );
  }

  const syncLabel: Record<EstadoSync, { texto: string; cor: string }> = {
    sincronizado: { texto: "Tudo salvo", cor: "text-success" },
    pendente: { texto: `${pendentes} pendente(s) de sincronização`, cor: "text-warning" },
    enviando: { texto: "Salvando…", cor: "text-fg-muted" },
    offline: { texto: `Sem conexão · ${pendentes} guardada(s) no aparelho`, cor: "text-warning" },
    erro: { texto: `Falha ao salvar · ${pendentes} pendente(s)`, cor: "text-danger" },
  };

  return (
    <div className={`space-y-4 ${timer ? "pb-24" : ""}`}>
      {sessao && sessao.status === "em_andamento" && !presencial ? <RecadosAoVivo sessaoId={sessao.id} /> : null}
      {micro ? <MicroVitoriaFaixa texto={micro} onSumir={limparMicro} /> : null}
      <div className="flex items-center justify-between gap-3">
        <Link href={voltarHref} className="text-fg-muted text-sm hover:text-fg inline-flex items-center gap-1">
          ← {presencial ? presencial.nomeAluno : "Treinos"}
        </Link>
        <p className={`text-xs font-semibold ${syncLabel[sync].cor}`} role="status" aria-live="polite">
          {syncLabel[sync].texto}
          {sync === "erro" ? (
            <button type="button" onClick={() => void sincronizar()} className="alvo ml-2 underline">
              tentar agora
            </button>
          ) : null}
        </p>
      </div>
      {sessao && sessao.status === "em_andamento" ? <div className="-mt-2 flex justify-end"><TelaAcesaTreino /></div> : null}
      {!online ? (
        <div role="note" className="rounded-xl border border-warning/60 bg-warning/10 px-4 py-3">
          <p className="text-sm font-bold">📶 Sem internet? Pode continuar marcando.</p>
          <p className="mt-1 text-xs text-fg-muted">
            Cada série fica guardada no seu celular e é enviada sozinha quando a internet voltar. Se puder, não feche o app até lá.
          </p>
        </div>
      ) : null}

      <header className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-xl bg-accent flex items-center justify-center shrink-0" aria-hidden>
          <span className="text-xl font-black text-bg">{treino.letra}</span>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="font-bold leading-tight truncate">{treino.nome}</h1>
          <p className="text-xs text-fg-subtle">
            {totalFeito} de {totalPlanejado} {totalPlanejado === 1 ? "série" : "séries"} · {sessao.exercicios.length} {sessao.exercicios.length === 1 ? "exercício" : "exercícios"}
          </p>
        </div>
      </header>

      <RitmoTreino
        plano={plano}
        inicioIso={sessao.iniciado_em}
        offsetMs={offsetMs}
        pausas={pausas}
        seriesFeitas={totalFeito}
        exerciciosFeitos={exerciciosFeitos}
        exerciciosTotal={sessao.exercicios.length}
        onPausar={pausar}
        onRetomar={retomar}
        onEstado={setRitmoEstado}
      />

      {presencial ? <p className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs font-semibold text-accent">👥 Aula presencial · {presencial.nomeAluno}. Tudo o que você marcar entra no histórico dela(e).</p> : <LembretePush compacto />}

      {blocosSessao.length ? <BlocosWod sessaoId={sessao.id} blocos={blocosSessao} ativo={sessao.status === "em_andamento"} onSalvo={(feitas) => setSessao((cur) => (cur ? { ...cur, series_concluidas: feitas } : cur))} /> : null}

      {/* Primeiro treino no app (Fase 1): uma dica curta, só até a 1ª série marcada. */}
      {confianca?.concluidas === 0 && !presencial && totalFeito === 0 ? (
        <p className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2.5 text-sm">
          🌱 <strong>Seu primeiro treino!</strong> Em cada série, anote o peso e as repetições e toque no ✓. Errou? Dá para corrigir depois.
        </p>
      ) : null}
      {inicioChalala && !presencial && totalFeito === 0 ? (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-accent/50 bg-accent/10 px-3 py-2.5">
          <p className="flex-1 text-sm font-bold text-accent">{inicioChalala}</p>
          <button type="button" onClick={() => setInicioChalala(null)} aria-label="Dispensar recado" className="alvo -mr-1 text-fg-muted hover:text-fg">✕</button>
        </div>
      ) : null}

      {aviso ? <AvisoEvolucao d={aviso} chalala={chalalaAviso} animar={prefsEvo.animacoes} onFechar={() => { setAviso(null); setChalalaAviso(null); }} sugestao={sugestaoAviso ? { chamada: sugestaoAviso.chamada, onAbrir: () => abrirLeitura(sugestaoAviso.id) } : null} /> : null}
      {trofeusAgora ? <TrofeusDoTreino itens={trofeusAgora} onFechar={() => setTrofeusAgora(null)} /> : null}
      {leitura ? <LeituraRapida item={leitura} onFechar={() => setLeitura(null)} /> : null}
      {perguntandoEsforco ? <PerguntaEsforco nome={(() => { const i = sessao.exercicios.findIndex((x) => x.id === perguntandoEsforco); const se = sessao.exercicios[i]; return (exercicios.find((e) => e.id === (se?.exercicio_id ?? se?.id)) ?? exercicios[i])?.nome ?? "Exercício"; })()} onEscolher={(p) => finalizarExercicio(perguntandoEsforco, p)} onFechar={() => setPerguntandoEsforco(null)} /> : null}

      {timer ? (
        // Flutua na parte de baixo da tela (perto do polegar), acima do menu do
        // aluno: dá para ver e ajustar o descanso sem rolar a página para cima.
        <div className={`flutua-treino fixed inset-x-3 z-[45] mx-auto max-w-xl drop-shadow-2xl ${presencial ? "bottom-[calc(0.75rem+var(--vv-fundo,0px))]" : "bottom-[calc(4.75rem+env(safe-area-inset-bottom)+var(--vv-fundo,0px))] md:bottom-4"}`}>
          <RestTimer key={timer.key} duracaoSeg={timer.seg} autoStart onComplete={() => { setTimer(null); setSugestaoDescanso(null); }} onDismiss={() => { setTimer(null); setSugestaoDescanso(null); }}
            // −15/+15 e pausa também no descanso de dentro do cartão (pedido do Montinho, 04/11/2026).
            onMudar={({ fim, restantes }) => setTimer((t) => (t ? { ...t, fim: fim ?? new Date().getTime() + restantes * 1000, pausadoSeg: fim ? undefined : restantes } : t))}
          />
          {sugestaoDescanso ? (
            <button type="button" onClick={() => { abrirLeitura(sugestaoDescanso.id); setSugestaoDescanso(null); }} className="alvo mt-1 block w-full rounded-lg bg-card/95 px-3 py-1.5 text-left text-xs font-semibold text-accent">
              {sugestaoDescanso.chamada} →
            </button>
          ) : null}
        </div>
      ) : null}

      {!presencial && ritmoEstado === "atrasado" ? (() => {
        const par = sugestaoDeBiset(itensParaJuntar());
        if (!par) return null;
        const nome = (id: string) => {
          const i = sessao.exercicios.findIndex((x) => x.id === id);
          const se = sessao.exercicios[i];
          return (trocaAtiva(se)?.nome ?? (exercicios.find((e) => e.id === (se?.exercicio_id ?? se?.id)) ?? exercicios[i])?.nome) || "Exercício";
        };
        return (
          <div role="status" className="space-y-2 rounded-2xl border-2 border-[#a78bfa]/70 bg-[#a78bfa]/10 p-3">
            <p className="text-sm font-black text-[#a78bfa]">⏱ Treino atrasado? Ganhe tempo com um bi-set</p>
            <p className="text-xs text-fg-muted">Faça <strong className="text-fg">{nome(par[0])}</strong> e logo em seguida <strong className="text-fg">{nome(par[1])}</strong>, sem descanso no meio. Descanse só depois dos dois. As séries e as cargas continuam as mesmas.</p>
            <button type="button" onClick={() => void juntarEmBiset(par[0], par[1])} className="touch w-full rounded-xl bg-[#a78bfa] px-4 py-2.5 text-sm font-bold text-bg">⚡ Juntar os dois em bi-set</button>
          </div>
        );
      })() : null}

      {escolhendoBiset ? (() => {
        const nomeSe = (id: string) => {
          const i = sessao.exercicios.findIndex((x) => x.id === id);
          const se = sessao.exercicios[i];
          return (trocaAtiva(se)?.nome ?? (exercicios.find((e) => e.id === (se?.exercicio_id ?? se?.id)) ?? exercicios[i])?.nome) || "Exercício";
        };
        const itens = itensParaJuntar();
        const numero = (id: string) => itens.findIndex((x) => x.id === id) + 1;
        const opcoes = itens.filter((x) => x.livre && x.id !== escolhendoBiset).map((x) => ({ key: x.id, numero: numero(x.id), nome: nomeSe(x.id) }));
        const sugestao = parceiroParaBiset(itens, escolhendoBiset);
        return (
          <EscolherParceirosBloco
            metodo="Bi-set"
            precisa={1}
            ancora={{ numero: numero(escolhendoBiset), nome: nomeSe(escolhendoBiset) }}
            opcoes={opcoes}
            inicial={sugestao ? [sugestao] : []}
            cor="#a78bfa"
            onConfirmar={(keys) => {
              const a = escolhendoBiset;
              setEscolhendoBiset(null);
              if (keys[0]) void juntarEmBiset(a, keys[0]);
            }}
            onCancelar={() => setEscolhendoBiset(null)}
          />
        );
      })() : null}

      <div className="space-y-3">
        {(() => {
        const grupos = gruposDoTreino(itensDoTreino());
        const rotulos = rotulosDosExercicios(grupos);
        const cartao = (se: (typeof sessao.exercicios)[number], idx: number) => {
          const exPlano = exercicios.find((e) => e.id === (se.exercicio_id ?? se.id)) ?? (exercicios[idx] as ExercicioView | undefined);
          if (!exPlano) return null;
          const troca = trocaAtiva(se);
          const ex: ExercicioView = troca ? { ...exPlano, nome: troca.nome, biblioteca_id: troca.id, grupo_muscular: troca.grupo, video: troca.video ? { provider: troca.video.provider as VideoSource["provider"], id: troca.video.id } : null, instrucoes: [], trocado: true } : exPlano;
          const opcoesTroca = trocas[exPlano.id]?.opcoes ?? [];
          const montagemLenta = !troca && !!trocas[exPlano.id]?.lento && opcoesTroca.some((o) => o.rapido);
          const tempoCurto = !!sessao.tempo_disponivel_min;
          const lista = series[se.id] ?? [];
          const feitas = lista.filter((s) => s.tipo === "valida" && s.concluida).length;
          const planejadas = lista.filter((s) => s.tipo === "valida" && !ehExtraAberta(se.id, s)).length;
          // Séries de finalização também precisam ser feitas para o exercício ficar completo.
          const finPendentes = lista.some((s) => s.tipo !== "valida" && s.tipo !== "aquecimento" && !s.concluida);
          const completo = planejadas > 0 && feitas >= planejadas && !finPendentes;
          // Séries além do prescrito hoje (feitas com “+ Série extra”).
          const extrasFeitas = Math.max(0, feitas - (se.series_planejadas ?? planejadas));
          const ultima = troca ? (ultimasTroca[troca.id] ?? null) : ultimas[ex.id];
          const expandido = aberto === se.id;
          // Meta de reps do personal em cada série válida (pirâmide 20/15/12/10 ou série a série).
          const metas = lista.map((s, i) => (s.tipo === "valida" && !ehPorTempo(ex) ? lerMeta(prescritoDaSerie(ex, lista.slice(0, i + 1).filter((x) => x.tipo === "valida").length)) : null));
          const temMeta = metas.some((m) => m !== null);
          // Passou da meta na última vez (ex.: meta 15, fez 20) → convite para subir o peso hoje.
          // Com dor no check-in ou “outro aparelho hoje”, não aparece.
          const passou = !sessao || sessao.checkin_pre === "desconforto" || outroAparelho[se.id] ? [] : seriesQuePassaram(lista, metas, ultima?.series ?? []);
          const subirPeso = textoSubirPeso(passou);
          // Com meta, a meta de cada série fica numa coluna discreta ao lado do número da série.
          const colunas = temMeta ? "grid-cols-[22px_44px_1fr_1fr_44px]" : "grid-cols-[28px_1fr_1fr_44px]";
          // Como anotar o peso (anilhas/halteres) e o lembrete do aparelho.
          const equipamento = troca ? [] : (ex.equipamento ?? []);
          const tipoPeso = ehPorTempo(ex) ? null : tipoDePeso({ nome: ex.nome, equipamento, unilateral: ex.unilateral });
          const modoPeso = tipoPeso ? padrao[tipoPeso] : null;
          const outro = !!outroAparelho[se.id];
          const detalheTecnica = descreverTecnica({ tecnica: ex.tecnica, tecnicaExtras: ex.tecnica_extras, tecnicaSeries: ex.tecnica_series }, Math.max(0, ex.series - (ex.series_aquecimento ?? 0)));
          const tecnicaTxt = ex.tecnica_config ? (instrucaoTecnica(ex.tecnica, ex.tecnica_config) ?? "") : [TECNICA_LABEL[ex.tecnica] ?? "", detalheTecnica ? `Hoje: ${detalheTecnica}.` : ""].filter(Boolean).join(" ");
          const corTecnica = COR_TECNICA[ex.tecnica] ?? "#d4a84b";
          const nomeTecnica = METODOS.find((m) => m.v === ex.tecnica)?.l ?? "";
          const pend = pendencias.find((p) => p.seId === se.id);
          const statusAtual = statusEx[se.id] ?? se.status;
          // O servidor marca o exercício como “concluído” já na 1ª série gravada (para guardar o
          // histórico). Para o aluno, finalizado = tocou em “Concluir exercício” (ou escolheu o esforço).
          const finalizado = statusEx[se.id] === "concluido" || !!(percepcaoEx[se.id] ?? se.percepcao);
          // Trocar sempre disponível enquanto faltar série (pedido do Montinho, 27/10/2026);
          // com séries feitas, o servidor divide: as feitas ficam aqui e o resto vai para o novo.
          const podeTrocar = opcoesTroca.length > 0 && !finalizado && lista.some((x) => x.tipo !== "aquecimento" && !x.concluida);
          const convite = completo && !finalizado ? conviteSerieExtra(perdidas[ex.id] ?? { exercicio: 0, grupo: 0 }, { rotuloGrupo: ex.grupo_muscular ? GRUPO_LABEL[ex.grupo_muscular] : null, cuidado: sessao.checkin_pre === "desconforto" || sessao.checkin_pre === "cansado" }) : null;
          return (
            <Card key={se.id} id={`ex-${se.id}`} className={`scroll-mt-20 ${conferindo && pend ? "border-warning ring-1 ring-warning/50" : completo ? "border-success/40" : expandido ? "border-accent/40" : ""}`}>
              <CardBody className="p-0">
                <button type="button" onClick={() => setAberto(expandido ? null : se.id)} aria-expanded={expandido} className="w-full flex items-center gap-3 text-left px-4 py-3 touch">
                  <span className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${completo ? "bg-success border-success text-bg" : "bg-bg border-border text-fg-muted"}`} aria-hidden>
                    {completo ? <Icon name="check" size={16} /> : (rotulos[se.id] ?? idx + 1)}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-sm leading-tight">
                      {ex.nome}
                      {ex.video && !expandido ? <span className="ml-1.5 inline-flex items-center rounded-full border border-accent/40 px-1.5 py-px align-middle text-[10px] font-bold text-accent">▶ vídeo</span> : null}
                    </span>
                    <span className="block text-xs text-fg-subtle mt-0.5">
                      {(se.prescricao as { series?: number } | null)?.series ?? ex.series} × {ex.reps}
                      {ex.series_aquecimento ? ` (${ex.series_aquecimento} aquec.)` : ""}
                      {descansoDoDia(ex) ? ` · ${descansoDoDia(ex)}s` : ""}
                      {ex.rir != null ? ` · RIR ${ex.rir}` : ex.ie != null ? ` · esforço ${ex.ie}/10` : ""}
                    </span>
                    {ex.tecnica && ex.tecnica !== "normal" && COR_TECNICA[ex.tecnica] ? (
                      <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `${corTecnica}26`, color: corTecnica }}>
                        {nomeTecnica}
                        {ex.tecnica_config ? ` · ${resumoTecnica(ex.tecnica, ex.tecnica_config)}` : ""}
                      </span>
                    ) : null}
                    {finalizado || (statusAtual === "concluido" && completo && !expandido) ? (
                      <span className="block text-[11px] font-semibold text-success mt-0.5">✓ Finalizado{(percepcaoEx[se.id] ?? se.percepcao) ? ` · ${ROTULO_ESFORCO[(percepcaoEx[se.id] ?? se.percepcao)!]}` : ""}</span>
                    ) : statusAtual === "pulado" || statusAtual === "nao_consegui" ? (
                      <span className="block text-[11px] text-fg-subtle mt-0.5">{statusAtual === "pulado" ? "Pulado hoje" : "Não consegui (pedido enviado)"}</span>
                    ) : conferindo && pend ? (
                      <span className="block text-[11px] font-semibold text-warning mt-0.5">Falta marcar: {listarSeries(pend.faltam)}</span>
                    ) : null}
                  </span>
                  <span className="text-xs font-mono text-fg-subtle shrink-0">
                    {feitas}/{planejadas}
                  </span>
                  <Icon name={expandido ? "up" : "down"} className="text-fg-subtle shrink-0" />
                </button>
                {/* Fechado e já finalizado (inclusive o último exercício): “+ Fazer mais uma série” sem precisar abrir (pedido do Montinho, 03/11/2026). */}
                {!expandido && finalizado && statusAtual !== "pulado" ? (
                  <div className="px-4 pb-3">
                    <button type="button" onClick={() => { setAberto(se.id); adicionarSerieExtra(se.id); }} className="touch w-full rounded-lg border border-dashed border-border px-3 py-2 text-sm font-semibold text-fg-muted hover:text-fg">
                      + Fazer mais uma série
                    </button>
                  </div>
                ) : null}
                {completo && prefsEvo.aoConcluir ? <ResumoDoExercicio ex={ex} series={lista} historico={troca ? [] : (historico[ex.id] ?? [])} dor={sessao.checkin_pre === "desconforto"} /> : null}

                {expandido ? (
                  <div className="px-4 pb-4 space-y-3 border-t border-border pt-3">
                    {statusAtual === "pulado" ? (
                      <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-bg/60 px-3 py-2 text-xs">
                        <span>Você pulou este exercício hoje. Ele não conta como pendente.</span>
                        <button type="button" onClick={() => desfazerPulo(se.id)} className="alvo font-semibold text-accent underline-offset-2 hover:underline">
                          Desfazer
                        </button>
                      </div>
                    ) : null}
                    {troca ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-accent/30 bg-accent/10 px-3 py-2 text-xs">
                        <span>⇄ Trocado hoje · no plano: <strong>{exPlano.nome}</strong></span>
                        {podeTrocar ? (
                          <button type="button" disabled={trocando} onClick={() => void trocarExercicio(se, null)} className="alvo font-semibold text-accent underline-offset-2 hover:underline">
                            Voltar ao original
                          </button>
                        ) : null}
                      </div>
                    ) : montagemLenta && tempoCurto && podeTrocar ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                        <span>⏱ Tempo curto? Montar as anilhas deste exercício leva tempo. Com halteres ou na máquina é mais rápido.</span>
                        <button type="button" onClick={() => { setTrocaAberta(se.id); requestAnimationFrame(() => document.getElementById(`troca-${se.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })); }} className="alvo font-semibold text-accent underline-offset-2 hover:underline">
                          Ver opções
                        </button>
                      </div>
                    ) : null}
                    {(() => {
                      const txtTecnica = [tecnicaTxt, ex.unilateral && ex.tecnica !== "unilateral" ? TECNICA_LABEL.unilateral : ""].filter(Boolean).join(" ");
                      return (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            {ex.video ? <BotaoVideoTelaCheia source={ex.video} titulo={ex.nome} compacto /> : null}
                            {txtTecnica ? (
                              <button type="button" onClick={() => setTecnicaAberta((t) => ({ ...t, [se.id]: !t[se.id] }))} aria-expanded={!!tecnicaAberta[se.id]} className="touch rounded-full border px-3 py-1.5 text-xs font-bold" style={{ borderColor: `${corTecnica}66`, color: corTecnica }}>
                                ⓘ {nomeTecnica && ex.tecnica !== "normal" ? nomeTecnica : "Como fazer"}
                              </button>
                            ) : null}
                            <button type="button" onClick={() => { const abrir = maisAberto !== se.id; setMaisAberto(abrir ? se.id : null); if (abrir) requestAnimationFrame(() => document.getElementById(`mais-${se.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" })); }} aria-expanded={maisAberto === se.id} aria-controls={`mais-${se.id}`} className="touch ml-auto rounded-full border border-border px-3 py-1.5 text-xs font-bold text-fg-muted hover:text-fg">
                              ⋯ Mais{se.observacao_aluno ? " · 📝" : ""}
                            </button>
                          </div>
                          {txtTecnica && tecnicaAberta[se.id] ? <p className="rounded-md bg-bg/60 px-3 py-2 text-xs text-fg-muted">{txtTecnica}</p> : null}
                        </>
                      );
                    })()}
                    <NotaDoPersonal nota={ex.observacoes} />
                    {progressaoChalala[se.id] && feitas === 0 ? (
                      <div className="rounded-md border border-accent/50 bg-accent/10 px-3 py-2">
                        <p className="text-sm font-bold text-accent">{FRASES.progressao}</p>
                        <p className="text-xs text-fg-muted">{progressaoChalala[se.id]}</p>
                      </div>
                    ) : null}
                    {subirPeso && !completo ? (
                      <div role="note" className="rounded-md border border-success/50 bg-success/10">
                        <button type="button" onClick={() => setSubirAberto((x) => ({ ...x, [se.id]: !x[se.id] }))} aria-expanded={!!subirAberto[se.id]} className="touch flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
                          <span className="text-sm font-bold text-success">⬆️ Hora de subir o peso!</span>
                          <span className="shrink-0 text-xs font-semibold text-success/80">{subirAberto[se.id] ? "fechar ▴" : "ver por quê ›"}</span>
                        </button>
                        {subirAberto[se.id] ? (
                          <div className="space-y-1.5 border-t border-success/30 px-3 pb-2.5 pt-2">
                            <p className="text-sm">{subirPeso}</p>
                            <ul className="space-y-0.5 text-sm">
                              {linhasSubirPeso(passou).map((l) => (
                                <li key={l} className="flex gap-1.5"><span className="font-bold text-success" aria-hidden>↑</span><span>{l}</span></li>
                              ))}
                            </ul>
                            <p className="text-xs text-fg-muted">{DICA_SUBIR_PESO}</p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {tipoPeso && (!modoPeso || trocandoPadrao === tipoPeso) ? (
                      <EscolherPadraoCarga tipo={tipoPeso} atual={modoPeso} onEscolher={(m) => escolherPadrao(tipoPeso, m)} onCancelar={modoPeso ? () => setTrocandoPadrao(null) : undefined} />
                    ) : null}
                    {/* “Anote sempre no mesmo aparelho”: à vista no 1º exercício (e quando marcado); nos outros, no ⋯ Mais. */}
                    {!ehPorTempo(ex) && anotaCarga(equipamento) && (outro || idx === 0) ? <LembreteAparelho outro={outro} onOutro={(v) => marcarOutroAparelho(se.id, v)} /> : null}
                    {/* Como anotar o peso, à vista em todo exercício de anilhas/halteres (pedido do Montinho, 04/11/2026). */}
                    {tipoPeso && modoPeso && trocandoPadrao !== tipoPeso && !outro ? (
                      <p className="rounded-lg border border-border bg-bg/60 px-3 py-2 text-xs text-fg-muted">
                        ⚖️ <span className="font-semibold text-fg">{instrucaoPadrao(tipoPeso, modoPeso)}</span> ({resumoPadrao(tipoPeso, modoPeso)}) ·{" "}
                        <button type="button" onClick={() => setTrocandoPadrao(tipoPeso)} className="alvo font-semibold text-accent underline-offset-2 hover:underline">
                          mudar
                        </button>
                      </p>
                    ) : null}
                    {/* Máquina (19/11/2026, caso do Montinho): pilha = o número da placa; de anilhas = o jeito das anilhas. */}
                    {!tipoPeso && !ehPorTempo(ex) && ehMaquina(equipamento) && !outro ? (
                      <p className="rounded-lg border border-border bg-bg/60 px-3 py-2 text-xs text-fg-muted">
                        ⚖️ <span className="font-semibold text-fg">{instrucaoMaquina(padrao.anilhas).titulo}</span>. {instrucaoMaquina(padrao.anilhas).detalhe}
                      </p>
                    ) : null}
                    <div className="space-y-2">
                      <div className={`grid ${colunas} gap-2 text-[10px] uppercase tracking-wider text-fg-subtle font-semibold px-1`}>
                        <span>#</span>
                        {temMeta ? <span className="text-center" title="Repetições que o Montinho quer em cada série">Meta</span> : null}
                        <span>{outro ? "Carga (outro aparelho)" : rotuloColunaCarga(tipoPeso, modoPeso)}</span>
                        <span>{ehPorTempo(ex) ? "Tempo (s)" : "Reps"}</span>
                        <span className="sr-only">Concluir</span>
                      </div>
                      {lista.map((s, i) => {
                        const ref = ultima?.series.find((u) => u.serie === s.serie) ?? ultima?.series.at(-1);
                        const planos = blocosDaSerie(ex, s, lista);
                        if (planos) {
                          const ehFin = s.tipo !== "valida";
                          const nFin = lista.slice(0, i + 1).filter((x) => x.tipo !== "valida" && x.tipo !== "aquecimento").length;
                          const nVal = lista.slice(0, i + 1).filter((x) => x.tipo === "valida").length;
                          const cfgT = configEfetiva(ex.tecnica, ex.tecnica_config);
                          return (
                            <div key={s.clientKey} className="space-y-2">
                              {tecnicaChalala[se.id] === i && !s.concluida && fraseDaTecnica(ex.tecnica) ? <p className="rounded-md border border-accent/50 bg-accent/10 px-3 py-1.5 text-xs font-bold text-accent">⚡ {fraseDaTecnica(ex.tecnica)}</p> : null}
                              <SerieEmBlocos
                                rotulo={ehFin ? `F${nFin}` : String(nVal)}
                                titulo={`${nomeTecnica}${ehFin ? " · finalização" : ""}`}
                                cor={corTecnica}
                                planejados={planos}
                                valores={s.blocos ?? [{ carga: s.carga, reps: "" }]}
                                cargaRef={ref?.carga_kg != null ? String(ref.carga_kg).replace(".", ",") : null}
                                cargaPorBloco={ex.tecnica === "dropset"}
                                ajuste={ajusteDeBlocos(ex.tecnica)}
                                planejar={(q) => blocosComQuantidade(ex.tecnica, ex.tecnica_config, prescritoDaSerie(ex, s.serie), q)}
                                alvoTotal={ex.tecnica === "rest_pause" ? (cfgT?.repsAlvo ?? null) : null}
                                concluida={s.concluida}
                                sincronizada={s.sincronizada}
                                onChange={(v) => atualizar(se.id, i, { blocos: v, carga: v[0]?.carga ?? "", concluida: false, sincronizada: false })}
                                onConcluir={() => concluirSerie(se.id, i, ex)}
                                onPausa={(seg) => setTimer((t) => ({ seg, key: (t?.key ?? 0) + 1, fim: new Date().getTime() + seg * 1000 }))}
                                chavePausa={ex.tecnica ?? undefined}
                                ultimaVez={blocosDaUltimaVez(ultima?.series, s.tipo, (ehFin ? nFin : nVal) - 1)}
                              />
                            </div>
                          );
                        }
                        return (
                          <div key={s.clientKey} className={`grid ${colunas} gap-2 items-center ${s.tipo === "aquecimento" ? "opacity-80" : ""}`}>
                            {tecnicaChalala[se.id] === i && !s.concluida && fraseDaTecnica(ex.tecnica) ? <p className="col-span-full rounded-md border border-accent/50 bg-accent/10 px-3 py-1.5 text-xs font-bold text-accent">⚡ {fraseDaTecnica(ex.tecnica)}</p> : null}
                            {facilChalala[se.id]?.idx === i && !s.concluida ? (
                              <div role="note" className="col-span-full rounded-md border border-accent/60 bg-accent/10 px-3 py-2">
                                <p className="text-sm font-black text-accent">💪 {FRASE_FACIL}</p>
                                <p className="text-xs text-fg-muted">{facilChalala[se.id].texto} Se não estiver bom, faça o planejado.</p>
                              </div>
                            ) : null}
                            <span className="text-xs font-mono text-fg-muted" title={s.tipo === "aquecimento" ? "Aquecimento (não conta como série válida)" : undefined}>
                              {s.tipo === "aquecimento" ? "A" : s.serie}
                            </span>
                            {temMeta ? (
                              <span className="text-center font-mono text-xs text-fg-muted" aria-label={metas[i] ? `Meta: ${rotuloMeta(metas[i]!)} repetições` : undefined}>
                                {metas[i] ? rotuloMeta(metas[i]!) : "—"}
                                {!s.concluida && passou.some((p) => p.serie === s.serie) ? <span className="ml-0.5 font-bold text-success" title="Na última vez passou da meta: dá para subir o peso">↑</span> : null}
                              </span>
                            ) : null}
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={outro ? `Carga da série ${s.serie}: não anotada (outro aparelho hoje)` : `Carga da série ${s.serie} em quilos`}
                              value={outro ? "" : s.carga}
                              disabled={outro}
                              placeholder={outro ? "—" : s.sugCarga ?? (ref?.carga_kg != null ? String(ref.carga_kg).replace(".", ",") : "kg")}
                              onChange={(e) => atualizar(se.id, i, { carga: e.target.value, concluida: false, sincronizada: false })}
                              className={`h-11 w-full rounded-md border bg-bg px-2 text-center font-mono text-base placeholder:text-fg-muted/45 ${s.concluida ? "border-success/50" : "border-border"} focus:border-accent`}
                            />
                            <div className="relative">
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={ehPorTempo(ex) ? `Tempo da série ${s.serie} em segundos` : `Repetições da série ${s.serie}${metas[i] ? ` (meta ${rotuloMeta(metas[i]!)})` : ""}`}
                                value={s.reps}
                                placeholder={s.sugReps ?? (repsParaSugerir(ref, s.tipo) != null ? String(repsParaSugerir(ref, s.tipo)) : null) ?? (ehPorTempo(ex) ? String(segundosPrevistos(repsDaSerie(ex, s.serie) || ex.reps) ?? "seg") : repsDaSerie(ex, s.serie) || "reps")}
                                onChange={(e) => atualizar(se.id, i, { reps: e.target.value, concluida: false, sincronizada: false })}
                                className={`h-11 w-full rounded-md border bg-bg px-2 text-center font-mono text-base placeholder:text-fg-muted/45 ${s.concluida ? "border-success/50" : "border-border"} focus:border-accent`}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => { if (s.concluida && s.sincronizada) return; concluirSerie(se.id, i, ex); }}
                              aria-label={s.concluida ? (s.sincronizada ? `Série ${s.serie} feita e salva` : `Concluir série ${s.serie} novamente (aguardando sincronização)`) : `Concluir série ${s.serie}`}
                              className={`h-11 w-11 rounded-md flex items-center justify-center border-2 transition-colors ${s.concluida ? (s.sincronizada ? "bg-success text-bg border-success" : "bg-warning/80 text-bg border-warning") : "bg-transparent text-accent border-accent hover:bg-accent/15"}`}
                            >
                              <Icon name="check" size={18} />
                            </button>
                            {!s.concluida && !outro && !ehPorTempo(ex) && lista.findIndex((x) => !x.concluida) === i ? (() => {
                              const num = (t?: string | null) => { const n = Number(String(t ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
                              const base = num(s.carga.trim() || s.sugCarga || (ref?.carga_kg != null ? String(ref.carga_kg) : ""));
                              const anterior = lista.slice(0, i).reverse().find((x) => x.concluida && !x.blocos?.length && x.tipo === s.tipo && x.reps.trim());
                              const por = (kg: number) => atualizar(se.id, i, { carga: String(Math.max(0, Math.round(kg * 100) / 100)).replace(".", ","), concluida: false, sincronizada: false });
                              return (
                                <div className="col-span-full -mt-1 flex flex-wrap items-center gap-1" role="group" aria-label={`Atalhos da série ${s.serie}`}>
                                  <button type="button" onClick={() => por(base - 2.5)} disabled={base < 2.5} className="touch rounded-full border border-border px-2.5 text-xs font-semibold text-fg-muted disabled:opacity-40">− 2,5 kg</button>
                                  <button type="button" onClick={() => por(base + 2.5)} className="touch rounded-full border border-border px-2.5 text-xs font-semibold text-fg-muted">+ 2,5 kg</button>
                                  {anterior ? (
                                    <button type="button" onClick={() => atualizar(se.id, i, { carga: anterior.carga, reps: anterior.reps, concluida: false, sincronizada: false })} className="touch rounded-full border border-border px-2.5 text-xs font-semibold text-fg-muted">↻ Igual à anterior</button>
                                  ) : null}
                                </div>
                              );
                            })() : null}
                            {ehExtraAberta(se.id, s) && !ehExercicioExtra(se) ? (
                              <button type="button" onClick={() => removerSerieExtra(se.id, i)} className="col-span-full -mt-1 justify-self-end text-xs font-semibold text-fg-muted underline underline-offset-2 hover:text-fg">
                                ✕ Tirar a série extra {s.serie}
                              </button>
                            ) : null}
                            {ehPorTempo(ex) && !s.concluida && lista.findIndex((x) => !x.concluida) === i ? (
                              <CronometroSerie alvoSeg={segundosPrevistos(repsDaSerie(ex, s.serie) || ex.reps)} onParar={(seg) => atualizar(se.id, i, { reps: String(seg), concluida: false, sincronizada: false })} />
                            ) : null}
                            {conferenciaSerie && conferenciaSerie.seId === se.id && conferenciaSerie.idx === i ? (
                              <div id={`confere-${se.id}-${i}`} role="alertdialog" aria-label="Confira a marcação" className="col-span-full space-y-2 rounded-lg border border-warning/60 bg-warning/10 p-3">
                                <p className="text-sm font-semibold">⚠ {conferenciaSerie.alerta.mensagem}</p>
                                <div className="flex flex-wrap gap-2">
                                  {conferenciaSerie.alerta.sugestao ? (
                                    <button type="button" onClick={() => concluirSerie(se.id, i, ex, false, true, conferenciaSerie.alerta.sugestao ?? undefined)} className="touch rounded-md bg-accent px-3 py-2 text-xs font-bold text-bg">
                                      {conferenciaSerie.alerta.sugestao.rotulo}
                                    </button>
                                  ) : null}
                                  <button type="button" onClick={() => concluirSerie(se.id, i, ex, false, true)} className="touch rounded-md border border-border px-3 py-2 text-xs font-semibold">
                                    Está certo, salvar
                                  </button>
                                  <button type="button" onClick={() => setConferenciaSerie(null)} className="touch rounded-md px-3 py-2 text-xs font-semibold text-fg-muted">
                                    Corrigir
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    {/* “+ Série extra” à vista, logo abaixo das séries (pedido do Montinho, 03/11/2026: tinha ido para o ⋯ Mais). */}
                    {/* Finalizado também: dá para voltar e fazer mais uma (pedido do Montinho, 03/11/2026). */}
                    {statusAtual !== "pulado" ? (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => adicionarSerieExtra(se.id)} className="touch flex-1 rounded-lg border border-dashed border-border px-3 py-2 text-sm font-semibold text-fg-muted hover:text-fg">
                          {finalizado ? "+ Fazer mais uma série" : "+ Série extra"}
                        </button>
                        {/* Bi-set na hora, à vista (pedido do Montinho, 03/11/2026). */}
                        {!presencial && !finalizado && parceiroParaBiset(itensParaJuntar(), se.id) ? (
                          <button type="button" onClick={() => setEscolhendoBiset(se.id)} className="touch flex-1 rounded-lg border border-dashed border-[#a78bfa]/60 px-3 py-2 text-sm font-semibold text-[#a78bfa]">
                            ⚡ Juntar em bi-set
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                    {evolucaoEx[se.id] ? (
                      <p role="status" className="rounded-md border border-success/50 bg-success/10 px-3 py-2 text-sm leading-snug">
                        <span className="font-black text-success">{evolucaoEx[se.id].tipo.startsWith("recorde") ? "🏅 Nova marca pessoal!" : "📈 Você evoluiu!"}</span> {evolucaoEx[se.id].mensagem}
                      </p>
                    ) : null}
                    {convite ? (
                      extrasFeitas >= convite.sugeridas ? (
                        <p role="status" className="rounded-lg border border-success/30 bg-success/10 p-3 text-xs font-semibold text-success">
                          ✓ {extrasFeitas > 1 ? `${extrasFeitas} séries extras feitas` : "Série extra feita"}: já conta no volume da semana.
                        </p>
                      ) : (
                        <div role="note" className={`space-y-2 rounded-lg border p-3 ${convite.tom === "repor" ? "border-accent/40 bg-accent/10" : "border-border bg-bg/40"}`}>
                          <p className="text-sm font-semibold">{convite.titulo}</p>
                          <p className="text-xs text-fg-muted">{convite.texto}</p>
                          <button type="button" onClick={() => adicionarSerieExtra(se.id)} className="touch rounded-md border border-accent/60 px-3 py-2 text-xs font-bold text-accent">
                            + Fazer série extra agora
                          </button>
                        </div>
                      )
                    ) : null}
                    {timer && !completo ? <DescansoNoCartao fim={timer.fim} pausadoSeg={timer.pausadoSeg} onPular={() => { setTimer(null); setSugestaoDescanso(null); }} /> : null}
                    {timer && !completo && !presencial && !troca && checkinPre !== "desconforto" && BRAND.contact.whatsapp && travouNoHistorico(historico[ex.id] ?? []) ? <OfertaNoDescanso sessaoId={sessao.id} exercicio={ex.nome} whatsapp={BRAND.contact.whatsapp} /> : null}
                    {completo && !finalizado ? (
                      <button type="button" id={`concluir-${se.id}`} onClick={() => setPerguntandoEsforco(se.id)} className="touch flex w-full items-center justify-center gap-2 rounded-lg bg-success px-4 py-3 text-base font-bold text-bg">
                        <Icon name="check" size={18} /> Concluir exercício e ir para o próximo
                      </button>
                    ) : null}
                    {maisAberto === se.id ? (
                      <div id={`mais-${se.id}`} role="region" aria-label={`Mais opções de ${ex.nome}`} className="space-y-3 rounded-xl border border-border bg-bg/50 p-3">
                        <p className="text-xs text-fg-muted">
                          <span className="font-semibold text-fg">📈 Última vez</span>{" "}
                          {ultima ? (
                            <>({dataBR(ultima.data)}{ultima.nomeTreino ? `, ${ultima.nomeTreino}` : ""}): {ultima.series.map((s) => (ehPorTempo(ex) ? `${s.carga_kg ? `${String(s.carga_kg).replace(".", ",")} kg × ` : ""}${s.reps ?? "—"} s` : s.carga_kg != null ? `${String(s.carga_kg).replace(".", ",")} kg${s.reps != null ? ` × ${s.reps}` : ""}` : `${s.reps ?? "—"} reps`)).join(" · ")}</>
                          ) : (
                            "— primeira vez registrando este exercício."
                          )}
                        </p>
                        {ex.instrucoes.length ? (
                          <details className="text-xs text-fg-muted">
                            <summary className="cursor-pointer font-semibold text-fg">📖 Como executar</summary>
                            <ol className="list-decimal pl-4 mt-1 space-y-0.5">
                              {ex.instrucoes.map((i, k) => (
                                <li key={k}>{i}</li>
                              ))}
                            </ol>
                          </details>
                        ) : null}

                        {!troca && desbloqueia?.porques[ex.id] ? (
                          <details className="rounded-md border border-accent/30 bg-accent-soft/40 px-3 py-2 text-sm" onToggle={(e) => (e.currentTarget.open ? enviarEvento({ tipo: "explicacao_aberta", origem: "treino" }) : undefined)}>
                            <summary className="cursor-pointer font-semibold text-accent">Por que esse exercício está no meu treino?</summary>
                            <p className="mt-1 text-fg">{desbloqueia.porques[ex.id]}</p>
                            <p className="mt-0.5 text-[11px] text-fg-subtle">Escrito pelo {BRAND.name} para você.</p>
                          </details>
                        ) : null}
                        {desbloqueia?.repsAltas && (repsPrescritas(ex.reps) ?? 0) >= REPS_ALTAS ? (
                          <button type="button" onClick={() => abrirLeitura(desbloqueia.repsAltas)} className="alvo text-left text-xs font-semibold text-accent underline-offset-2 hover:underline">
                            Por que {repsPrescritas(ex.reps)} repetições? →
                          </button>
                        ) : null}
                        {!ehPorTempo(ex) && anotaCarga(equipamento) && !(outro || idx === 0) ? <LembreteAparelho outro={outro} onOutro={(v) => marcarOutroAparelho(se.id, v)} /> : null}
                        <AnotacaoExercicio
                          key={`nota-${se.id}`}
                          inicial={se.observacao_aluno ?? ""}
                          presencial={!!presencial}
                          onSalvar={async (texto) => {
                            if (!sessao) return false;
                            const r = await fetch(`/api/sessoes/${sessao.id}/exercicios/${se.id}`, { method: "PATCH", headers: { "Content-Type": "application/json", ...cab }, body: JSON.stringify({ observacao_aluno: texto || null }) }).catch(() => null);
                            if (r?.ok) setSessao((cur) => (cur ? { ...cur, exercicios: cur.exercicios.map((x) => (x.id === se.id ? { ...x, observacao_aluno: texto || null } : x)) } : cur));
                            return !!r?.ok;
                          }}
                        />
                        {!presencial ? (
                          <a
                            href={linkExecucao(textoExecucao({ nomeAluno, exercicio: ex.nome, treino: `Treino ${treino.letra} · ${treino.nome}`, dataISO: new Date(sessao?.iniciado_em ?? Date.now()).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }), series: lista.filter((x) => x.concluida && x.tipo !== "aquecimento").map((x) => ({ carga: x.carga, reps: x.reps })) }))}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="touch flex w-full items-center justify-center gap-2 rounded-lg border border-[#25D366]/60 bg-[#25D366]/10 px-4 py-2.5 text-sm font-bold text-[#25D366]"
                          >
                            🎥 Enviar minha execução ao {BRAND.name}
                          </a>
                        ) : null}
                        {!presencial ? (
                          <Link href="/aluno/como-filmar" className="block text-center text-xs font-semibold text-fg-muted underline underline-offset-2">
                            ▶ Como filmar o exercício (2 min)
                          </Link>
                        ) : null}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {podeTrocar ? (
                            <button type="button" onClick={() => { const abrir = trocaAberta !== se.id; setTrocaAberta(abrir ? se.id : null); if (abrir) requestAnimationFrame(() => document.getElementById(`troca-${se.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })); }} aria-expanded={trocaAberta === se.id} className="touch rounded-md border border-border px-3 py-2 text-xs font-semibold text-fg-muted hover:text-fg">
                              ⇄ Trocar exercício
                            </button>
                          ) : null}
                          <button type="button" onClick={() => setAdaptacaoAberta(adaptacaoAberta === se.id ? null : se.id)} className="touch rounded-md border border-border px-3 py-2 text-xs font-semibold text-fg-muted hover:text-fg">
                            Não consegui este exercício
                          </button>
                          <button type="button" onClick={() => pularExercicio(se.id, ex.nome)} className="touch rounded-md border border-border px-3 py-2 text-xs font-semibold text-fg-subtle hover:text-fg">
                            Pular hoje
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {trocaAberta === se.id ? (
                      <div id={`troca-${se.id}`} role="dialog" aria-label={`Trocar ${exPlano.nome}`} className="scroll-mt-24 space-y-2 rounded-lg border border-accent/40 bg-bg/60 p-3">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold">Trocar por</p>
                          <button type="button" onClick={() => setTrocaAberta(null)} aria-label="Fechar" className="alvo text-fg-muted hover:text-fg">✕</button>
                        </div>
                        <p className="text-xs text-fg-muted">{lista.some((x) => x.tipo !== "aquecimento" && x.concluida) ? "As séries que você já fez ficam neste exercício; as que faltam vão para o novo, com as mesmas repetições e descanso." : "Mesmas séries, repetições e descanso do seu treino. Você marca peso e repetições normalmente."}</p>
                        <ul className="space-y-1.5">
                          {opcoesTroca.filter((o) => o.id !== troca?.id).map((o) => (
                            <li key={o.id}>
                              <button type="button" disabled={trocando} onClick={() => void trocarExercicio(se, o.id)} className="touch w-full rounded-lg border border-border px-3 py-2 text-left hover:border-accent disabled:opacity-60">
                                <span className="block text-sm font-semibold">
                                  {o.nome}
                                  {o.rapido ? <span className="ml-1.5 rounded-full border border-success/50 px-1.5 py-px align-middle text-[10px] font-bold text-success">⚡ monta rápido</span> : null}
                                  {o.video ? <span className="ml-1.5 rounded-full border border-accent/40 px-1.5 py-px align-middle text-[10px] font-bold text-accent">▶ vídeo</span> : null}
                                </span>
                                <span className="block text-[11px] text-fg-subtle">
                                  {o.motivo}
                                  {ultimasTroca[o.id] ? ` · última vez: ${ultimasTroca[o.id]!.series.filter((x) => x.tipo !== "aquecimento").map((x) => `${x.carga_kg ?? "—"}kg×${x.reps ?? "—"}`).slice(0, 2).join(", ")}` : ""}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {adaptacaoAberta === se.id ? <AdaptacaoForm onEnviar={(motivo, desc) => pedirAdaptacao(ex, se.id, motivo, desc)} onCancelar={() => setAdaptacaoAberta(null)} /> : null}
                  </div>
                ) : null}
              </CardBody>
            </Card>
          );
        };
        const porId = new Map(sessao.exercicios.map((se, idx) => [se.id, { se, idx }]));
        const nomeDe = (id: string) => {
          const x = porId.get(id);
          const e = x ? (exercicios.find((y) => y.id === (x.se.exercicio_id ?? x.se.id)) ?? exercicios[x.idx]) : null;
          return trocaAtiva(x?.se as (typeof sessao.exercicios)[number])?.nome ?? e?.nome ?? "";
        };
        const cont = contagemSeries();
        return grupos.map((g) => {
          if (g.ids.length < 2) {
            const x = porId.get(g.ids[0]);
            return x ? cartao(x.se, x.idx) : null;
          }
          const rod = rodadaDoBloco(g, cont);
          const metodo = METODOS.find((m) => m.v === g.tecnica)?.l ?? "Bi-set";
          const agora = rod.concluido ? null : (g.ids.find((id) => (cont[id]?.feitas ?? 0) < (cont[id]?.planejadas ?? 0) && (cont[id]?.feitas ?? 0) < rod.atual) ?? null);
          const sequencia = g.ids.map((id) => rotulos[id]).join(" + ");
          const doAluno = (() => { const x = porId.get(g.ids[0]); return x ? blocoDoAluno(x.se) : null; })();
          return (
            <section key={g.ids.join("-")} aria-label={`${metodo} ${sequencia}`} className="overflow-hidden rounded-2xl border-2 border-accent/70 bg-accent/[0.06]">
              <div className="space-y-1.5 bg-accent/15 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-extrabold uppercase tracking-wide text-accent">🔗 {metodo} · {sequencia}</p>
                  {rod.total ? <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold text-bg">{rod.concluido ? "✓ concluído" : `Rodada ${rod.atual} de ${rod.total}`}</span> : null}
                </div>
                {doAluno ? (
                  <p className="flex items-center justify-between gap-2 text-[11px] text-fg-subtle">
                    <span>Você juntou estes exercícios para ganhar tempo.</span>
                    <button type="button" onClick={() => void separarBiset(doAluno)} className="alvo shrink-0 rounded-full border border-border px-2.5 py-0.5 font-semibold text-fg-muted">Separar</button>
                  </p>
                ) : null}
                <p className="text-xs text-fg-muted">Faça {g.ids.length === 2 ? "os dois" : `os ${g.ids.length}`} em sequência, <strong className="text-fg">sem descanso entre eles</strong>. Descanse só depois do último — isso é 1 rodada.</p>
                {agora ? (
                  <button type="button" onClick={() => irParaExercicio(agora)} className="touch flex w-full items-center justify-between gap-2 rounded-lg border border-accent/50 bg-bg/60 px-3 py-2 text-left text-sm">
                    <span className="min-w-0 truncate"><span className="font-bold text-accent">Agora: {rotulos[agora]}</span> · {nomeDe(agora)}</span>
                    <span className="shrink-0 text-accent" aria-hidden>→</span>
                  </button>
                ) : null}
              </div>
              <div className="space-y-0 p-2">
                {g.ids.map((id, k) => {
                  const x = porId.get(id);
                  return (
                    <div key={id}>
                      {k > 0 ? <p className="py-1 text-center text-[11px] font-bold text-accent">↓ em seguida, sem descanso</p> : null}
                      {x ? cartao(x.se, x.idx) : null}
                    </div>
                  );
                })}
                <p className="pt-2 text-center text-[11px] font-semibold text-accent">⏱ Descanso só no fim da rodada</p>
              </div>
            </section>
          );
        });
        })()}
      </div>

      {/* “＋ Exercício extra” (pedido do Montinho, 04/11/2026): como a “+ Série extra”, para qualquer treino. */}
      {sessao.status === "em_andamento" && !presencial?.previa && itensExtra.length && extrasQueCabem(sessao.exercicios) ? (
        buscandoExtra ? (
          <EscolherExercicio itens={itensExtra} onEscolher={(it) => void adicionarExercicioExtra(it)} onFechar={() => setBuscandoExtra(false)} />
        ) : (
          <button type="button" disabled={adicionandoExtra} onClick={() => setBuscandoExtra(true)} className="touch flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-accent/60 px-4 py-3 text-sm font-bold text-accent disabled:opacity-60">
            {adicionandoExtra ? "Adicionando…" : "＋ Exercício extra"}
            <span className="text-xs font-normal text-fg-muted">· sobrou energia? faça um a mais</span>
          </button>
        )
      ) : null}

      <Card className={conferindo && pendencias.length ? "border-warning" : "border-success/30"}>
        <CardBody className="space-y-3">
          {conferindo && pendencias.length ? (
            <div ref={conferenciaRef} role="alert" className="space-y-3">
              <p className="font-bold text-warning">{totalFaltam === 1 ? "Falta marcar 1 série" : `Faltam marcar ${totalFaltam} séries`}</p>
              <p className="text-sm text-fg-muted">
                {totalPreenchidas === 1 ? "1 já está preenchida: só falta tocar no ✓. " : totalPreenchidas ? `${totalPreenchidas} já estão preenchidas: só falta tocar no ✓. ` : ""}Confira antes de concluir — o que não for marcado não entra no seu histórico.
              </p>
              <ul className="space-y-1.5">
                {pendencias.map((p) => (
                  <li key={p.seId} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block font-semibold truncate">{p.nome}</span>
                      <span className="block text-xs text-fg-subtle">
                        {listarSeries(p.faltam)}
                        {p.preenchidas.length ? ` · ${p.preenchidas.length === p.faltam.length ? (p.faltam.length === 1 ? "preenchida, sem ✓" : "preenchidas, sem ✓") : `${listarSeries(p.preenchidas)} já ${p.preenchidas.length === 1 ? "preenchida" : "preenchidas"}`}` : ""}
                      </span>
                    </span>
                    <button type="button" onClick={() => irPara(p.seId)} className="touch shrink-0 rounded-md border border-accent px-3 py-1.5 text-xs font-bold text-accent">
                      Ir marcar
                    </button>
                  </li>
                ))}
              </ul>
              {totalPreenchidas ? (
                <Button variant="success" size="lg" className="w-full touch" loading={finalizando} onClick={marcarPreenchidasEConcluir}>
                  {totalPreenchidas === 1 ? (totalFaltam === 1 ? "Marcar a série e concluir" : "Marcar a série preenchida e concluir") : totalPreenchidas === totalFaltam ? `Marcar as ${totalPreenchidas} e concluir` : `Marcar as ${totalPreenchidas} preenchidas e concluir`}
                </Button>
              ) : null}
              <Button variant={totalPreenchidas ? "secondary" : "success"} size="lg" className="w-full touch" loading={finalizando && !totalPreenchidas} onClick={() => finalizar("concluida")}>
                Concluir assim mesmo
              </Button>
            </div>
          ) : (
            <>
              <p className="text-sm text-fg-muted text-center">
                {totalFeito >= totalPlanejado ? "Todas as séries registradas." : totalPlanejado - totalFeito === 1 ? "1 série ainda sem marcar." : `${totalPlanejado - totalFeito} séries ainda sem marcar.`}
              </p>
              <Button variant="success" size="lg" className="w-full touch" loading={finalizando} onClick={tentarConcluir}>
                Concluir treino
              </Button>
            </>
          )}
          {totalFeito === 0 ? (
            <button type="button" disabled={finalizando} onClick={() => { if (window.confirm("Cancelar este treino? Nenhuma série foi marcada: ele não conta na semana e você pode começar outro.")) void finalizar("abandonada"); }} className="w-full py-2 text-sm font-semibold text-red underline underline-offset-4">
              ✖ Cancelar este treino (começou o treino errado?)
            </button>
          ) : (
            <button type="button" onClick={() => finalizar("abandonada")} className="w-full text-xs text-fg-subtle hover:text-fg py-2">
              Encerrar sem concluir (guarda o que foi feito)
            </button>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function AdaptacaoForm({ onEnviar, onCancelar }: { onEnviar: (motivo: "nao_consegui" | "desconforto" | "sem_equipamento", descricao: string) => void; onCancelar: () => void }) {
  const [motivo, setMotivo] = useState<"nao_consegui" | "desconforto" | "sem_equipamento">("nao_consegui");
  const [desc, setDesc] = useState("");
  return (
    <div className="rounded-lg border border-border bg-bg p-3 space-y-2">
      <p className="text-sm font-semibold">O que aconteceu?</p>
      <div className="grid grid-cols-3 gap-2">
        {([
          ["nao_consegui", "Não consegui"],
          ["desconforto", "Desconforto"],
          ["sem_equipamento", "Sem aparelho"],
        ] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setMotivo(k)} aria-pressed={motivo === k} className={`touch rounded-md border px-2 py-2 text-xs font-semibold ${motivo === k ? "border-accent text-accent bg-accent/10" : "border-border text-fg-muted"}`}>
            {l}
          </button>
        ))}
      </div>
      <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} maxLength={300} placeholder="Conte rapidinho (opcional)" className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm" />
      {motivo === "desconforto" ? <p className="text-xs text-fg-muted">Se for dor forte ou aguda, pare o exercício. O pedido vai para o {BRAND.name} revisar — nada é trocado automaticamente.</p> : null}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => onEnviar(motivo, desc)}>
          Enviar pedido
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/** Recordes reais da sessão comparados com a última execução conhecida (só carga). */


/** Síntese ao concluir o exercício: o que foi feito e a comparação confiável (se houver). */
function ResumoDoExercicio({ ex, series, historico, dor }: { ex: ExercicioView; series: SerieLocal[]; historico: ExecucaoAnterior[]; dor: boolean }) {
  const regs: SerieReg[] = series.filter((s) => s.concluida).map((s) => ({ serie: s.serie, tipo: s.tipo, carga: s.carga.trim() === "" ? null : Number(s.carga.replace(",", ".")), reps: s.reps.trim() === "" ? null : Math.round(Number(s.reps.replace(",", "."))) }));
  const r = resumirExercicio({ ...identidade(ex), dor }, regs, historico);
  const kg = (n: number) => `${String(n).replace(".", ",")} kg`;
  return (
    <div className="mx-4 mb-3 rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-xs">
      <p className="font-bold uppercase tracking-wider text-success">Exercício concluído</p>
      <p className="text-fg-muted">Hoje: {r.series} {r.series === 1 ? "série" : "séries"}{r.melhor ? ` · melhor série ${kg(r.melhor.carga)} × ${r.melhor.reps}` : ""}</p>
      {r.comparacao?.anterior ? <p className="text-fg-muted">Última sessão: {kg(r.comparacao.anterior.carga)} × {r.comparacao.anterior.reps} · hoje: {kg(r.comparacao.atual.carga)} × {r.comparacao.atual.reps}</p> : null}
      <p className="mt-0.5 font-semibold text-fg">{r.mensagem}</p>
    </div>
  );
}

const ROTULO_ESFORCO: Record<PercepcaoExercicio, string> = { muito_leve: "Muito leve", moderado: "Moderado", pesado: "Pesado", muito_pesado: "Muito pesado" };
const OPCOES_ESFORCO: Array<{ v: PercepcaoExercicio; titulo: string; desc: string; emoji: string }> = [
  { v: "muito_leve", titulo: "Muito leve", desc: "Sobrou bastante: daria para fazer muito mais.", emoji: "🙂" },
  { v: "moderado", titulo: "Moderado", desc: "Exigiu esforço, mas com folga no fim.", emoji: "💪" },
  { v: "pesado", titulo: "Pesado", desc: "Cheguei perto do meu limite.", emoji: "🔥" },
];

/** Recado do fim do treino (feedback_comentario), visto pelo personal em “Treinos feitos”. */
function RecadoDoTreino({ onSalvar, paraAluno }: { onSalvar: (texto: string) => Promise<boolean>; paraAluno: boolean }) {
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState<"ok" | "salvando" | "erro" | null>(null);
  return (
    <div className="space-y-1">
      <textarea
        value={texto}
        onChange={(e) => { setTexto(e.target.value.slice(0, 500)); setEstado(null); }}
        rows={2}
        placeholder={paraAluno ? "Quer contar algo sobre o treino ao Montinho? (opcional)" : "Anotação sobre a aula (opcional)"}
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
      />
      {texto.trim() ? (
        <button
          type="button"
          disabled={estado === "salvando"}
          onClick={async () => { setEstado("salvando"); setEstado((await onSalvar(texto.trim())) ? "ok" : "erro"); }}
          className="touch w-full rounded-lg border border-accent px-3 py-2 text-sm font-bold text-accent disabled:opacity-60"
        >
          {estado === "salvando" ? "Enviando…" : estado === "ok" ? "✓ Enviado" : "📝 Enviar anotação"}
        </button>
      ) : null}
      {estado === "erro" ? <p className="text-xs text-danger">Não foi possível enviar agora. Tente de novo.</p> : null}
    </div>
  );
}

/** Anotação do exercício (29/10/2026): o personal vê em “Treinos feitos”. */
function AnotacaoExercicio({ inicial, presencial, onSalvar }: { inicial: string; presencial: boolean; onSalvar: (texto: string) => Promise<boolean> }) {
  const [aberto, setAberto] = useState(!!inicial);
  const [texto, setTexto] = useState(inicial);
  const [salvo, setSalvo] = useState(inicial);
  const [estado, setEstado] = useState<"ok" | "salvando" | "erro" | null>(null);
  async function salvar() {
    const t = texto.trim();
    if (t === salvo.trim()) return;
    setEstado("salvando");
    const ok = await onSalvar(t);
    setEstado(ok ? "ok" : "erro");
    if (ok) setSalvo(t);
  }
  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="touch flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-2.5 text-sm font-semibold text-fg-muted hover:text-fg">
        📝 Anotar algo sobre este exercício
      </button>
    );
  }
  return (
    <label className="block space-y-1 rounded-lg border border-border bg-bg/60 p-3">
      <span className="text-xs font-semibold text-fg-muted">📝 {presencial ? "Anotação do exercício" : "Sua anotação (o Montinho vê)"}</span>
      <textarea
        value={texto}
        onChange={(e) => { setTexto(e.target.value.slice(0, 300)); setEstado(null); }}
        onBlur={() => void salvar()}
        rows={2}
        placeholder="Ex.: máquina 3, banco na posição 4, senti o ombro na última"
        className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm"
      />
      <span className="flex items-center justify-between text-[11px] text-fg-subtle">
        <span>{estado === "salvando" ? "Salvando…" : estado === "ok" ? "✓ Salvo" : estado === "erro" ? "Não salvou. Toque fora do campo para tentar de novo." : "Salva sozinho quando você sai do campo."}</span>
        <span>{texto.length}/300</span>
      </span>
    </label>
  );
}

/** Percepção de esforço ao finalizar o exercício: 1 toque, sem bloquear o treino. */
function PerguntaEsforco({ nome, onEscolher, onFechar }: { nome: string; onEscolher: (p: PercepcaoExercicio | null) => void; onFechar: () => void }) {
  // iPhone (29/10/2026, treino da Natália): com o teclado das reps recém-fechado, a
  // janela ficava abaixo da tela. Fecha o teclado e prende a janela na altura visível.
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label="Como foi esse exercício?" className="fixed inset-x-0 top-0 z-[60] flex h-[100dvh] items-end bg-black/60" onClick={onFechar}>
      <div className="mx-auto max-h-[85dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-2xl border border-border bg-card p-4 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent">Percepção de esforço</p>
            <p className="text-base font-bold leading-tight">Como foi {nome}?</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="alvo -mr-1 -mt-1 text-fg-muted hover:text-fg">✕</button>
        </div>
        <div className="grid gap-2">
          {OPCOES_ESFORCO.map((o) => (
            <button key={o.v} type="button" onClick={() => onEscolher(o.v)} className="touch flex items-center gap-3 rounded-xl border border-border bg-bg px-4 py-3 text-left hover:border-accent">
              <span className="text-2xl" aria-hidden>{o.emoji}</span>
              <span>
                <span className="block font-bold">{o.titulo}</span>
                <span className="block text-xs text-fg-muted">{o.desc}</span>
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => onEscolher(null)} className="alvo w-full text-center text-sm text-fg-muted underline-offset-2 hover:underline">Finalizar sem responder</button>
      </div>
    </div>
  );
}
