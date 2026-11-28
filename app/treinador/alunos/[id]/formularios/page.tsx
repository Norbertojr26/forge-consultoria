import { ArrowLeft, Eye } from "lucide-react";
import Link from "next/link";
import { GlassCard } from "@/components/app/glass-card";
import { requireManagedStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { expireOverdueAssignments } from "@/lib/forms-data";

export const metadata = { title: "Formulários do aluno · FORGE" };

const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function FormulariosAlunoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { staff, student } = await requireManagedStudent(id);
  await expireOverdueAssignments({ assignedToId: id });

  // Treinador vê só os formulários que criou; admin vê todos
  const assignments = await db.formAssignment.findMany({
    where: { assignedToId: id, form: { status: { not: "DRAFT" }, ...(staff.role === "ADMIN" ? {} : { createdById: staff.id }) } },
    orderBy: { sentAt: "desc" },
    include: { form: { select: { id: true, title: true, description: true, status: true } }, response: { select: { submittedAt: true } } },
  });
  const pending = assignments.filter((a) => a.status !== "COMPLETED");
  const completed = assignments.filter((a) => a.status === "COMPLETED");
  const name = student.name ?? student.email;

  return (
    <>
      <Link href={`/treinador/alunos/${id}`} className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
        <ArrowLeft className="size-4" /> {name}
      </Link>
      <div>
        <p className="label-mono">Formulários · {name}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Questionários do aluno</h1>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="label-mono">Pendentes · {pending.length}</h2>
        {pending.length === 0 ? (
          <GlassCard className="text-sm text-chumbo-100/70">Nenhum formulário pendente. Atribua em Formulários › Editar › “Atribuir a alunos”.</GlassCard>
        ) : (
          pending.map((a) => (
            <GlassCard key={a.id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-medium">{a.form.title}</h3>
                <p className="text-sm text-chumbo-100/60">
                  enviado {day.format(a.sentAt)}
                  {a.dueDate && ` · prazo ${day.format(a.dueDate)}`}
                </p>
              </div>
              <span className={a.status === "EXPIRED" ? "rounded-full bg-white/10 px-2 py-0.5 text-[0.65rem] text-chumbo-100" : "rounded-full bg-orange/15 px-2 py-0.5 text-[0.65rem] text-orange"}>
                {a.status === "EXPIRED" ? "VENCIDO" : "PENDENTE"}
              </span>
            </GlassCard>
          ))
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label-mono">Respondidos · {completed.length}</h2>
        {completed.length === 0 ? (
          <GlassCard className="text-sm text-chumbo-100/70">Nenhuma resposta ainda.</GlassCard>
        ) : (
          completed.map((a) => (
            <GlassCard key={a.id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-medium">{a.form.title}</h3>
                <p className="text-sm text-chumbo-100/60">respondido {a.response ? day.format(a.response.submittedAt) : ""}</p>
              </div>
              <Link href={`/treinador/formularios/${a.form.id}/respostas#r-${a.id}`} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs hover:border-white/30">
                <Eye className="size-3.5" /> Ver respostas
              </Link>
            </GlassCard>
          ))
        )}
      </section>
    </>
  );
}
