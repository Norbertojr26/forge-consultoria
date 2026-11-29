"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ExerciseVideoPlayer } from "@/components/app/exercise-video";
import { setExerciseVideoUrl } from "@/lib/actions/trainer";

export function ExerciseVideoForm({ exerciseId, name, initialUrl }: { exerciseId: string; name: string; initialUrl: string | null }) {
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl ?? "");
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      try {
        const r = await setExerciseVideoUrl(exerciseId, url);
        if (r.ok) {
          toast.success(url.trim() ? "Vídeo salvo" : "Vídeo removido");
          router.refresh();
        } else toast.error(r.error);
      } catch {
        toast.error("Falha ao salvar o vídeo.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">Vídeo de execução</h2>
        <p className="text-sm text-chumbo-100/60">Link do YouTube, YouTube Shorts, Vimeo ou Bunny.net. Tem prioridade sobre qualquer imagem. Deixe vazio e salve para remover.</p>
      </div>
      <div className="flex gap-2">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=…"
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-chumbo-800 px-3 py-2 text-sm"
        />
        <button type="button" onClick={save} disabled={pending} className="rounded-xl bg-orange px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">
          {pending ? "Salvando…" : "Salvar"}
        </button>
      </div>
      {initialUrl && <ExerciseVideoPlayer videoUrl={initialUrl} title={`Execução: ${name}`} className="max-w-xl" />}
    </div>
  );
}
