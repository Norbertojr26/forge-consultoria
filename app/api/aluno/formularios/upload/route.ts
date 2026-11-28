import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formUploadPrefix, MAX_FORM_PHOTO_BYTES } from "@/lib/forms";
import { sniffImage } from "@/lib/meal-photo";
import { putObject } from "@/lib/storage";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Upload de foto para uma pergunta FILE_UPLOAD. Só o dono da atribuição, enquanto ela está PENDING.
 * Devolve a chave do objeto no bucket, que o player manda em `submitFormResponse` como `{key}`.
 */
export async function POST(req: Request) {
  const user = await requireUser();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Envio inválido", 400);
  }

  const assignmentId = String(form.get("assignmentId") ?? "");
  const questionId = String(form.get("questionId") ?? "");
  const photo = form.get("photo");
  if (!assignmentId || !questionId) return fail("Envio inválido", 400);
  if (!(photo instanceof File) || photo.size === 0) return fail("Envie uma foto", 400);
  if (photo.size > MAX_FORM_PHOTO_BYTES) return fail("Foto acima de 10 MB", 413);

  const assignment = await db.formAssignment.findUnique({
    where: { id: assignmentId },
    select: {
      assignedToId: true,
      status: true,
      dueDate: true,
      form: { select: { status: true, questions: { where: { id: questionId, type: "FILE_UPLOAD" }, select: { id: true } } } },
    },
  });
  if (!assignment || assignment.assignedToId !== user.id) return fail("Formulário não encontrado", 404);
  if (assignment.status !== "PENDING" || assignment.form.status !== "PUBLISHED") return fail("Este formulário não aceita mais respostas", 409);
  if (assignment.dueDate && assignment.dueDate.getTime() < Date.now()) return fail("O prazo desse formulário já passou", 409);
  if (assignment.form.questions.length === 0) return fail("Pergunta inválida", 400);

  const bytes = new Uint8Array(await photo.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return fail("Formato não suportado (use JPG, PNG ou WEBP)", 415);

  const key = `${formUploadPrefix(user.id, assignmentId)}${questionId}-${randomUUID()}.${kind.ext}`;
  try {
    await putObject(key, bytes, kind.type);
  } catch (err) {
    console.error("Falha no upload da foto do formulário", err);
    return fail("Não foi possível salvar a foto. Tente de novo.", 502);
  }
  return NextResponse.json({ key });
}
