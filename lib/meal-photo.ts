import { z } from "zod";

/** Tipos e helpers compartilhados (servidor e cliente) da Foto IA de refeição. */

export const MEAL_SLOTS = [
  { value: "cafe", label: "Café da manhã" },
  { value: "almoco", label: "Almoço" },
  { value: "lanche", label: "Lanche" },
  { value: "jantar", label: "Jantar" },
  { value: "ceia", label: "Ceia" },
  { value: "outro", label: "Outro" },
] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number]["value"];
export const mealSlotLabel = (v: string | null | undefined) => MEAL_SLOTS.find((s) => s.value === v)?.label ?? null;

export const MAX_MEAL_PHOTO_BYTES = 10 * 1024 * 1024;

export const mealPhotoItemSchema = z.object({
  food: z.string().trim().min(1, "Informe o nome do alimento").max(80),
  grams: z.coerce.number().min(0).max(5000),
  kcal: z.coerce.number().min(0).max(5000),
  protein: z.coerce.number().min(0).max(1000),
  carbs: z.coerce.number().min(0).max(1000),
  fat: z.coerce.number().min(0).max(1000),
});
export type MealPhotoItem = z.infer<typeof mealPhotoItemSchema>;

export const confirmMealPhotoSchema = z.object({
  items: z.array(mealPhotoItemSchema).min(1, "Adicione ao menos um alimento").max(30),
  mealSlot: z.enum(["cafe", "almoco", "lanche", "jantar", "ceia", "outro"]).nullable(),
  notes: z.string().trim().max(300).nullable(),
});
export type ConfirmMealPhotoInput = z.infer<typeof confirmMealPhotoSchema>;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Totais dos pratos (kcal inteiro, macros com 1 casa). */
export function sumMealItems(items: Pick<MealPhotoItem, "kcal" | "protein" | "carbs" | "fat">[]) {
  const t = items.reduce(
    (a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return { totalKcal: Math.round(t.kcal), totalProteinG: round1(t.protein), totalCarbsG: round1(t.carbs), totalFatG: round1(t.fat) };
}

/** Lê o JSON `items` do banco com tolerância (itens inválidos são descartados). */
export function parseStoredItems(json: unknown): MealPhotoItem[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((i) => {
    const r = mealPhotoItemSchema.safeParse(i);
    return r.success ? [r.data] : [];
  });
}

/** Confere a assinatura do arquivo em vez de confiar no Content-Type do cliente. */
export function sniffImage(bytes: Uint8Array): { ext: string; type: string } | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { ext: "png", type: "image/png" };
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ext: "webp", type: "image/webp" };
  return null;
}
