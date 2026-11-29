import { cn } from "@/lib/utils";
import { parseVideoUrl } from "@/lib/video-embed";

/** Player embedado (YouTube/Shorts/Vimeo/Bunny.net). 16:9, ou 9:16 para YouTube Shorts. */
export function ExerciseVideoPlayer({ videoUrl, title = "Vídeo de execução", className }: { videoUrl: string; title?: string; className?: string }) {
  const embed = parseVideoUrl(videoUrl);
  const src = embed?.src ?? videoUrl;
  const isShort = embed?.isShort ?? videoUrl.includes("/shorts/");
  return (
    <div
      className={cn("overflow-hidden rounded-2xl bg-black", isShort ? "mx-auto w-full max-w-[360px]" : "w-full", className)}
      style={{ aspectRatio: isShort ? "9 / 16" : "16 / 9" }}
    >
      <iframe
        src={src}
        title={title}
        loading="lazy"
        allowFullScreen
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        className="size-full border-0"
      />
    </div>
  );
}
