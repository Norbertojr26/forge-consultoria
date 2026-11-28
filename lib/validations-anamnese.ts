import { z } from "zod";

export const GOAL_DETAILS = ["Hipertrofia", "Cutting", "Recomposição", "Competição", "Performance", "Saúde geral", "Outro"] as const;

export const EXPERIENCES = [
  { value: "iniciante", label: "Iniciante" },
  { value: "intermediario", label: "Intermediário" },
  { value: "avancado", label: "Avançado" },
] as const;

export const LOCATIONS = [
  { value: "academia_completa", label: "Academia completa" },
  { value: "home_gym", label: "Home gym" },
  { value: "ar_livre", label: "Ar livre" },
] as const;

export const WORK_TYPES = [
  { value: "sedentario", label: "Sedentário" },
  { value: "ativo", label: "Ativo" },
  { value: "misto", label: "Misto" },
] as const;

export const ALCOHOL_USE = [
  { value: "nunca", label: "Nunca" },
  { value: "social", label: "Social" },
  { value: "frequente", label: "Frequente" },
] as const;

export const DAYS_PER_WEEK = [3, 4, 5, 6] as const;

export const labelOf = (list: readonly { value: string; label: string }[], value: string | null | undefined) =>
  list.find((i) => i.value === value)?.label ?? null;

const dec = (s: string) => Number(s.trim().replace(",", "."));
const oneOf = (values: readonly string[], msg: string) => z.string().refine((s) => values.includes(s), msg);
const optionalOneOf = (values: readonly string[], msg: string) => z.string().refine((s) => s === "" || values.includes(s), msg);
const optionalNumber = (min: number, max: number, msg: string) =>
  z.string().trim().refine((s) => s === "" || (/^\d{1,3}([.,]\d{1,2})?$/.test(s) && dec(s) >= min && dec(s) <= max), msg);
const text = z.string().trim().max(1000, "Máximo de 1000 caracteres");

/** Valores do formulário (tudo string, no padrão dos demais forms do app). */
export const anamnesisSchema = z.object({
  goalDetail: oneOf(GOAL_DETAILS, "Escolha o objetivo"),
  currentWeightKg: z
    .string()
    .trim()
    .refine((s) => /^\d{2,3}([.,]\d{1,2})?$/.test(s) && dec(s) >= 30 && dec(s) <= 300, "Informe o peso entre 30 e 300 kg"),
  targetWeightKg: optionalNumber(30, 300, "Entre 30 e 300 kg"),
  trainingExperience: oneOf(EXPERIENCES.map((e) => e.value), "Escolha a experiência"),
  monthsTraining: z.string().trim().refine((s) => s === "" || (/^\d{1,3}$/.test(s) && Number(s) <= 600), "Entre 0 e 600 meses"),
  availableDaysPerWeek: oneOf(DAYS_PER_WEEK.map(String), "Escolha de 3 a 6 dias"),
  trainingLocation: oneOf(LOCATIONS.map((l) => l.value), "Escolha o local"),
  injuries: text,
  surgeries: text,
  chronicConditions: text,
  medications: text,
  currentSupplements: text,
  dietaryRestrictions: text,
  averageSleepHours: optionalNumber(1, 14, "Entre 1 e 14 horas"),
  workType: optionalOneOf(WORK_TYPES.map((w) => w.value), "Opção inválida"),
  workSchedule: z.string().trim().max(120, "Máximo de 120 caracteres"),
  stressLevel: optionalOneOf(["1", "2", "3", "4", "5"], "Escolha de 1 a 5"),
  alcoholUse: optionalOneOf(ALCOHOL_USE.map((a) => a.value), "Opção inválida"),
  smokes: z.enum(["sim", "nao"]),
  previousErgogenicUse: text,
});
export type AnamnesisInput = z.infer<typeof anamnesisSchema>;

export const inviteSchema = z.object({
  name: z.string().trim().max(80, "Máximo de 80 caracteres"),
  email: z.string().trim().toLowerCase().email("E-mail inválido").max(254),
});
export type InviteInput = z.infer<typeof inviteSchema>;
