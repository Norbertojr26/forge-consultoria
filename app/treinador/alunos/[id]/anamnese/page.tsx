import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { CardLabel, GlassCard } from "@/components/app/glass-card";
import { requireManagedStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { ALCOHOL_USE, EXPERIENCES, LOCATIONS, labelOf, WORK_TYPES } from "@/lib/validations-anamnese";

export const metadata = { title: "Anamnese · FORGE" };

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const empty = children == null || children === "";
  return (
    <div>
      <dt className="label-mono">{label}</dt>
      <dd className={empty ? "mt-1 text-sm text-chumbo-100/40" : "mt-1 text-sm whitespace-pre-wrap"}>{empty ? "—" : children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <GlassCard>
      <CardLabel className="text-orange">{title}</CardLabel>
      <dl className="mt-4 grid gap-5 sm:grid-cols-2">{children}</dl>
    </GlassCard>
  );
}

const kg = (n: number | null) => (n == null ? null : `${n.toLocaleString("pt-BR")} kg`);

export default async function AnamneseAluno({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { student } = await requireManagedStudent(id);
  const a = await db.anamnesis.findUnique({ where: { userId: id } });

  return (
    <>
      <Link href={`/treinador/alunos/${id}`} className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
        <ArrowLeft className="size-4" /> {student.name ?? student.email}
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-mono">{a ? `Atualizada em ${dateFmt.format(a.updatedAt)}` : "Anamnese"}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Anamnese · {student.name ?? student.email}</h1>
        </div>
        <Link
          href={`/treinador/alunos/${id}/anamnese/editar`}
          className="flex items-center gap-2 rounded-full border border-orange/50 px-5 py-3 font-mono text-xs uppercase tracking-[0.14em] text-orange hover:bg-orange/10"
        >
          <Pencil className="size-4" /> Editar
        </Link>
      </div>

      {!a ? (
        <GlassCard className="text-sm text-chumbo-100/70">O aluno ainda não preencheu a anamnese.</GlassCard>
      ) : (
        <div className="grid max-w-4xl gap-4">
          <Section title="Objetivos">
            <Field label="Objetivo">{a.goalDetail}</Field>
            <Field label="Peso atual">{kg(a.currentWeightKg)}</Field>
            <Field label="Peso-alvo">{kg(a.targetWeightKg)}</Field>
          </Section>
          <Section title="Treino">
            <Field label="Experiência">{labelOf(EXPERIENCES, a.trainingExperience)}</Field>
            <Field label="Tempo de treino">{a.monthsTraining != null ? `${a.monthsTraining} meses` : null}</Field>
            <Field label="Dias disponíveis por semana">{a.availableDaysPerWeek}</Field>
            <Field label="Local de treino">{labelOf(LOCATIONS, a.trainingLocation)}</Field>
          </Section>
          <Section title="Saúde">
            <Field label="Lesões">{a.injuries}</Field>
            <Field label="Cirurgias">{a.surgeries}</Field>
            <Field label="Condições crônicas">{a.chronicConditions}</Field>
            <Field label="Medicamentos">{a.medications}</Field>
            <Field label="Suplementos atuais">{a.currentSupplements}</Field>
            <Field label="Restrições alimentares">{a.dietaryRestrictions}</Field>
          </Section>
          <Section title="Lifestyle">
            <Field label="Sono médio">{a.averageSleepHours != null ? `${a.averageSleepHours.toLocaleString("pt-BR")} h` : null}</Field>
            <Field label="Tipo de trabalho">{labelOf(WORK_TYPES, a.workType)}</Field>
            <Field label="Rotina de trabalho">{a.workSchedule}</Field>
            <Field label="Estresse (1-5)">{a.stressLevel}</Field>
            <Field label="Álcool">{labelOf(ALCOHOL_USE, a.alcoholUse)}</Field>
            <Field label="Fumante">{a.smokes ? "Sim" : "Não"}</Field>
            <div className="sm:col-span-2">
              <Field label="Uso prévio de ergogênicos">{a.previousErgogenicUse}</Field>
            </div>
          </Section>
        </div>
      )}
    </>
  );
}
