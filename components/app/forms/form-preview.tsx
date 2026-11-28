"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { QuestionHeader, QuestionRenderer } from "@/components/app/forms/question-renderer";
import type { QuestionDTO } from "@/lib/forms";

/**
 * Pré-visualização do que o aluno vai ver (um passo por vez, estilo Typeform).
 * Acompanha a pergunta selecionada no editor; as respostas de teste ficam só na memória.
 */
export function FormPreview({
  title,
  questions,
  selectedId,
  onSelect,
}: {
  title: string;
  questions: QuestionDTO[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const reduce = useReducedMotion();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const found = questions.findIndex((q) => q.id === selectedId);
  const index = found >= 0 ? found : 0;
  const q = questions[index];
  const progress = questions.length ? ((index + 1) / (questions.length + 1)) * 100 : 0;

  return (
    <div className="glass flex min-h-[28rem] flex-col overflow-hidden rounded-3xl">
      <div className="flex items-center justify-between gap-3 border-b border-white/5 px-5 py-3">
        <span className="label-mono text-orange">Preview do aluno</span>
        <span className="label-mono max-w-[55%] truncate">{title || "Sem título"}</span>
      </div>
      <div className="h-1 bg-white/10">
        <motion.div className="h-full bg-orange" initial={false} animate={{ width: `${progress}%` }} transition={{ duration: reduce ? 0 : 0.3 }} />
      </div>

      <div className="flex flex-1 flex-col justify-center overflow-y-auto p-6">
        {q ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={q.id}
              initial={{ opacity: 0, y: reduce ? 0 : 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduce ? 0 : -24 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              className="flex flex-col gap-6 [&_h2]:text-2xl sm:[&_h2]:text-2xl"
            >
              <QuestionHeader question={q} index={index} total={questions.length} />
              <QuestionRenderer
                // remonta quando o editor muda a configuração, para refletir opções/unidade novas
                key={JSON.stringify([q.options, q.validations])}
                question={q}
                value={answers[q.id]}
                onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
              />
            </motion.div>
          </AnimatePresence>
        ) : (
          <p className="text-center text-sm text-chumbo-100/60">Adicione perguntas para ver a pré-visualização.</p>
        )}
      </div>

      {questions.length > 1 && (
        <div className="flex items-center justify-between border-t border-white/5 px-4 py-2.5">
          <button type="button" disabled={index === 0} onClick={() => onSelect(questions[index - 1].id)} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-chumbo-100 hover:text-white disabled:opacity-30">
            <ChevronLeft className="size-4" /> Anterior
          </button>
          <span className="label-mono">
            {index + 1} / {questions.length}
          </span>
          <button type="button" disabled={index === questions.length - 1} onClick={() => onSelect(questions[index + 1].id)} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-chumbo-100 hover:text-white disabled:opacity-30">
            Próxima <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
