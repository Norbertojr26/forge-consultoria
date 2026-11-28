import { ArrowRight, CalendarClock, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { GlassCard } from "@/components/app/glass-card";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { expireOverdueAssignments } from "@/lib/forms-data";
import { PageTitle } from "@/components/aluno/page-title";

export const metadata = { title: "Formulários · FORGE" };

const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export default async function AlunoFormulariosPage() {
  const user = await requireUser();
  await expireOverdueAssignments({ assignedToId: user.id });

  const assignments = await db.formAssignment.findMany({
    where: { assignedToId: user.id, form: { status: { not: "DRAFT" } } },
    orderBy: { sentAt: "desc" },
    include: { form: { select: { title: true, description: true, status: true } }, response: { select: { submittedAt: true } } },
  });
  // Formulário arquivado deixa de aceitar respostas, mas o que já foi respondido continua visível
  const pending = assignments.filter((a) => a.status === "PENDING" && a.form.status === "PUBLISHED");
  const completed = assignments.filter((a) => a.status === "COMPLETED");
  const expired = assignments.filter((a) => a.status === "EXPIRED" && a.form.status === "PUBLISHED");

  return (
    <>
      <PageTitle eyebrow="Do seu treinador" title="Formulários" />

      <section className="flex flex-col gap-3">
        <h2 className="label-mono flex items-center gap-2 text-orange">Pendentes · {pending.length}</h2>
        {pending.length === 0 ? (
          <GlassCard className="text-sm text-chumbo-100/70">Nada pendente por aqui. 🎉</GlassCard>
        ) : (
          pending.map((a) => (
            <GlassCard key={a.id} glow className="flex flex-col gap-4 border-orange/40">
              <div>
                <h3 className="text-xl font-semibold tracking-tight">{a.form.title}</h3>
                {a.form.description && <p className="mt-1 text-sm text-chumbo-100/70">{a.form.description}</p>}
                {a.dueDate && (
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-orange">
                    <CalendarClock className="size-4" /> Responder até {day.format(a.dueDate)}
                  </p>
                )}
              </div>
              <Link href={`/aluno/formularios/${a.id}`} className="glow flex w-fit items-center gap-2 rounded-full bg-orange px-5 py-3 font-mono text-xs tracking-[0.14em] text-black uppercase">
                Responder <ArrowRight className="size-4" />
              </Link>
            </GlassCard>
          ))
        )}
      </section>

      {completed.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="label-mono">Já respondidos · {completed.length}</h2>
          <GlassCard className="p-0">
            <ul className="divide-y divide-white/5">
              {completed.map((a) => (
                <li key={a.id}>
                  <Link href={`/aluno/formularios/${a.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors hover:bg-white/[0.03]">
                    <span className="flex min-w-0 items-center gap-3">
                      <CheckCircle2 className="size-4 shrink-0 text-orange" />
                      <span className="truncate">{a.form.title}</span>
                    </span>
                    <span className="shrink-0 text-chumbo-100/60">{a.response ? day.format(a.response.submittedAt) : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </GlassCard>
        </section>
      )}

      {expired.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="label-mono">Prazo vencido · {expired.length}</h2>
          <GlassCard className="p-0">
            <ul className="divide-y divide-white/5">
              {expired.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm text-chumbo-100/60">
                  <span className="truncate">{a.form.title}</span>
                  <span className="shrink-0">venceu {a.dueDate ? day.format(a.dueDate) : ""}</span>
                </li>
              ))}
            </ul>
          </GlassCard>
          <p className="text-xs text-chumbo-100/50">Fale com seu treinador para reabrir.</p>
        </section>
      )}
    </>
  );
}
