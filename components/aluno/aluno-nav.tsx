"use client";

import { Camera, ClipboardList, Dumbbell, House, LineChart, Salad } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/aluno", label: "Hoje", icon: House },
  { href: "/aluno/treino", label: "Treino", icon: Dumbbell },
  { href: "/aluno/dieta", label: "Dieta", icon: Salad },
  { href: "/aluno/check-in", label: "Check-in", icon: Camera },
  { href: "/aluno/evolucao", label: "Evolução", icon: LineChart },
  { href: "/aluno/formularios", label: "Formulários", icon: ClipboardList },
];

/** Barra de navegação inferior flutuante (estilo app). */
export function AlunoNav({ pendingForms = 0 }: { pendingForms?: number }) {
  const pathname = usePathname();
  // No player de treino a barra some para não cobrir as séries
  // e no player de formulário (tela cheia, uma pergunta por vez)
  if (/^\/aluno\/(treino|formularios)\/.+/.test(pathname)) return null;
  return (
    <nav
      aria-label="Área do aluno"
      className="glass fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center justify-between rounded-[1.75rem] px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {links.map(({ href, label, icon: Icon }) => {
        // Rotina (cardio, sono e mobilidade) fica sob a aba Treino
        const active = href === "/aluno" ? pathname === href : pathname.startsWith(href) || (href === "/aluno/treino" && pathname.startsWith("/aluno/rotina"));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-[0.65rem] transition-colors",
              active ? "text-orange" : "text-chumbo-100/60 hover:text-white",
            )}
          >
            <span className={cn("relative grid size-9 place-items-center rounded-xl transition-all", active && "glow bg-orange text-black")}>
              <Icon className="size-[18px]" />
              {href === "/aluno/formularios" && pendingForms > 0 && (
                <span
                  role="img"
                  aria-label={`${pendingForms} formulário${pendingForms > 1 ? "s" : ""} pendente${pendingForms > 1 ? "s" : ""}`}
                  className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-orange shadow-[0_0_8px_2px_rgb(255_91_20/0.6)] ring-2 ring-chumbo-900"
                />
              )}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
