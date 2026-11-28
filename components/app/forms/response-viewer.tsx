"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type { AnswerView } from "@/lib/forms-data";
import { formatAnswer, formatDuration, isEmptyAnswer } from "@/lib/forms";
import { cn } from "@/lib/utils";

/** Pergunta + resposta, na ordem do formulário. Fotos aparecem como miniatura (URL assinada). */
export function ResponseViewer({ answers }: { answers: AnswerView[] }) {
  return (
    <dl className="flex flex-col divide-y divide-white/5">
      {answers.map(({ question, value, fileUrl }, i) => (
        <div key={question.id} className="flex flex-col gap-1.5 py-3.5">
          <dt className="label-mono">
            {String(i + 1).padStart(2, "0")} · {question.label}
          </dt>
          <dd className={cn("text-base whitespace-pre-wrap break-words", isEmptyAnswer(value) && "text-chumbo-100/40")}>
            {fileUrl ? (
              <a href={fileUrl} target="_blank" rel="noreferrer" className="block w-fit">
                {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada, sem otimização do next/image */}
                <img src={fileUrl} alt={`Foto enviada para: ${question.label}`} className="max-h-64 rounded-2xl border border-white/10 object-contain" />
              </a>
            ) : (
              formatAnswer(question, value)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const dateTime = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Linha da lista de respostas do treinador: aluno, data, tempo e “Ver respostas” (expande inline). */
export function ResponseRow({
  anchorId,
  name,
  submittedAt,
  timeSpentSeconds,
  answers,
  defaultOpen = false,
}: {
  anchorId: string;
  name: string;
  /** ISO string (vem de um Server Component). */
  submittedAt: string;
  timeSpentSeconds: number | null;
  answers: AnswerView[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // Link direto (#r-<id>, vindo da página do aluno) abre a resposta e rola até ela
  useEffect(() => {
    if (window.location.hash === `#${anchorId}`) {
      setOpen(true);
      requestAnimationFrame(() => document.getElementById(anchorId)?.scrollIntoView({ block: "center" }));
    }
  }, [anchorId]);
  return (
    <li id={anchorId} className="px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{name}</p>
          <p className="text-sm text-chumbo-100/60">
            {dateTime.format(new Date(submittedAt))} · tempo {formatDuration(timeSpentSeconds)}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs hover:border-white/30"
        >
          {open ? "Ocultar" : "Ver respostas"} <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <div className="mt-3 rounded-2xl bg-white/[0.03] px-4">
          <ResponseViewer answers={answers} />
        </div>
      )}
    </li>
  );
}
