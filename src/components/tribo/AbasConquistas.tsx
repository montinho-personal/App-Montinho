// Central de Conquistas: Minhas · Jornada · Ranking (saíram do menu de baixo em 26/12/2026) · Tribo · Missões coletivas · Academia da Tribo (0146).
import Link from "next/link";

const ABAS = [
  { id: "minhas", href: "/aluno/conquistas", rotulo: "🏅 Minhas" },
  { id: "jornada", href: "/aluno/jornada", rotulo: "🗺️ Jornada" },
  { id: "ranking", href: "/aluno/ranking", rotulo: "🥇 Ranking" },
  { id: "tribo", href: "/aluno/conquistas/tribo", rotulo: "🤝 Tribo" },
  { id: "missoes", href: "/aluno/conquistas/missoes", rotulo: "🎯 Missões" },
  { id: "academia", href: "/aluno/academia", rotulo: "🏗️ Academia" },
] as const;

export function AbasConquistas({ ativa }: { ativa: (typeof ABAS)[number]["id"] }) {
  return (
    <nav aria-label="Central de Conquistas" className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1">
      {ABAS.map((a) => (
        <Link
          key={a.id}
          href={a.href}
          aria-current={a.id === ativa ? "page" : undefined}
          className={`alvo flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg px-1 text-center text-xs font-bold ${a.id === ativa ? "bg-accent text-bg" : "text-fg-muted hover:text-fg"}`}
        >
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
}
