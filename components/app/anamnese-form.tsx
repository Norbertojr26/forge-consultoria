"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { type FieldPath, useForm } from "react-hook-form";
import { toast } from "sonner";
import { GlassCard } from "@/components/app/glass-card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveAnamnesis } from "@/lib/actions/anamnese";
import {
  ALCOHOL_USE,
  type AnamnesisInput,
  anamnesisSchema,
  DAYS_PER_WEEK,
  EXPERIENCES,
  GOAL_DETAILS,
  LOCATIONS,
  WORK_TYPES,
} from "@/lib/validations-anamnese";

const labelClass = "font-mono text-xs tracking-[0.12em] uppercase";

const EMPTY: AnamnesisInput = {
  goalDetail: "",
  currentWeightKg: "",
  targetWeightKg: "",
  trainingExperience: "",
  monthsTraining: "",
  availableDaysPerWeek: "",
  trainingLocation: "",
  injuries: "",
  surgeries: "",
  chronicConditions: "",
  medications: "",
  currentSupplements: "",
  dietaryRestrictions: "",
  averageSleepHours: "",
  workType: "",
  workSchedule: "",
  stressLevel: "",
  alcoholUse: "",
  smokes: "nao",
  previousErgogenicUse: "",
};

type Name = FieldPath<AnamnesisInput>;
type Option = { value: string; label: string };

/** Anamnese em 4 seções. `studentId` = treinador/admin editando a ficha de um aluno. */
export function AnamneseForm({ initial, studentId }: { initial?: AnamnesisInput; studentId?: string }) {
  const [pending, startTransition] = useTransition();
  const form = useForm<AnamnesisInput>({ resolver: zodResolver(anamnesisSchema), defaultValues: initial ?? EMPTY });

  function onSubmit(values: AnamnesisInput) {
    startTransition(async () => {
      // Em caso de sucesso a action redireciona e não retorna.
      const result = await saveAnamnesis(values, studentId);
      if (result && !result.ok) toast.error(result.error);
    });
  }

  function onInvalid() {
    toast.error("Revise os campos destacados.");
  }

  const text = (name: Name, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={labelClass}>{label}</FormLabel>
          <FormControl>
            <Input className="h-11" {...props} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const area = (name: Name, label: string, placeholder?: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="md:col-span-2">
          <FormLabel className={labelClass}>{label}</FormLabel>
          <FormControl>
            <Textarea rows={2} placeholder={placeholder} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const select = (name: Name, label: string, options: readonly Option[]) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={labelClass}>{label}</FormLabel>
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className="h-11 w-full">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const section = (title: string, index: string, children: React.ReactNode) => (
    <GlassCard>
      <h2 className="font-mono text-xs tracking-[0.14em] text-orange uppercase">
        {index} · {title}
      </h2>
      <div className="mt-5 grid gap-6 md:grid-cols-2">{children}</div>
    </GlassCard>
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="grid max-w-3xl gap-5">
        {section(
          "Objetivos",
          "01",
          <>
            {select("goalDetail", "Objetivo principal", GOAL_DETAILS.map((g) => ({ value: g, label: g })))}
            {text("currentWeightKg", "Peso atual (kg)", { inputMode: "decimal", placeholder: "80,5" })}
            {text("targetWeightKg", "Peso-alvo (kg) — opcional", { inputMode: "decimal", placeholder: "75" })}
          </>,
        )}
        {section(
          "Treino",
          "02",
          <>
            {select("trainingExperience", "Experiência", EXPERIENCES)}
            {text("monthsTraining", "Meses de treino — opcional", { inputMode: "numeric", placeholder: "18" })}
            {select("availableDaysPerWeek", "Dias disponíveis por semana", DAYS_PER_WEEK.map((d) => ({ value: String(d), label: `${d} dias` })))}
            {select("trainingLocation", "Local de treino", LOCATIONS)}
          </>,
        )}
        {section(
          "Saúde",
          "03",
          <>
            {area("injuries", "Lesões", "Ex.: tendinite no ombro direito")}
            {area("surgeries", "Cirurgias")}
            {area("chronicConditions", "Condições crônicas", "Hipertensão, diabetes, tireoide…")}
            {area("medications", "Medicamentos em uso")}
            {area("currentSupplements", "Suplementos atuais")}
            {area("dietaryRestrictions", "Restrições alimentares", "Alergias, intolerâncias, vegetarianismo…")}
          </>,
        )}
        {section(
          "Lifestyle",
          "04",
          <>
            {text("averageSleepHours", "Sono médio (h/noite)", { inputMode: "decimal", placeholder: "7" })}
            {select("workType", "Tipo de trabalho", WORK_TYPES)}
            {text("workSchedule", "Rotina de trabalho", { placeholder: "08h-18h, turnos, home office…", maxLength: 120 })}
            {select("stressLevel", "Nível de estresse", [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n}${n === 1 ? " · baixo" : n === 5 ? " · alto" : ""}` })))}
            {select("alcoholUse", "Álcool", ALCOHOL_USE)}
            {select("smokes", "Fumante", [
              { value: "nao", label: "Não" },
              { value: "sim", label: "Sim" },
            ])}
            {area("previousErgogenicUse", "Uso prévio de ergogênicos", "Opcional. Informe o que já usou, para o treinador te orientar com segurança.")}
          </>,
        )}
        <Button type="submit" size="lg" disabled={pending} className="h-12 justify-self-start px-8 font-mono uppercase">
          {pending ? "Salvando…" : "Salvar"}
        </Button>
      </form>
    </Form>
  );
}
