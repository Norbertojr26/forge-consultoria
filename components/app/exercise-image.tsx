import { Dumbbell } from "lucide-react";
import { ExerciseVideoPlayer } from "@/components/app/exercise-video";
import { cn } from "@/lib/utils";

/**
 * Imagem do exercício: usa a arte FORGE / imagem própria (URLs assinadas do bucket) quando existe;
 * senão a foto real da Free Exercise DB. frame 0 = posição inicial, 1 = final.
 */
export function ExerciseImage({
  name,
  imageUrl,
  imageUrlEnd,
  videoUrl,
  clipUrl,
  sourceId,
  frame = 0,
  className,
}: {
  name: string;
  imageUrl?: string | null;
  imageUrlEnd?: string | null;
  /** URL embedável (YouTube/Vimeo/Bunny) — prioridade máxima. */
  videoUrl?: string | null;
  /** Clipe em loop (arquivo no bucket), usado logo após o embed. */
  clipUrl?: string | null;
  sourceId?: string | null;
  frame?: 0 | 1;
  className?: string;
}) {
  const own = frame === 1 ? (imageUrlEnd ?? imageUrl) : imageUrl;
  const src = own ?? (sourceId ? `/exercises/${sourceId}/${frame}.jpg` : null);
  if (videoUrl) return <ExerciseVideoPlayer videoUrl={videoUrl} title={`Execução: ${name}`} className={className} />;
  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-chumbo-800", className)}>
      {clipUrl ? (
        <video
          src={clipUrl}
          poster={own ?? src ?? undefined}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={`Execução: ${name}`}
          className="size-full object-cover"
        />
      ) : src ? (
        // eslint-disable-next-line @next/next/no-img-element -- fotos estáticas ou URL assinada
        <img src={src} alt={`Execução: ${name}`} className="size-full object-cover" loading="lazy" />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-1 bg-neutral-800 text-neutral-500">
          <Dumbbell className="size-1/4 min-h-4 min-w-4" aria-hidden />
          <span className="text-[0.6rem] leading-none">Vídeo em breve</span>
        </div>
      )}
      {!clipUrl && !own && src && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
      )}
    </div>
  );
}
