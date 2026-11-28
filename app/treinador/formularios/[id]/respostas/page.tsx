import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { ResponseRow } from "@/components/app/forms/response-viewer";
import { UnassignButton } from "@/components/app/forms/form-actions";
import { GlassCard } from "@/components/app/glass-card";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildAnswerViews, expireOverdueAssignments, getManagedForm } from "@/lib/forms-data";

export const metadata = { title: "Respostas · FORGE" };

const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export default async function RespostasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaff();
  const form = await getManagedForm(id, staff);
  await expireOverdueAssignments({ formId: id });

  const assignments = await db.formAssignment.findMany({
    where: { formId: id },
    orderBy: { sentAt: "desc" },
    include: {
      assignedTo: { select: { name: true, email: true } },
      response: { include: { answers: { select: { questionId: true, value: true } } } },
    },
  });
  const done = assignments
    .filter((a) => a.status === "COMPLETED" && a.response)
    .sort((a, b) => b.response!.submittedAt.getTime() - a.response!.submittedAt.getTime());
  const open = assignments.filter((a) => a.status !== "COMPLETED");

  const rows = await Promise.all(
    done.map(async (a) => ({
      id: a.id,
      name: a.assignedTo.name ?? a.assignedTo.email,
      submittedAt: a.response!.submittedAt.toISOString(),
      timeSpentSeconds: a.response!.timeSpentSeconds,
      answers: await buildAnswerViews(form.questions, a.response!.answers),
    })),
  );

  return (
    <>
      <Link href="/treinador/formularios" className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
        <ArrowLeft className="size-4" /> Formulários
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-mono">
            Respostas · {form.status === "ARCHIVED" ? "arquivado" : form.status === "DRAFT" ? "rascunho" : "publicado"}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{form.title}</h1>
          <p className="mt-1 text-sm text-chumbo-100/60">
            {rows.length} {rows.length === 1 ? "resposta" : "respostas"} · {open.length} sem resposta · {form.questions.length} perguntas
          </p>
        </div>
        {form.status !== "ARCHIVED" && (
          <Link href={`/treinador/formularios/${id}/editar`} className="flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 font-mono text-xs tracking-[0.14em] uppercase hover:border-white/40">
            <Pencil className="size-4" /> Editar
          </Link>
        )}
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="label-mono">Respondidos · {rows.length}</h2>
        {rows.length === 0 ? (
          <GlassCard className="text-sm text-chumbo-100/70">Nenhum aluno respondeu ainda.</GlassCard>
        ) : (
          <GlassCard className="p-0">
            <ul className="divide-y divide-white/5">
              {rows.map((r) => (
                <ResponseRow key={r.id} anchorId={`r-${r.id}`} name={r.name} submittedAt={r.submittedAt} timeSpentSeconds={r.timeSpentSeconds} answers={r.answers} />
              ))}
            </ul>
          </GlassCard>
        )}
      </section>

      {open.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="label-mono">Aguardando · {open.length}</h2>
          <GlassCard className="p-0">
            <ul className="divide-y divide-white/5">
              {open.map((a) => {
                const name = a.assignedTo.name ?? a.assignedTo.email;
                return (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0 truncate">{name}</span>
                    <span className="flex items-center gap-3 text-chumbo-100/60">
                      enviado {day.format(a.sentAt)}
                      {a.dueDate && ` · prazo ${day.format(a.dueDate)}`}
                      <span className={a.status === "EXPIRED" ? "rounded-full bg-white/10 px-2 py-0.5 text-[0.65rem] text-chumbo-100" : "rounded-full bg-orange/15 px-2 py-0.5 text-[0.65rem] text-orange"}>
                        {a.status === "EXPIRED" ? "VENCIDO" : "PENDENTE"}
                      </span>
                      <UnassignButton assignmentId={a.id} name={name} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </GlassCard>
        </section>
      )}
    </>
  );
}
