"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireStaff, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  type AnswerValue,
  type DataResult,
  dedupeOptionValues,
  fileKeyOf,
  formInputSchema,
  formUpdateSchema,
  formUploadPrefix,
  isChoiceType,
  normalizeOptions,
  normalizeValidations,
  type QuestionCreateInput,
  type QuestionDTO,
  questionCreateSchema,
  questionIssue,
  type QuestionType,
  type QuestionUpdateInput,
  questionUpdateSchema,
  toQuestionDTO,
  validateAnswer,
} from "@/lib/forms";

/**
 * Ações do construtor de formulários.
 * Gestão (criar, editar, publicar, atribuir): treinador/admin; treinador só mexe nos formulários que criou.
 * Aluno só responde atribuições dele (submitFormResponse).
 */

class ActionError extends Error {}

async function guard<T>(fn: () => Promise<T>): Promise<DataResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof ActionError) return { ok: false, error: err.message };
    // notFound()/redirect() do Next são lançados como erro e precisam seguir adiante
    if (err && typeof err === "object" && "digest" in err) throw err;
    console.error("Falha em ação de formulário", err);
    return { ok: false, error: "Algo deu errado. Tente de novo." };
  }
}

function fail(msg: string): never {
  throw new ActionError(msg);
}

/** Formulário que o usuário logado pode gerenciar (admin: todos; treinador: os próprios). */
async function managedForm(formId: string) {
  const staff = await requireStaff();
  const form = await db.form.findUnique({ where: { id: formId } });
  if (!form || (staff.role !== "ADMIN" && form.createdById !== staff.id)) return fail("Formulário não encontrado");
  return { staff, form };
}

function editable(status: string) {
  if (status === "ARCHIVED") fail("Formulário arquivado não pode ser editado");
}

const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Dados inválidos";

function revalidateForms(formId?: string) {
  revalidatePath("/treinador/formularios");
  if (formId) revalidatePath(`/treinador/formularios/${formId}`, "layout");
}

// ─── Formulário ──────────────────────────────────────────────

export async function createForm(data: { title: string; description?: string | null }) {
  return guard(async () => {
    const staff = await requireStaff();
    const parsed = formInputSchema.safeParse(data);
    if (!parsed.success) return fail(firstIssue(parsed.error));
    const form = await db.form.create({ data: { ...parsed.data, createdById: staff.id } });
    revalidateForms();
    return form;
  });
}

export async function updateForm(id: string, data: { title?: string; description?: string | null }) {
  return guard(async () => {
    const { form } = await managedForm(id);
    editable(form.status);
    const parsed = formUpdateSchema.safeParse(data);
    if (!parsed.success) return fail(firstIssue(parsed.error));
    const updated = await db.form.update({ where: { id }, data: parsed.data });
    revalidateForms(id);
    return updated;
  });
}

export async function publishForm(id: string) {
  return guard(async () => {
    const { form } = await managedForm(id);
    if (form.status === "ARCHIVED") return fail("Formulário arquivado não pode ser publicado");
    const questions = await db.formQuestion.findMany({ where: { formId: id }, orderBy: { order: "asc" } });
    if (questions.length === 0) return fail("Adicione ao menos 1 pergunta antes de publicar");
    for (const [i, q] of questions.map(toQuestionDTO).entries()) {
      const issue = questionIssue(q);
      if (issue) return fail(`Pergunta ${i + 1}: ${issue}`);
    }
    const updated = await db.form.update({ where: { id }, data: { status: "PUBLISHED" } });
    revalidateForms(id);
    return updated;
  });
}

