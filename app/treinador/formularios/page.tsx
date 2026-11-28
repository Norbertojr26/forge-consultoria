import { Eye, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { ArchiveFormButton } from "@/components/app/forms/form-actions";
import { GlassCard } from "@/components/app/glass-card";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { FormStatus } from "@prisma/client";

export const metadata = { title: "Formulários · FORGE" };

const SECTIONS: { status: FormStatus; title: string; empty: string }[] = [
  { status: "DRAFT", title: "Rascunhos", empty: "Nenhum rascunho." },
  { status: "PUBLISHED", title: "Publicados", empty: "Nenhum formulário publicado ainda." },
  { status: "ARCHIVED", title: "Arquivados", empty: "Nada arquivado." },
];

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export default async function FormulariosPage() {
  const staff = await requireStaff();
  const forms = await db.form.findMany({
    where: staff.role === "ADMIN" ? {} : { createdById: staff.id },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { questions: true, assignments: true } }, createdBy: { select: { name: true, email: true } } },
  });
  const completed = await db.formAssignment.groupBy({
    by: ["formId"],
    where: { status: "COMPLETED", formId: { in: forms.map((f) => f.id) } },
    _count: { _all: true },
  });
  const responses = new Map(completed.map((c) => [c.formId, c._count._all]));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-mono">{staff.role === "ADMIN" ? "Todos os formulários" : "Seus formulários"}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Formulários</h1>
        </div>
        <Link href="/treinador/formularios/novo" className="glow flex items-center gap-2 rounded-full bg-orange px-5 py-3 font-mono text-xs tracking-[0.14em] text-black uppercase">
          <Plus className="size-4" /> Novo formulário
        </Link>
      </div>

      {SECTIONS.map(({ status, title, empty }) => {
        const items = forms.filter((f) => f.status === status);
        return (
          <section key={status} className="flex flex-col gap-3">
            <h2 className="label-mono">
              {title} · {items.length}
            </h2>
            {items.length === 0 ? (
              <GlassCard className="text-sm text-chumbo-100/70">{empty}</GlassCard>
            ) : (
              items.map((f) => (
                <GlassCard key={f.id} className="flex flex-wrap items-center justify-between gap-4" glow={status === "PUBLISHED"}>
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-medium">{f.title}</h3>
                    <p className="text-sm text-chumbo-100/60">
                      {f._count.questions} {f._count.questions === 1 ? "pergunta" : "perguntas"} · {f._count.assignments} {f._count.assignments === 1 ? "aluno" : "alunos"} · {responses.get(f.id) ?? 0}{" "}
                      {(responses.get(f.id) ?? 0) === 1 ? "resposta" : "respostas"} · atualizado {dateFmt.format(f.updatedAt)}
                      {staff.role === "ADMIN" && ` · ${f.createdBy.name ?? f.createdBy.email}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {status !== "DRAFT" && (
                      <Link href={`/treinador/formularios/${f.id}/respostas`} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs hover:border-white/30">
                        <Eye className="size-3.5" /> Ver
                      </Link>
                    )}
                    {status !== "ARCHIVED" && (
                      <Link href={`/treinador/formularios/${f.id}/editar`} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs hover:border-white/30">
                        <Pencil className="size-3.5" /> Editar
                      </Link>
                    )}
                    {status !== "ARCHIVED" && <ArchiveFormButton formId={f.id} title={f.title} />}
                  </div>
                </GlassCard>
              ))
            )}
          </section>
        );
      })}
    </>
  );
}
