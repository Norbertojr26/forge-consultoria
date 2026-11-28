import "server-only";
import { z } from "zod";
import type { MealPhotoItem } from "@/lib/meal-photo";

/**
 * Análise de foto de refeição via OpenRouter (modelo de visão).
 * Variáveis: OPENROUTER_API_KEY, OPENROUTER_VISION_MODEL (padrão google/gemini-2.5-flash),
 * OPENROUTER_VISION_FALLBACK_MODEL (padrão anthropic/claude-sonnet-4.6), NEXT_PUBLIC_APP_URL,
 * OPENROUTER_BASE_URL (opcional, usada em testes).
 */
const DEFAULT_MODEL = "google/gemini-2.5-flash";
const DEFAULT_FALLBACK_MODEL = "anthropic/claude-sonnet-4.6";
export const MIN_CONFIDENCE = 0.6;

export class VisionError extends Error {}

export type MealAnalysis = {
  items: MealPhotoItem[];
  confidence: number;
  notes: string | null;
  /** false quando o modelo não identificou nenhum alimento (ex.: foto não é refeição) */
  isMeal: boolean;
  model: string;
  /** JSON bruto devolvido pelo modelo */
  raw: unknown;
};

export const VISION_SYSTEM_PROMPT = `Você é um nutricionista analisando uma foto de refeição brasileira. Identifique
cada alimento visível, estime o peso em gramas (seja conservador quando houver
dúvida), e calcule kcal + macros usando valores da TACO (tabela brasileira de
composição de alimentos). Devolva APENAS JSON válido no formato:

{
  "pratos": [
    {"food": "Arroz branco cozido", "grams": 150, "kcal": 195, "protein": 4, "carbs": 42, "fat": 0.5}
  ],
  "confidence": 0.85,
  "notes": "opcional, observações rápidas sobre qualidade da foto"
}

Confidence 0-1 indica sua certeza na identificação. Baixe pra <0.6 se:
imagem embaçada, ângulo ruim, molho cobrindo, mais de 5 alimentos
sobrepostos, ou se não conseguir estimar porção com segurança.
Nunca invente alimento que você não vê. Se a foto não é uma refeição, devolva
{"pratos":[], "confidence":0, "notes":"foto não é refeição"}.`;

const num = z.coerce.number().finite();
const responseSchema = z.object({
  pratos: z.array(
    z.object({
      food: z.string().trim().min(1).max(120),
      grams: num.min(0).max(5000),
      kcal: num.min(0).max(5000),
      protein: num.min(0).max(1000),
      carbs: num.min(0).max(1000),
      fat: num.min(0).max(1000),
    }),
  ),
  confidence: num.min(0).max(1),
  notes: z.string().nullish(),
});

/** Extrai o JSON da resposta (tolera cercas ```json e texto em volta). */
export function parseMealJson(text: string): z.infer<typeof responseSchema> | null {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = responseSchema.safeParse(JSON.parse(cleaned.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function callModel(model: string, imageUrl: string): Promise<MealAnalysis> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new VisionError("Análise por foto não configurada (defina OPENROUTER_API_KEY)");
  const base = process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  const send = (jsonMode: boolean) =>
    fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "",
        "X-Title": "FORGE Consultoria",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        ...(jsonMode && { response_format: { type: "json_object" } }),
        messages: [
          { role: "system", content: VISION_SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: "Analise esta refeição e responda somente com o JSON." },
              { type: "image_url", image_url: { url: imageUrl } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });

  let res = await send(true);
  // Modelo/provedor sem suporte a response_format: tenta de novo sem ele
  if (res.status === 400) res = await send(false);
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("OpenRouter (visão) erro", model, res.status, detail.slice(0, 500));
    throw new VisionError(
      res.status === 401 ? "Chave do OpenRouter inválida" : res.status === 402 ? "Sem créditos no OpenRouter" : `OpenRouter respondeu ${res.status}`,
    );
  }

  const json = (await res.json()) as { choices?: { message?: { content?: string | { text?: string }[] | null } }[] };
  const content = json.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => p.text ?? "").join("") : "";
  const parsed = parseMealJson(text);
  if (!parsed) throw new VisionError(`Resposta de ${model} não é um JSON válido`);

  return {
    items: parsed.pratos,
    confidence: parsed.confidence,
    notes: parsed.notes?.trim() || null,
    isMeal: parsed.pratos.length > 0,
    model,
    raw: parsed,
  };
}

/**
 * Analisa a foto (data URL base64 ou URL https). Usa o modelo padrão; se o parsing falhar
 * ou a confiança ficar abaixo de 0,6, tenta o modelo de fallback e devolve o melhor resultado.
 */
export async function analyzeMealPhoto(imageBase64OrUrl: string): Promise<MealAnalysis> {
  const imageUrl = /^(data:|https?:)/.test(imageBase64OrUrl) ? imageBase64OrUrl : `data:image/jpeg;base64,${imageBase64OrUrl}`;
  const primaryModel = process.env.OPENROUTER_VISION_MODEL || DEFAULT_MODEL;
  const fallbackModel = process.env.OPENROUTER_VISION_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;

  let primary: MealAnalysis | null = null;
  let primaryError: unknown;
  try {
    primary = await callModel(primaryModel, imageUrl);
    if (primary.confidence >= MIN_CONFIDENCE) return primary;
  } catch (err) {
    primaryError = err;
    console.error("Visão: falha no modelo padrão", primaryModel, err);
  }

  if (fallbackModel === primaryModel) {
    if (primary) return primary;
    throw primaryError;
  }
  try {
    const fallback = await callModel(fallbackModel, imageUrl);
    return primary && primary.confidence > fallback.confidence && primary.isMeal ? primary : fallback;
  } catch (err) {
    console.error("Visão: falha no modelo de fallback", fallbackModel, err);
    if (primary) return primary;
    throw primaryError ?? err;
  }
}