export async function archiveForm(id: string) {
  return guard(async () => {
    await managedForm(id);
    const updated = await db.form.update({ where: { id }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    revalidateForms(id);
    revalidatePath("/aluno/formularios");
    return updated;
  });
}

// ─── Perguntas ───────────────────────────────────────────────

/** Remove campos que não pertencem ao tipo (opções só em escolha, limites só em nota/número). */
function typedJson(type: QuestionType, options: unknown, validations: unknown) {
  return {
    options: isChoiceType(type) ? (dedupeOptionValues(normalizeOptions(options)) as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
    validations:
      type === "RATING" || type === "NUMBER"
        ? (normalizeValidations(type, validations) as Prisma.InputJsonValue)
        : Prisma.JsonNull,
  };
}

export async function addQuestion(formId: string, input: QuestionCreateInput): Promise<DataResult<QuestionDTO>> {
  return guard(async () => {
    const { form } = await managedForm(formId);
    editable(form.status);
    const parsed = questionCreateSchema.safeParse(input);
    if (!parsed.success) return fail(firstIssue(parsed.error));
    const d = parsed.data;
    const issue = questionIssue({ type: d.type, label: d.label, options: d.options, validations: d.validations });
    if (issue) return fail(issue);

    const created = await db.$transaction(async (tx) => {
      const max = await tx.formQuestion.aggregate({ where: { formId }, _max: { order: true } });
      return tx.formQuestion.create({
        data: {
          formId,
          order: (max._max.order ?? -1) + 1,
          type: d.type,
          label: d.label,
          description: d.description,
          placeholder: d.placeholder,
          required: d.required,
          ...typedJson(d.type, d.options, d.validations),
        },
      });
    });
    revalidateForms(formId);
    return toQuestionDTO(created);
  });
}

export async function updateQuestion(id: string, input: QuestionUpdateInput): Promise<DataResult<QuestionDTO>> {
  return guard(async () => {
    const staff = await requireStaff();
    const question = await db.formQuestion.findUnique({ where: { id }, include: { form: true } });
    if (!question || (staff.role !== "ADMIN" && question.form.createdById !== staff.id)) return fail("Pergunta não encontrada");
    editable(question.form.status);

    const parsed = questionUpdateSchema.safeParse(input);
    if (!parsed.success) return fail(firstIssue(parsed.error));
    const d = parsed.data;
    const current = toQuestionDTO(question);
    const issue = questionIssue({
      type: current.type,
      label: d.label ?? current.label,
      options: d.options === undefined ? current.options : (d.options ?? []),
      validations: d.validations === undefined ? current.validations : d.validations,
    });
    if (issue) return fail(issue);

    const touchesJson = d.options !== undefined || d.validations !== undefined;
    const json = touchesJson
      ? typedJson(
          current.type,
          d.options === undefined ? current.options : d.options,
          d.validations === undefined ? current.validations : d.validations,
        )
      : {};
    const updated = await db.formQuestion.update({
      where: { id },
      data: {
        ...(d.label !== undefined && { label: d.label }),
        ...(d.description !== undefined && { description: d.description }),
        ...(d.placeholder !== undefined && { placeholder: d.placeholder }),
        ...(d.required !== undefined && { required: d.required }),
        ...json,
      },
    });
    revalidateForms(question.formId);
    return toQuestionDTO(updated);
  });
}

export async function reorderQuestions(formId: string, orderedIds: string[]) {
  return guard(async () => {
    const { form } = await managedForm(formId);
    editable(form.status);
    const existing = await db.formQuestion.findMany({ where: { formId }, select: { id: true } });
    const same =
      Array.isArray(orderedIds) &&
      orderedIds.length === existing.length &&
      new Set(orderedIds).size === orderedIds.length &&
      orderedIds.every((qid) => existing.some((e) => e.id === qid));
    if (!same) return fail("A lista de perguntas mudou. Recarregue a página.");
    await db.$transaction(orderedIds.map((qid, order) => db.formQuestion.update({ where: { id: qid }, data: { order } })));
    revalidateForms(formId);
    return true as const;
  });
}

export async function deleteQuestion(id: string) {
  return guard(async () => {
    const staff = await requireStaff();
    const question = await db.formQuestion.findUnique({
      where: { id },
      include: { form: true, _count: { select: { answers: true } } },
    });
    if (!question || (staff.role !== "ADMIN" && question.form.createdById !== staff.id)) return fail("Pergunta não encontrada");
    editable(question.form.status);
    if (question._count.answers > 0) return fail("Essa pergunta já tem respostas e não pode ser excluída");
    await db.formQuestion.delete({ where: { id } });
    revalidateForms(question.formId);
    return true as const;
  });
}

// ─── Atribuição ──────────────────────────────────────────────

export async function assignForm(formId: string, studentIds: string[], dueDate?: Date | null) {
  return guard(async () => {
    const { staff, form } = await managedForm(formId);
    if (form.status !== "PUBLISHED") return fail("Publique o formulário antes de atribuir");
    const ids = [...new Set((Array.isArray(studentIds) ? studentIds : []).filter((s) => typeof s === "string"))];
    if (ids.length === 0) return fail("Selecione ao menos um aluno");
    if (ids.length > 500) return fail("Selecione no máximo 500 alunos por vez");

    let due: Date | null = null;
    if (dueDate != null) {
      due = new Date(dueDate);
      if (Number.isNaN(due.getTime())) return fail("Prazo inválido");
      if (due.getTime() <= Date.now()) return fail("O prazo precisa ser no futuro");
    }

    // Treinador só atribui a alunos dele; admin, a qualquer aluno
    const students = await db.user.findMany({
      where: { id: { in: ids }, role: "STUDENT", ...(staff.role === "ADMIN" ? {} : { trainerId: staff.id }) },
      select: { id: true },
    });
    const valid = new Set(students.map((s) => s.id));
    if (valid.size === 0) return fail("Nenhum dos alunos selecionados é seu");

    const existing = await db.formAssignment.findMany({
      where: { formId, assignedToId: { in: [...valid] } },
      select: { id: true, assignedToId: true, status: true },
    });
    const existingByStudent = new Map(existing.map((e) => [e.assignedToId, e]));

    const toCreate = [...valid].filter((s) => !existingByStudent.has(s));
    // Atribuição vencida volta a PENDING com o novo prazo; pendente ou respondida é ignorada
    const toReopen = existing.filter((e) => e.status === "EXPIRED").map((e) => e.id);

    await db.$transaction([
      db.formAssignment.createMany({
        data: toCreate.map((assignedToId) => ({ formId, assignedToId, assignedById: staff.id, dueDate: due })),
        skipDuplicates: true,
      }),
      db.formAssignment.updateMany({
        where: { id: { in: toReopen } },
        data: { status: "PENDING", dueDate: due, sentAt: new Date(), assignedById: staff.id },
      }),
    ]);

    const created = toCreate.length + toReopen.length;
    revalidateForms(formId);
    revalidatePath("/aluno/formularios");
    return { created, skipped: ids.length - created };
  });
}

export async function unassignForm(assignmentId: string) {
  return guard(async () => {
    const staff = await requireStaff();
    const a = await db.formAssignment.findUnique({ where: { id: assignmentId }, include: { form: true } });
    if (!a || (staff.role !== "ADMIN" && a.form.createdById !== staff.id)) return fail("Atribuição não encontrada");
    if (a.status === "COMPLETED") return fail("O aluno já respondeu; não dá para remover a atribuição");
    await db.formAssignment.delete({ where: { id: assignmentId } });
    revalidateForms(a.formId);
    revalidatePath("/aluno/formularios");
    return true as const;
  });
}

// ─── Resposta do aluno ───────────────────────────────────────

export async function submitFormResponse(
  assignmentId: string,
  answers: { questionId: string; value: unknown }[],
  timeSpentSeconds?: number,
) {
  return guard(async () => {
    const user = await requireUser();
    const assignment = await db.formAssignment.findUnique({
      where: { id: assignmentId },
      include: { form: { include: { questions: { orderBy: { order: "asc" } } } } },
    });
    // Aluno só responde atribuições dele (staff também só as próprias, para pré-visualizar não é aqui)
    if (!assignment || assignment.assignedToId !== user.id) return fail("Formulário não encontrado");
    const a = assignment;
    if (a.status === "COMPLETED") return fail("Você já respondeu este formulário");
    if (a.status === "EXPIRED" || (a.dueDate && a.dueDate.getTime() < Date.now())) return fail("O prazo desse formulário já passou");
    if (a.form.status !== "PUBLISHED") return fail("Este formulário não está mais disponível");

    const byQuestion = new Map<string, unknown>();
    for (const ans of Array.isArray(answers) ? answers : []) {
      if (!ans || typeof ans.questionId !== "string") return fail("Resposta inválida");
      if (!a.form.questions.some((q) => q.id === ans.questionId)) return fail("Resposta para uma pergunta que não existe");
      byQuestion.set(ans.questionId, ans.value);
    }

    const prefix = formUploadPrefix(user.id, a.id);
    const rows: { questionId: string; value: AnswerValue }[] = [];
    for (const [i, q] of a.form.questions.map(toQuestionDTO).entries()) {
      const res = validateAnswer(q, byQuestion.get(q.id));
      if (!res.ok) return fail(`Pergunta ${i + 1}: ${res.error}`);
      if (res.value === null) continue;
      if (q.type === "FILE_UPLOAD" && !fileKeyOf(res.value)?.startsWith(prefix)) return fail(`Pergunta ${i + 1}: envie a foto novamente`);
      rows.push({ questionId: q.id, value: res.value });
    }

    const time =
      typeof timeSpentSeconds === "number" && Number.isFinite(timeSpentSeconds)
        ? Math.min(Math.max(Math.round(timeSpentSeconds), 0), 86_400)
        : null;

    try {
      await db.$transaction([
        db.formResponse.create({
          data: {
            assignmentId: a.id,
            timeSpentSeconds: time,
            answers: { create: rows.map((r) => ({ questionId: r.questionId, value: r.value as Prisma.InputJsonValue })) },
          },
        }),
        db.formAssignment.update({ where: { id: a.id }, data: { status: "COMPLETED", completedAt: new Date() } }),
      ]);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return fail("Você já respondeu este formulário");
      throw err;
    }

    revalidatePath("/aluno/formularios");
    revalidatePath(`/treinador/formularios/${a.formId}/respostas`);
    revalidatePath(`/treinador/alunos/${user.id}/formularios`);
    return true as const;
  });
}
