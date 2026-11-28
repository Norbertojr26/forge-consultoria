import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormPlayer } from "@/components/app/forms/form-player";
import { ResponseViewer } from "@/components/app/forms/response-viewer";
import { GlassCard } from "@/components/app/glass-card";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { toQuestionDTO } from "@/lib/forms";
import { buildAnswerViews, expireOverdueAssignments } from "@/lib/forms-data";

export const metadata = { title: "Formulário · FORGE" };

/** `[id]` é o id da atribuição (cada aluno tem a sua), não o do formulário. */
export default async function AlunoFormularioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  await expireOverdueAssignments({ assignedToId: user.id });

  const assignment = await db.formAssignment.findUnique({
    where: { id },
    include: {
      form: { include: { questions: { orderBy: { order: "asc" } } } },
      response: { include: { answers: { select: { questionId: true, value: true } } } },
    },
  });
  if (!assignment || assignment.assignedToId !== user.id || assignment.form.status === "DRAFT") notFound();

  const questions = assignment.form.questions.map(toQuestionDTO);
  const back = (
    <Link href="/aluno/formularios" className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
      <ArrowLeft className="size-4" /> Formulários
    </Link>
  );

  if (assignment.status === "COMPLETED" && assignment.response) {
    const answers = await buildAnswerViews(questions, assignment.response.answers);
    return (
      <>
        {back}
        <div>
          <p className="label-mono">Respondido</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{assignment.form.title}</h1>
        </div>
        <GlassCard className="px-5 py-1">
          <ResponseViewer answers={answers} />
        </GlassCard>
      </>
    );
  }

  const unavailable =
    assignment.status === "EXPIRED"
      ? "O prazo deste formulário já passou. Fale com seu treinador para reabrir."
      : assignment.form.status !== "PUBLISHED"
        ? "Este formulário não está mais disponível."
        : null;
  if (unavailable) {
    return (
      <>
        {back}
        <GlassCard className="text-sm text-chumbo-100/80">{unavailable}</GlassCard>
      </>
    );
  }

  return <FormPlayer assignmentId={assignment.id} title={assignment.form.title} questions={questions} />;
}
