import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_MEAL_PHOTO_BYTES, sniffImage, sumMealItems } from "@/lib/meal-photo";
import { deleteObject, putObject } from "@/lib/storage";
import { analyzeMealPhoto, VisionError } from "@/lib/vision";
import { todaySP } from "@/lib/week";

export const runtime = "nodejs";
export const maxDuration = 90;

const SLOTS = new Set(["cafe", "almoco", "lanche", "jantar", "ceia", "outro"]);
const fail = (error: string, status: number, code?: string) => NextResponse.json({ error, code }, { status });

export async function POST(req: Request) {
  const user = await requireUser();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Envio inválido", 400);
  }

  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return fail("Envie uma foto da refeição", 400);
  if (photo.size > MAX_MEAL_PHOTO_BYTES) return fail("Foto acima de 10 MB", 413);
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return fail("Formato não suportado (use JPG, PNG ou WEBP)", 415);

  const slotRaw = String(form.get("mealSlot") ?? "");
  const mealSlot = SLOTS.has(slotRaw) ? slotRaw : null;
  const notes = String(form.get("notes") ?? "").trim().slice(0, 300) || null;

  const photoKey = `meals/${user.id}/${randomUUID()}.${kind.ext}`;
  try {
    await putObject(photoKey, bytes, kind.type);
  } catch (err) {
    console.error("Falha no upload da foto da refeição", err);
    return fail("Não foi possível salvar a foto. Tente de novo.", 502);
  }

  const cleanup = () => deleteObject(photoKey).catch((e) => console.error("Falha ao limpar foto órfã", e));

  let analysis;
  try {
    analysis = await analyzeMealPhoto(`data:${kind.type};base64,${Buffer.from(bytes).toString("base64")}`);
  } catch (err) {
    await cleanup();
    console.error("Falha na análise da refeição", err);
    return fail(err instanceof VisionError ? "A IA não conseguiu analisar a foto agora. Tente de novo em instantes." : "Erro ao analisar a foto", 502, "analysis_failed");
  }

  if (!analysis.isMeal) {
    await cleanup();
    return fail("Não identificamos uma refeição nessa foto. Tente de novo com o prato bem visível.", 422, "not_meal");
  }

  const items = analysis.items;
  const totals = sumMealItems(items);
  const saved = await db.mealPhoto.create({
    data: {
      userId: user.id,
      date: todaySP(),
      photoKey,
      aiModel: analysis.model,
      aiRaw: analysis.raw as object,
      aiConfidence: analysis.confidence,
      items,
      ...totals,
      mealSlot,
      notes,
      confirmedAt: null,
    },
  });

  return NextResponse.json({
    id: saved.id,
    photoKey,
    items,
    totals: { kcal: totals.totalKcal, protein: totals.totalProteinG, carbs: totals.totalCarbsG, fat: totals.totalFatG },
    confidence: analysis.confidence,
    notes: analysis.notes,
  });
}
