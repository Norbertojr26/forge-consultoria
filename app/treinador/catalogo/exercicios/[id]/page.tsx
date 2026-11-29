import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GlassCard } from "@/components/app/glass-card";
import { ExerciseVideoForm } from "@/components/treinador/exercise-video-form";
import { ExerciseArtPanel, type SexArt } from "@/components/treinador/exercise-art-panel";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { exerciseArtConfigured } from "@/lib/exercise-art";
import { muscleLabel } from "@/lib/exercises";
import { trySignedReadUrl } from "@/lib/storage";

export const metadata = { title: "Exercício · FORGE" };

export default async function ExercicioArtPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaff();
  const ex = await db.exercise.findUnique({ where: { id }, include: { arts: { where: { approved: true } } } });
  if (!ex) notFound();

  const sign = async (sex: "MALE" | "FEMALE"): Promise<SexArt> => {
    const art = ex.arts.find((a) => a.sex === sex);
    return art ? { startUrl: await trySignedReadUrl(art.startKey), endUrl: await trySignedReadUrl(art.endKey) } : null;
  };
  const [MALE, FEMALE, manualUrl] = await Promise.all([sign("MALE"), sign("FEMALE"), trySignedReadUrl(ex.imageKey)]);

  return (
    <>
      <Link href="/treinador/exercicios" className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
        <ArrowLeft className="size-4" /> Catálogo de exercícios
      </Link>
      <div>
        <p className="label-mono">
          {muscleLabel(ex.muscleGroup)} · {ex.equipment ?? "sem equipamento"}
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{ex.name}</h1>
        <p className="mt-2 max-w-2xl text-sm text-chumbo-100/60">
          Exibido ao aluno: vídeo › foto própria › arte por IA (legado) › foto de referência › placeholder.
        </p>
      </div>
      <GlassCard>
        <ExerciseVideoForm exerciseId={ex.id} name={ex.name} initialUrl={ex.videoUrl} />
      </GlassCard>
      <p className="label-mono">Imagens por IA (legado — não são mais geradas)</p>
      <GlassCard>
        <ExerciseArtPanel exerciseId={ex.id} name={ex.name} arts={{ MALE, FEMALE }} manualUrl={manualUrl} aiEnabled={exerciseArtConfigured()} />
      </GlassCard>
    </>
  );
}
