"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { type ConfirmMealPhotoInput, confirmMealPhotoSchema, sumMealItems } from "@/lib/meal-photo";
import { deleteObject } from "@/lib/storage";
import type { ActionResult } from "@/lib/validations";

function refresh() {
  revalidatePath("/aluno/dieta");
  revalidatePath("/aluno");
}

/** Salva a revisão do aluno: recalcula os totais a partir dos itens editados e marca como confirmada. */
export async function confirmMealPhoto(id: string, input: ConfirmMealPhotoInput): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = confirmMealPhotoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  const photo = await db.mealPhoto.findUnique({ where: { id }, select: { userId: true, confirmedAt: true } });
  if (!photo || photo.userId !== user.id) return { ok: false, error: "Refeição não encontrada" };

  const { items, mealSlot, notes } = parsed.data;
  await db.mealPhoto.update({
    where: { id },
    data: { items, mealSlot, notes: notes || null, ...sumMealItems(items), confirmedAt: photo.confirmedAt ?? new Date() },
  });
  refresh();
  return { ok: true };
}

/** Apaga a refeição por foto (registro e arquivo no bucket). */
export async function discardMealPhoto(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const photo = await db.mealPhoto.findUnique({ where: { id }, select: { userId: true, photoKey: true } });
  if (!photo || photo.userId !== user.id) return { ok: false, error: "Refeição não encontrada" };

  await db.mealPhoto.delete({ where: { id } });
  await deleteObject(photo.photoKey).catch((e) => console.error("Falha ao apagar foto da refeição", e));
  refresh();
  return { ok: true };
}
