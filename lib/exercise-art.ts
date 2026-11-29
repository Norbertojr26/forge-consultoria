import "server-only";
import type { ExerciseArt, Sex } from "@prisma/client";
import { after } from "next/server";
import { db } from "@/lib/db";
import { MUSCLE_EN } from "@/lib/exercise-style";
import { muscleLabel } from "@/lib/exercises";
import { deleteObject, putObject } from "@/lib/storage";

/**
 * Imagens de referência de exercício geradas on-demand via Replicate (FLUX 1.1 Pro Ultra).
 * Variáveis: REPLICATE_API_TOKEN (obrigatória), EXERCISE_ART_MODEL (padrão: black-forest-labs/flux-1.1-pro-ultra).
 * Catálogo global: uma arte por exercício e sexo (approved=true), compartilhada por todos os alunos.
 */
const DEFAULT_MODEL = "black-forest-labs/flux-1.1-pro-ultra";
const API = "https://api.replicate.com/v1";
const RETRY_DELAYS_MS = [1000, 3000]; // 1ª tentativa + 2 retries
const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 120_000;
const FAILURE_COOLDOWN_MS = 10 * 60_000;
const MAX_PARALLEL_EXERCISES = 3;

export type ExerciseArtResult = { ok: true; art: ExerciseArt } | { ok: false; reason: string };
type Frame = "start" | "end";
type ExerciseForPrompt = { name: string; muscleGroup: string; equipment: string | null; instructions: string | null };

export function exerciseArtConfigured() {
  return Boolean(process.env.REPLICATE_API_TOKEN);
}

export function buildExerciseArtPrompt(ex: ExerciseForPrompt, sex: Sex, frame: Frame) {
  const muscle = MUSCLE_EN[ex.muscleGroup] ?? muscleLabel(ex.muscleGroup);
  const lines = [
    `Technical anatomical illustration of a ${sex === "MALE" ? "male" : "female"} athlete performing "${ex.name}" in the ${frame === "start" ? "starting" : "peak contraction"} position. Equipment: ${ex.equipment || "bodyweight (none)"}. Primary muscle: ${muscle}.`,
    "",
    "Visual style (FORGE Consultoria identity):",
    "- Pure black background (#0a0a0a)",
    "- Athletic silhouette rendered in clean editorial lines",
    "- Active muscle group highlighted with glowing orange accent (#ff5b14)",
    "- Industrial technical-diagram aesthetic, like a premium fitness app",
    "- High contrast, no text, no labels, no typography",
    "- Centered composition, 1:1 aspect ratio",
    "- Cinematic rim lighting from the side",
    "- The athlete pose must be anatomically correct and show the exercise clearly",
  ];
  const notes = ex.instructions?.replace(/\s+/g, " ").trim().slice(0, 400);
  if (notes) lines.push("", `Movement reference (for pose accuracy only, never render as text): ${notes}`);
  return lines.join("\n");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function modelSlug() {
  const slug = process.env.EXERCISE_ART_MODEL || DEFAULT_MODEL;
  if (!/^[\w.-]+\/[\w.-]+$/.test(slug)) throw new Error(`EXERCISE_ART_MODEL inválido: ${slug}`);
  return slug;
}

type Prediction = { status: string; output?: string | string[] | null; error?: string | null; urls?: { get?: string } };

/** Chama o Replicate (Prefer: wait; cai para polling se não terminar a tempo) e devolve a URL da imagem. */
async function predict(prompt: string): Promise<string> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("Geração não configurada (defina REPLICATE_API_TOKEN)");
  const headers = { Authorization: `Token ${token}`, "Content-Type": "application/json" };

  const res = await fetch(`${API}/models/${modelSlug()}/predictions`, {
    method: "POST",
    headers: { ...headers, Prefer: "wait" },
    body: JSON.stringify({ input: { prompt, aspect_ratio: "1:1", output_format: "jpg", safety_tolerance: 5 } }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`Replicate respondeu ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
  let pred = (await res.json()) as Prediction;

  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (pred.status === "starting" || pred.status === "processing") {
    if (!pred.urls?.get || Date.now() > deadline) throw new Error("Replicate: tempo esgotado aguardando a imagem");
    await sleep(POLL_INTERVAL_MS);
    const poll = await fetch(pred.urls.get, { headers, signal: AbortSignal.timeout(30_000) });
    if (!poll.ok) throw new Error(`Replicate (status) respondeu ${poll.status}`);
    pred = (await poll.json()) as Prediction;
  }
  if (pred.status !== "succeeded") throw new Error(`Replicate: ${pred.status}${pred.error ? ` — ${pred.error}` : ""}`);
  const url = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  if (!url) throw new Error("Replicate não retornou imagem");
  return url;
}

async function download(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Download da imagem falhou (${res.status})`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length === 0) throw new Error("Imagem vazia");
  return bytes;
}

async function withRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= RETRY_DELAYS_MS.length) throw err;
      console.warn(`exercise-art: ${label} falhou (tentativa ${attempt + 1}), repetindo`, err instanceof Error ? err.message : err);
      await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
}

