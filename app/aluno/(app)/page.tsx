import { ArrowUpRight, Camera, Dumbbell, Flame, HeartPulse, Moon, Pill, Salad, Scale, StretchHorizontal } from "lucide-react";
import Link from "next/link";
import { DotNumber } from "@/components/app/dot-number";
import { ExerciseImage } from "@/components/app/exercise-image";
import { CardLabel, GlassCard } from "@/components/app/glass-card";
import { PillBars } from "@/components/app/pill-bars";
import { FeedbackCard } from "@/components/aluno/feedback-card";
import { WaterCard } from "@/components/aluno/water-card";
import { Ring } from "@/components/app/ring";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTodayDiet } from "@/lib/diet-data";
import { withImageUrls } from "@/lib/exercise-data";
import { computeMetrics, frequencyLabel } from "@/lib/metrics";
import { formatHours } from "@/lib/routine";
import { pendingFormsCount } from "@/lib/forms-data";
import { getRoutineOverview } from "@/lib/routine-data";
import { goalLabel } from "@/lib/validations";
import { cn } from "@/lib/utils";
import { formatDay, weekOf } from "@/lib/week";

const kg = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const hello = () => {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
};

export default async function HojePage() {
  const user = await requireUser();
  // Semana corrente: weekOf() devolve o domingo à meia-noite UTC; o início real em SP é 03:00 UTC.
  const weekStart = new Date(weekOf().getTime() + 3 * 3_600_000);

  const [checkIns, plan, weekSessions, diet, routine, pendingForms] = await Promise.all([
    db.checkIn.findMany({
      where: { userId: user.id },
      orderBy: { date: "desc" },
      select: { id: true, weekOf: true, date: true, weightKg: true, feedback: true, feedbackAt: true, feedbackSeenAt: true, feedbackBy: { select: { name: true } } },
    }),
    db.workoutPlan.findFirst({
      where: { studentId: user.id, active: true, sentAt: { not: null } },
      include: {
        days: {
          orderBy: { order: "asc" },
          include: {
            items: { orderBy: { order: "asc" }, take: 1, include: { exercise: { select: { id: true, name: true, sourceId: true, imageKey: true } } } },
            _count: { select: { items: true } },
          },
        },
      },
    }),
    db.workoutSession.findMany({
      where: { userId: user.id, finishedAt: { not: null, gte: weekStart } },
      select: { dayId: true, finishedAt: true },
      orderBy: { finishedAt: "desc" },
    }),
    getTodayDiet(user),
    getRoutineOverview(user.id, { nights: 7 }),
    pendingFormsCount(user.id),
  ]);

  const m = computeMetrics(checkIns, new Date(), user.checkInEveryDays);
  const unread = checkIns.find((c) => c.feedback && !c.feedbackSeenAt);
  const firstName = user.name?.split(" ")[0] ?? "atleta";

  // Próximo treino: o dia seguinte ao último feito (em ciclo); sem histórico, o primeiro.
  let nextDay = plan?.days[0];
  if (plan && plan.days.length) {
    const last = await db.workoutSession.findFirst({
      where: { userId: user.id, finishedAt: { not: null }, day: { planId: plan.id } },
      orderBy: { finishedAt: "desc" },
      select: { dayId: true },
    });
    const idx = last ? plan.days.findIndex((d) => d.id === last.dayId) : -1;
    nextDay = plan.days[(idx + 1) % plan.days.length];
  }
  const [cover] = nextDay?.items[0] ? await withImageUrls([nextDay.items[0].exercise], user.sex) : [];
  const weeklyTarget = plan?.days.length ?? 0;
  const weekly = weekSessions.length;
  const weights = [...checkIns].reverse().slice(-7).map((c) => ({ label: formatDay(c.date), value: c.weightKg }));

  return (
    <>
      <div>
        <p className="label-mono">{goalLabel(user.goal) ?? "Seu painel"}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          {hello()}, {firstName}.
        </h1>
      </div>

      {(!user.heightCm || !user.goal || !user.birthDate || !user.sex) && (
        <Link href="/aluno/perfil" className="glass flex items-center justify-between gap-3 rounded-3xl border-orange/30 px-5 py-4 text-sm">
          <span>Complete seu perfil (sexo, altura, nascimento e objetivo) para o treinador montar seu protocolo.</span>
          <ArrowUpRight className="size-4 shrink-0 text-orange" />
        </Link>
      )}

      {pendingForms > 0 && (
        <Link href="/aluno/formularios" className="glass flex items-center justify-between gap-3 rounded-3xl border-orange/30 px-5 py-4 text-sm">
          <span>
            Você tem <strong className="text-orange">{pendingForms}</strong> {pendingForms === 1 ? "formulário pendente" : "formulários pendentes"} do seu treinador.
          </span>
          <ArrowUpRight className="size-4 shrink-0 text-orange" />
        </Link>
      )}

      {unread && (
        <FeedbackCard
          checkInId={unread.id}
          trainer={unread.feedbackBy?.name ?? "Seu treinador"}
          when={`check-in de ${formatDay(unread.date)}`}
          text={unread.feedback!}
        />
      )}

      {/* Destaque: peso atual em pontos + semana */}
      <GlassCard glow className="flex flex-col gap-6 p-6">
        <div className="flex items-start justify-between gap-4">
          <span className="rounded-full bg-white/10 px-3 py-1 text-[0.65rem] font-semibold tracking-[0.14em] uppercase">Hoje</span>
          <Ring value={weeklyTarget ? weekly / weeklyTarget : 0} size={72} stroke={8}>
            <span className="text-xs tabular-nums">
              {weekly}/{weeklyTarget || "–"}
            </span>
          </Ring>
        </div>
        <div>
          <DotNumber value={m.currentWeight != null ? kg(m.currentWeight) : "--,-"} className="text-7xl sm:text-8xl" />
          <p className="label-mono mt-3">Peso atual · kg</p>
        </div>
        <div className="grid grid-cols-3 gap-4 border-t border-white/5 pt-5">
          <div>
            <p className="num-thin text-3xl">
              {m.weeklyDelta != null ? `${m.weeklyDelta > 0 ? "+" : m.weeklyDelta < 0 ? "−" : ""}${kg(Math.abs(m.weeklyDelta))}` : "—"}
            </p>
            <p className="label-mono mt-1 !text-[0.6rem]">Δ semanal kg</p>
          </div>
          <div>
            <p className="num-thin text-3xl">{m.adherence != null ? `${Math.round(m.adherence * 100)}%` : "—"}</p>
            <p className="label-mono mt-1 !text-[0.6rem]">Aderência</p>
          </div>
          <div>
            <p className="num-thin text-3xl">{weekly}</p>
            <p className="label-mono mt-1 !text-[0.6rem]">Treinos na semana</p>
          </div>
        </div>
      </GlassCard>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Próximo treino */}
        {nextDay ? (
          <Link href={`/aluno/treino/${nextDay.id}`} className="group relative overflow-hidden rounded-3xl bg-orange p-5 text-black transition-transform hover:-translate-y-0.5">
            <div className="flex items-start justify-between">
              <p className="font-mono text-[0.68rem] tracking-[0.14em] uppercase opacity-70">Próximo treino</p>
              <Dumbbell className="size-5" />
            </div>
            <p className="mt-6 text-2xl leading-tight font-semibold">{nextDay.name}</p>
            <p className="mt-1 text-sm opacity-75">{nextDay._count.items} exercícios</p>
            <p className="mt-6 flex items-center gap-1 font-mono text-xs tracking-[0.14em] uppercase">
              Começar <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </p>
            {cover && (
              <ExerciseImage
                name={cover.name}
                imageUrl={cover.imageUrl}
                sourceId={cover.sourceId}
                className="absolute -right-6 -bottom-6 size-32 rotate-6 rounded-3xl opacity-40 mix-blend-multiply"
              />
            )}
          </Link>
        ) : (
          <GlassCard>
            <CardLabel icon={<Dumbbell />}>Treino</CardLabel>
            <p className="mt-6 text-lg">Aguardando o plano do treinador</p>
            <p className="mt-1 text-sm text-chumbo-100/60">Ele aparece aqui assim que for enviado.</p>
          </GlassCard>
        )}

        {/* Check-in */}
        <Link href="/aluno/check-in" className="glass group flex flex-col justify-between rounded-3xl p-5 transition-colors hover:border-orange/40">
          <CardLabel icon={<Camera />}>Check-in · {frequencyLabel(user.checkInEveryDays).toLowerCase()}</CardLabel>
          <div className="mt-6">
            <p className={cn("text-2xl leading-tight font-semibold", m.nextCheckIn.overdue && "text-orange")}>
              {m.nextCheckIn.overdue ? "Atrasado" : m.nextCheckIn.pending ? "Pendente" : "Feito"}
            </p>
            <p className="mt-1 text-sm text-chumbo-100/60">
              {m.nextCheckIn.pending ? `Até ${formatDay(m.nextCheckIn.dueBy)}` : `Próximo a partir de ${formatDay(m.nextCheckIn.opensOn)}`}
            </p>
          </div>
          <p className="mt-6 flex items-center gap-1 font-mono text-xs tracking-[0.14em] text-orange uppercase">
            {m.nextCheckIn.pending ? "Fazer check-in" : "Editar"} <ArrowUpRight className="size-4" />
          </p>
        </Link>
      </div>

      {/* Água + alimentação do dia */}
      <WaterCard ml={diet.water.ml} goal={diet.water.goal} entries={diet.water.entries} compact />
      {diet.plan && (
        <div className="grid grid-cols-2 gap-4">
          <Link href="/aluno/dieta" className="glass group flex flex-col gap-4 rounded-3xl p-5 transition-colors hover:border-orange/40">
            <CardLabel icon={<Salad />}>Refeições</CardLabel>
            <p className="num-dot text-4xl">
              {diet.meals.filter((m) => m.done).length}
              <span className="text-chumbo-100/40">/{diet.meals.length}</span>
            </p>
            <p className="truncate text-xs text-chumbo-100/60">
              {(() => {
                const next = diet.meals.find((m) => !m.done);
                return next ? `Próxima: ${next.time ? `${next.time} · ` : ""}${next.name}` : "Todas feitas hoje";
              })()}
            </p>
          </Link>
          <Link href="/aluno/dieta" className="glass group flex flex-col gap-4 rounded-3xl p-5 transition-colors hover:border-orange/40">
            <CardLabel icon={<Pill />}>Suplementos</CardLabel>
            <p className="num-dot text-4xl">
              {diet.doses.filter((d) => d.done).length}
              <span className="text-chumbo-100/40">/{diet.doses.length}</span>
            </p>
            <p className="truncate text-xs text-chumbo-100/60">
              {(() => {
                const next = diet.doses.find((d) => !d.done);
                return next ? `Próxima: ${next.time} · ${next.supplement.name}` : diet.doses.length ? "Todas tomadas hoje" : "Nenhum na dieta";
              })()}
            </p>
          </Link>
        </div>
      )}


      {/* Rotina: sono, cardio e mobilidade */}
      <Link href="/aluno/rotina" className="glass grid grid-cols-3 divide-x divide-white/5 rounded-3xl py-4 transition-colors hover:border-orange/40" aria-label="Abrir rotina de sono, cardio e mobilidade">
        <div className="flex flex-col gap-2 px-4">
          <span className="flex items-center gap-1.5 label-mono !text-[0.6rem]">
            <Moon className="size-3.5" /> Sono
          </span>
          <span className={cn("num-dot text-2xl", routine.sleep.today && routine.routine?.sleepGoalHours && routine.sleep.today.hours >= routine.routine.sleepGoalHours - 0.25 && "text-orange")}>
            {routine.sleep.today ? formatHours(routine.sleep.today.hours) : "—"}
          </span>
          <span className="truncate text-[0.7rem] text-chumbo-100/60">{routine.sleep.today ? "esta noite" : "registrar noite"}</span>
        </div>
        <div className="flex flex-col gap-2 px-4">
          <span className="flex items-center gap-1.5 label-mono !text-[0.6rem]">
            <HeartPulse className="size-3.5" /> Cardio
          </span>
          <span className="num-dot text-2xl">
            {routine.cardio.week.sessions}
            {routine.cardio.week.targetSessions > 0 && <span className="text-chumbo-100/40">/{routine.cardio.week.targetSessions}</span>}
          </span>
          <span className="truncate text-[0.7rem] text-chumbo-100/60">{routine.cardio.week.minutes} min na semana</span>
        </div>
        <div className="flex flex-col gap-2 px-4">
          <span className="flex items-center gap-1.5 label-mono !text-[0.6rem]">
            <StretchHorizontal className="size-3.5" /> Mobil.
          </span>
          <span className={cn("num-dot text-2xl", routine.mobility.doneToday && "text-orange")}>
            {routine.mobility.daysThisWeek}
            {routine.mobility.target != null && <span className="text-chumbo-100/40">/{routine.mobility.target}</span>}
          </span>
          <span className="truncate text-[0.7rem] text-chumbo-100/60">
            {routine.routine?.mobility.length ? (routine.mobility.doneToday ? "feita hoje" : "dias na semana") : "sem rotina"}
          </span>
        </div>
      </Link>

      {/* Peso por semana em pílulas */}
      <GlassCard className="flex flex-col gap-5">
        <CardLabel icon={<Scale />}>Peso por semana</CardLabel>
        {weights.length ? (
          <PillBars data={weights} format={(v) => `${kg(v)} kg`} />
        ) : (
          <p className="text-sm text-chumbo-100/60">O gráfico aparece a partir do primeiro check-in.</p>
        )}
        <Link href="/aluno/evolucao" className="flex items-center gap-1 self-end font-mono text-xs tracking-[0.14em] text-chumbo-100/70 uppercase hover:text-white">
          Ver evolução completa <ArrowUpRight className="size-4" />
        </Link>
      </GlassCard>

      {weekly > 0 && (
        <GlassCard className="flex items-center gap-4">
          <span className="glow grid size-11 shrink-0 place-items-center rounded-2xl bg-orange text-black">
            <Flame className="size-5" />
          </span>
          <p className="text-sm text-chumbo-100/80">
            {weekly === 1 ? "1 treino concluído" : `${weekly} treinos concluídos`} nesta semana
            {weeklyTarget > 0 && weekly >= weeklyTarget ? " — semana completa!" : "."}
          </p>
        </GlassCard>
      )}
    </>
  );
}
