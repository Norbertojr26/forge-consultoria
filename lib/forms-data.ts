import "server-only";
import type { User } from "@prisma/client";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { fileKeyOf, type QuestionDTO, toQuestionDTO } from "@/lib/forms";
import { trySignedReadUrl } from "@/lib/storage";

/** Marca como EXPIRED as atribuições PENDING cujo prazo passou (sem cron: roda ao abrir as telas). */
export async function expireOverdueAssignments(where: { assignedToId?: string; formId?: string } = {}) {
  await db.formAssignment.updateMany({
    where: { ...where, status: "PENDING", dueDate: { lt: new Date() } },
    data: { status: "EXPIRED" },
  });
}

/** Formulários pendentes (e ainda dentro do prazo) do aluno: alimenta o dot da navegação. */
export function pendingFormsCount(userId: string) {
  return db.formAssignment.count({
    where: {
      assignedToId: userId,
      status: "PENDING",
      form: { status: "PUBLISHED" },
      OR: [{ dueDate: null }, { dueDate: { gte: new Date() } }],
    },
  });
}

/** Respostas recebidas nos últimos 7 dias (dot do treinador). */
export function recentFormResponsesCount(staff: Pick<User, "id" | "role">) {
  return db.formResponse.count({
    where: {
      submittedAt: { gte: new Date(Date.now() - 7 * 86_400_000) },
      ...(staff.role === "ADMIN" ? {} : { assignment: { form: { createdById: staff.id } } }),
    },
  });
}

/** Formulário que o staff pode gerenciar (admin: todos; treinador: os próprios) ou 404. */
export async function getManagedForm(id: string, staff: Pick<User, "id" | "role">) {
  const form = await db.form.findUnique({
    where: { id },
    include: { questions: { orderBy: { order: "asc" } }, _count: { select: { assignments: true } } },
  });
  if (!form || (staff.role !== "ADMIN" && form.createdById !== staff.id)) notFound();
  return { ...form, questions: form.questions.map(toQuestionDTO) };
}

export type AnswerView = {
  question: QuestionDTO;
  value: unknown;
  /** URL assinada quando a resposta é uma foto. */
  fileUrl: string | null;
};

/** Pareia perguntas e respostas (na ordem do formulário) e assina as URLs das fotos. */
export async function buildAnswerViews(questions: QuestionDTO[], answers: { questionId: string; value: unknown }[]): Promise<AnswerView[]> {
  const byQuestion = new Map(answers.map((a) => [a.questionId, a.value]));
  return Promise.all(
    questions.map(async (question) => {
      const value = byQuestion.get(question.id) ?? null;
      const key = question.type === "FILE_UPLOAD" ? fileKeyOf(value) : null;
      return { question, value, fileUrl: key ? await trySignedReadUrl(key) : null };
    }),
  );
}