const artKey = (exerciseId: string, sex: Sex, frame: Frame) => `exercise-art/${exerciseId}/${sex}/${frame}.jpg`;

async function generateFrame(ex: ExerciseForPrompt & { id: string }, sex: Sex, frame: Frame) {
  return withRetry(`${ex.name}/${sex}/${frame}`, async () => {
    const bytes = await download(await predict(buildExerciseArtPrompt(ex, sex, frame)));
    const key = artKey(ex.id, sex, frame);
    await putObject(key, bytes, "image/jpeg");
    return key;
  });
}

/**
 * Gera a posição inicial e a final (em paralelo) e grava como arte aprovada do exercício/sexo,
 * substituindo a anterior. Nunca lança: erros são logados e voltam em { ok: false, reason }.
 */
export async function generateExerciseArt(exerciseId: string, sex: Sex): Promise<ExerciseArtResult> {
  // DISABLED — see ExerciseVideoPlayer, prefer videoUrl over AI art. Replicate não é mais chamado.
  void exerciseId;
  void sex;
  return { ok: false, reason: "disabled" };
}

/* Implementação original (Replicate), mantida para reativação futura com outro modelo:
async function generateExerciseArtOriginal(exerciseId: string, sex: Sex): Promise<ExerciseArtResult> {
  try {
    const ex = await db.exercise.findUnique({
      where: { id: exerciseId },
      select: { id: true, name: true, muscleGroup: true, equipment: true, instructions: true },
    });
    if (!ex) return { ok: false, reason: "Exercício não encontrado" };

    const [start, end] = await Promise.allSettled([generateFrame(ex, sex, "start"), generateFrame(ex, sex, "end")]);
    if (start.status === "rejected" || end.status === "rejected") {
      const failed = start.status === "rejected" ? start : end;
      throw (failed as PromiseRejectedResult).reason;
    }

    const where = { exerciseId_sex_approved: { exerciseId, sex, approved: true } };
    const old = await db.exerciseArt.findUnique({ where });
    const art = await db.exerciseArt.upsert({
      where,
      create: { exerciseId, sex, approved: true, startKey: start.value, endKey: end.value },
      update: { startKey: start.value, endKey: end.value },
    });
    // Arte antiga de outro fluxo (chaves diferentes) vira lixo no bucket
    for (const k of [old?.startKey, old?.endKey]) {
      if (k && k !== start.value && k !== end.value) await deleteObject(k).catch(() => {});
    }
    return { ok: true, art };
  } catch (err) {
    console.error(`exercise-art: falha ao gerar ${exerciseId}/${sex}`, err);
    return { ok: false, reason: err instanceof Error ? err.message : "Falha ao gerar a imagem" };
  }
}
*/

// ─── Fila em background ───────────────────────────────────

// Em memória (por instância): evita disparar a mesma geração várias vezes em renders/publicações seguidas.
const pending = new Set<string>();
const failedAt = new Map<string, number>();
const jobKey = (exerciseId: string, sex: Sex) => `${exerciseId}:${sex}`;

/**
 * Enfileira (via after(), sem bloquear a resposta) a geração das artes que ainda não existem.
 * Só gera quando não há arte aprovada para o exercício/sexo. Seguro de chamar em qualquer request.
 */
export async function queueMissingExerciseArt(exerciseIds: string[], sex: Sex | null | undefined) {
  if (!sex || !exerciseArtConfigured()) return;
  try {
    const ids = [...new Set(exerciseIds)];
    if (ids.length === 0) return;
    const existing = await db.exerciseArt.findMany({
      where: { exerciseId: { in: ids }, sex, approved: true },
      select: { exerciseId: true },
    });
    const have = new Set(existing.map((a) => a.exerciseId));
    const now = Date.now();
    const todo = ids.filter((id) => {
      const k = jobKey(id, sex);
      return !have.has(id) && !pending.has(k) && now - (failedAt.get(k) ?? 0) > FAILURE_COOLDOWN_MS;
    });
    if (todo.length === 0) return;
    after(async () => {
      const queue = [...todo];
      const worker = async () => {
        for (let id = queue.shift(); id; id = queue.shift()) {
          const k = jobKey(id, sex);
          try {
            const r = await generateExerciseArt(id, sex);
            if (!r.ok) failedAt.set(k, Date.now());
          } finally {
            pending.delete(k);
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL_EXERCISES, queue.length) }, worker));
    });
    todo.forEach((id) => pending.add(jobKey(id, sex)));
  } catch (err) {
    console.error("exercise-art: falha ao enfileirar geração", err);
  }
}
