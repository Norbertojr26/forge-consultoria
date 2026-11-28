import type { Anamnesis, Prisma } from "@prisma/client";
import type { AnamnesisInput } from "@/lib/validations-anamnese";

const num = (s: string) => Number(s.trim().replace(",", "."));
const opt = (s: string) => (s.trim() === "" ? null : s.trim());
const optNum = (s: string) => (s.trim() === "" ? null : num(s));

/** Valores do formulário -> colunas do banco. */
export function toAnamnesisData(v: AnamnesisInput): Omit<Prisma.AnamnesisUncheckedCreateInput, "userId"> {
  return {
    goalDetail: v.goalDetail,
    currentWeightKg: num(v.currentWeightKg),
    targetWeightKg: optNum(v.targetWeightKg),
    trainingExperience: v.trainingExperience,
    monthsTraining: optNum(v.monthsTraining),
    availableDaysPerWeek: Number(v.availableDaysPerWeek),
    trainingLocation: v.trainingLocation,
    injuries: opt(v.injuries),
    surgeries: opt(v.surgeries),
    chronicConditions: opt(v.chronicConditions),
    medications: opt(v.medications),
    currentSupplements: opt(v.currentSupplements),
    dietaryRestrictions: opt(v.dietaryRestrictions),
    averageSleepHours: optNum(v.averageSleepHours),
    workType: opt(v.workType),
    workSchedule: opt(v.workSchedule),
    stressLevel: optNum(v.stressLevel),
    alcoholUse: opt(v.alcoholUse),
    smokes: v.smokes === "sim",
    previousErgogenicUse: opt(v.previousErgogenicUse),
  };
}

/** Anamnese do banco -> valores iniciais do formulário. */
export function toAnamnesisForm(a: Anamnesis | null): AnamnesisInput | undefined {
  if (!a) return undefined;
  const s = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
  return {
    goalDetail: a.goalDetail,
    currentWeightKg: s(a.currentWeightKg),
    targetWeightKg: s(a.targetWeightKg),
    trainingExperience: a.trainingExperience,
    monthsTraining: s(a.monthsTraining),
    availableDaysPerWeek: String(a.availableDaysPerWeek),
    trainingLocation: a.trainingLocation,
    injuries: a.injuries ?? "",
    surgeries: a.surgeries ?? "",
    chronicConditions: a.chronicConditions ?? "",
    medications: a.medications ?? "",
    currentSupplements: a.currentSupplements ?? "",
    dietaryRestrictions: a.dietaryRestrictions ?? "",
    averageSleepHours: s(a.averageSleepHours),
    workType: a.workType ?? "",
    workSchedule: a.workSchedule ?? "",
    stressLevel: s(a.stressLevel),
    alcoholUse: a.alcoholUse ?? "",
    smokes: a.smokes ? "sim" : "nao",
    previousErgogenicUse: a.previousErgogenicUse ?? "",
  };
}
