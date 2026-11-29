"use client";

import { ImageUp, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ExerciseImage } from "@/components/app/exercise-image";
import { regenerateExerciseArt } from "@/lib/actions/exercise-art";
import { uploadExerciseImage } from "@/lib/actions/trainer";

type Sex = "MALE" | "FEMALE";
export type SexArt = { startUrl: string | null; endUrl: string | null } | null;

const LABEL: Record<Sex, string> = { MALE: "MALE", FEMALE: "FEMALE" };

export function ExerciseArtPanel({
  exerciseId,
  name,
  arts,
  manualUrl,
  aiEnabled,
}: {
  exerciseId: string;
  name: string;
  arts: Record<Sex, SexArt>;
  manualUrl: string | null;
  aiEnabled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Sex | "upload" | null>(null);
  const [, start] = useTransition();

  function regenerate(sex: Sex) {
    setBusy(sex);
    start(async () => {
      try {
        const r = await regenerateExerciseArt(exerciseId, sex);
        if (r.ok) {
          toast.success(`Imagem ${LABEL[sex]} gerada`);
          router.refresh();
        } else toast.error(r.error);
      } catch {
        toast.error("Falha ao gerar a imagem. Tente de novo.");
      } finally {
        setBusy(null);
      }
    });
  }

  function upload(file: File | undefined) {
    if (!file) return;
    setBusy("upload");
    start(async () => {
      try {
        const fd = new FormData();
        fd.set("exerciseId", exerciseId);
        fd.set("image", file);
        const r = await uploadExerciseImage(fd);
        if (r.ok) {
          toast.success("Foto própria salva");
          router.refresh();
        } else toast.error(r.error);
      } catch {
        toast.error("Falha ao enviar a imagem.");
      } finally {
        setBusy(null);
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-2">
        {(["MALE", "FEMALE"] as const).map((sex) => (
          <section key={sex} className="flex flex-col gap-3">
            <h2 className="label-mono">{LABEL[sex]}</h2>
            <div className="grid grid-cols-2 gap-2">
              {(["startUrl", "endUrl"] as const).map((k, i) => (
                <div key={k} className="flex flex-col gap-1">
                  <ExerciseImage name={`${name} (${i === 0 ? "início" : "fim"})`} imageUrl={arts[sex]?.[k]} className="aspect-square w-full" />
                  <span className="text-[0.65rem] text-chumbo-100/50 uppercase">{i === 0 ? "Posição inicial" : "Contração máxima"}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={!aiEnabled || busy !== null}
              onClick={() => regenerate(sex)}
              className="flex w-fit items-center gap-2 rounded-full border border-orange/60 px-4 py-2 text-sm text-orange hover:bg-orange/10 disabled:opacity-50"
            >
              <RefreshCw className={`size-4 ${busy === sex ? "animate-spin" : ""}`} />
              {busy === sex ? "Gerando…" : `Regenerar ${LABEL[sex]}`}
            </button>
          </section>
        ))}
      </div>
      {!aiEnabled && <p className="text-xs text-chumbo-100/60">Defina REPLICATE_API_TOKEN no Railway para gerar imagens.</p>}

      <section className="flex flex-col gap-3 border-t border-white/10 pt-6">
        <h2 className="label-mono">Foto própria (prioridade máxima)</h2>
        <div className="flex flex-wrap items-end gap-4">
          {manualUrl && <ExerciseImage name={name} imageUrl={manualUrl} className="size-32" />}
          <label className="flex w-fit cursor-pointer items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm hover:border-white/50">
            <ImageUp className="size-4" />
            {busy === "upload" ? "Enviando…" : manualUrl ? "Trocar foto" : "Enviar foto"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy !== null} onChange={(e) => upload(e.target.files?.[0])} />
          </label>
        </div>
        <p className="text-xs text-chumbo-100/50">JPG, PNG ou WEBP, até 4 MB. Substitui a arte de IA para todos os alunos.</p>
      </section>
    </div>
  );
}
