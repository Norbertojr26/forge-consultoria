import "server-only";
import type { Sex } from "@prisma/client";
import { db } from "@/lib/db";
import { trySignedReadUrl } from "@/lib/storage";

/**
 * Acrescenta imageUrl / imageUrlEnd / clipUrl (URLs assinadas) a exercícios vindos do banco.
 * Imagem: enviada manualmente > arte FORGE aprovada do sexo pedido > a do outro sexo.
 * Vídeo: enviado pelo treinador > clipe de IA da arte escolhida.
 * Sem nada disso, o componente cai para as fotos de referência (sourceId) e, por fim, para o placeholder.
 * Quando `sex` é informado (visão do aluno, exercícios do plano ativo) e falta a arte daquele sexo,
 * dispara a geração em background — defesa para o caso de o hook do envio do plano ter pulado.
 */
export async function withImageUrls<T extends { id: string; imageKey: string | null; videoKey?: string | null }>(exercises: T[], sex: Sex | null = null) {
  const preferred: Sex = sex ?? "MALE";
  const arts = await db.exerciseArt.findMany({
    where: { exerciseId: { in: exercises.map((e) => e.id) }, approved: true },
    select: { exerciseId: true, sex: true, startKey: true, endKey: true, videoKey: true },
  });
  // DISABLED — see ExerciseVideoPlayer, prefer videoUrl over AI art
  // if (sex) {
  //   const covered = new Set(arts.filter((a) => a.sex === sex).map((a) => a.exerciseId));
  //   await queueMissingExerciseArt(exercises.filter((e) => !covered.has(e.id)).map((e) => e.id), sex);
  // }
  return Promise.all(
    exercises.map(async (e) => {
      const mine = arts.filter((a) => a.exerciseId === e.id);
      const art = mine.find((a) => a.sex === preferred) ?? mine[0];
      const clipUrl = await trySignedReadUrl(e.videoKey ?? art?.videoKey);
      if (e.imageKey) return { ...e, imageUrl: await trySignedReadUrl(e.imageKey), imageUrlEnd: null, clipUrl };
      if (!art) return { ...e, imageUrl: null, imageUrlEnd: null, clipUrl };
      const [imageUrl, imageUrlEnd] = await Promise.all([trySignedReadUrl(art.startKey), trySignedReadUrl(art.endKey)]);
      return { ...e, imageUrl, imageUrlEnd, clipUrl };
    }),
  );
}
