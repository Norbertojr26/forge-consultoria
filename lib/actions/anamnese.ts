"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireManagedStudent, requireUser } from "@/lib/auth";
import { toAnamnesisData } from "@/lib/anamnese";
import { db } from "@/lib/db";
import type { ActionResult } from "@/lib/validations";
import { type AnamnesisInput, anamnesisSchema } from "@/lib/validations-anamnese";

/**
 * Salva (upsert) a anamnese. Sem `studentId` grava a do próprio aluno e vai para /aluno;
 * com `studentId` é o treinador/admin editando a anamnese de um aluno dele.
 */
export async function saveAnamnesis(input: AnamnesisInput, studentId?: string): Promise<ActionResult> {
  const parsed = anamnesisSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const data = toAnamnesisData(parsed.data);

  const trainerEdit = studentId !== undefined;
  const target = trainerEdit ? (await requireManagedStudent(studentId)).student : await requireUser();

  await db.$transaction([
    db.anamnesis.upsert({ where: { userId: target.id }, create: { ...data, userId: target.id }, update: data }),
    // Edição do treinador não reinicia a data de preenchimento do aluno
    db.user.update({
      where: { id: target.id },
      data: trainerEdit && target.anamnesisFilledAt ? {} : { anamnesisFilledAt: new Date() },
    }),
  ]);

  revalidatePath("/aluno", "layout");
  revalidatePath(`/treinador/alunos/${target.id}`, "layout");
  redirect(trainerEdit ? `/treinador/alunos/${target.id}/anamnese` : "/aluno");
}
