"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, CornerDownLeft, Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { compressImage } from "@/components/aluno/compress-image";
import { QuestionHeader, QuestionRenderer } from "@/components/app/forms/question-renderer";
import { submitFormResponse } from "@/lib/actions/forms";
import { formatAnswer, isEmptyAnswer, type QuestionDTO, validateAnswer } from "@/lib/forms";
import { cn } from "@/lib/utils";

type Saved = { answers: Record<string, unknown>; step: number; elapsed: number };

const storageKey = (assignmentId: string) => `forge:form:${assignmentId}:v1`;

/**
 * Player estilo Typeform: uma pergunta por tela, Enter avança, Esc volta.
 * O progresso (respostas, passo e tempo) fica no localStorage até o envio.
 */
export function FormPlayer({
  assignmentId,
  title,
  questions,
  backHref = "/aluno/formularios",
}: {
  assignmentId: string;
  title: string;
  questions: QuestionDTO[];
  backHref?: string;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const total = questions.length;
  const reviewStep = total;

  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [phase, setPhase] = useState<"filling" | "submitting" | "done">("filling");
  const [ready, setReady] = useState(false);

  // ─── Tempo ativo (pausa com a aba oculta; soma o que já estava salvo) ───
  const elapsedBase = useRef(0);
  const activeSince = useRef<number | null>(null);
  const elapsed = useCallback(
    () => Math.round(elapsedBase.current + (activeSince.current ? (Date.now() - activeSince.current) / 1000 : 0)),
    [],
  );
  useEffect(() => {
    activeSince.current = document.visibilityState === "visible" ? Date.now() : null;
    const onVis = () => {
      if (document.visibilityState === "hidden" && activeSince.current) {
        elapsedBase.current += (Date.now() - activeSince.current) / 1000;
        activeSince.current = null;
      } else if (document.visibilityState === "visible" && !activeSince.current) {
        activeSince.current = Date.now();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // ─── Retomar do localStorage ───
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey(assignmentId));
      if (raw) {
        const saved = JSON.parse(raw) as Saved;
        const ids = new Set(questions.map((q) => q.id));
        const kept = Object.fromEntries(Object.entries(saved.answers ?? {}).filter(([id]) => ids.has(id)));
        if (Object.keys(kept).length > 0 || saved.step > 0) {
          setAnswers(kept);
          setStep(Math.min(Math.max(Number(saved.step) || 0, 0), reviewStep));
          elapsedBase.current = Number(saved.elapsed) || 0;
          toast.info("Retomamos de onde você parou.");
        }
      }
    } catch {
      /* armazenamento indisponível ou corrompido: começa do zero */
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na montagem
  }, []);

  useEffect(() => {
    if (!ready || phase !== "filling") return;
    try {
      localStorage.setItem(storageKey(assignmentId), JSON.stringify({ answers, step, elapsed: elapsed() } satisfies Saved));
    } catch {
      /* cota cheia ou modo privado: segue sem salvar */
    }
  }, [answers, step, ready, phase, assignmentId, elapsed]);

  // ─── Navegação ───
  const go = useCallback(
    (to: number) => {
      setDir(to >= step ? 1 : -1);
      setStep(to);
      setError(null);
    },
    [step],
  );

  const reject = useCallback((msg: string) => {
    setError(msg);
    setShake((n) => n + 1);
  }, []);

  const submit = useCallback(async () => {
    const payload: { questionId: string; value: unknown }[] = [];
    for (const [i, q] of questions.entries()) {
      const res = validateAnswer(q, answers[q.id]);
      if (!res.ok) {
        go(i);
        reject(res.error);
        return;
      }
      if (res.value !== null) payload.push({ questionId: q.id, value: res.value });
    }
    setPhase("submitting");
    const result = await submitFormResponse(assignmentId, payload, elapsed());
    if (!result.ok) {
      setPhase("filling");
      toast.error(result.error);
      return;
    }
    try {
      localStorage.removeItem(storageKey(assignmentId));
    } catch {
      /* ignore */
    }
    setPhase("done");
  }, [questions, answers, assignmentId, elapsed, go, reject]);

  const next = useCallback(() => {
    if (phase !== "filling") return;
    if (step >= reviewStep) return void submit();
    const q = questions[step];
    const res = validateAnswer(q, answers[q.id]);
    if (!res.ok) return reject(res.error);
    go(step + 1);
  }, [phase, step, reviewStep, questions, answers, submit, reject, go]);

  const back = useCallback(() => {
    if (phase !== "filling") return;
    if (step === 0) return router.push(backHref);
    go(step - 1);
  }, [phase, step, router, backHref, go]);

  // Enter avança, Esc volta. Botões tratam o próprio Enter (clique nativo ou onEnter da opção).
  const handlers = useRef({ next, back });
  useEffect(() => {
    handlers.current = { next, back };
  });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.isComposing) return;
      const t = e.target as HTMLElement | null;
      if (e.key === "Escape") {
        e.preventDefault();
        handlers.current.back();
      } else if (e.key === "Enter") {
        if (t?.tagName === "BUTTON" || t?.tagName === "A") return;
        if (t?.tagName === "TEXTAREA" && !(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        handlers.current.next();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const upload = useCallback(
    (questionId: string) => async (file: File) => {
      let body: File;
      try {
        body = await compressImage(file);
      } catch {
        throw new Error("Não foi possível ler a foto. Tente outra imagem (JPG ou PNG).");
      }
      const data = new FormData();
      data.set("assignmentId", assignmentId);
      data.set("questionId", questionId);
      data.set("photo", body);
      const res = await fetch("/api/aluno/formularios/upload", { method: "POST", body: data });
      const json = (await res.json().catch(() => ({}))) as { key?: string; error?: string };
      if (!res.ok || !json.key) throw new Error(json.error ?? "Não foi possível enviar a foto");
      return json.key;
    },
    [assignmentId],
  );

  const progress = phase === "done" ? 100 : (step / (total + 1)) * 100;
  const slide = reduce ? 0 : 48;
  const q = step < total ? questions[step] : null;
  const answered = useMemo(() => questions.filter((x) => !isEmptyAnswer(answers[x.id])).length, [questions, answers]);

  return (
    <div className="flex min-h-[calc(100svh-9rem)] flex-col">
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
        <motion.div className="glow h-full rounded-full bg-orange" initial={false} animate={{ width: `${progress}%` }} transition={{ duration: reduce ? 0 : 0.4, ease: "easeOut" }} />
      </div>

      {phase !== "done" && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={back}
            disabled={phase === "submitting"}
            className="flex items-center gap-2 font-mono text-xs tracking-[0.14em] text-chumbo-100/70 uppercase hover:text-white disabled:opacity-50"
          >
            <ArrowLeft className="size-4" /> {step === 0 ? "Sair" : "Voltar"}
          </button>
          <p className="label-mono max-w-[60%] truncate">{title}</p>
        </div>
      )}

      <div className="flex flex-1 flex-col justify-center py-8">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          {phase === "done" ? (
            <motion.div key="done" initial={{ opacity: 0, y: slide }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-6 text-center">
              <motion.svg viewBox="0 0 80 80" className="glow size-24 rounded-full bg-orange p-6 text-black" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}>
                <motion.path
                  d="M18 42 L34 57 L62 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 0.2, duration: reduce ? 0 : 0.5, ease: "easeOut" }}
                />
              </motion.svg>
              <div>
                <h2 className="font-[family-name:var(--font-archivo-black)] text-3xl tracking-tight sm:text-4xl">Obrigado!</h2>
                <p className="mt-2 text-lg text-chumbo-100/80">Sua resposta foi registrada.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  router.push(backHref);
                  router.refresh();
                }}
                className="glow flex items-center gap-2 rounded-full bg-orange px-6 py-3 font-mono text-xs tracking-[0.14em] text-black uppercase"
              >
                <ArrowLeft className="size-4" /> Voltar
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={step}
              custom={dir}
              variants={{
                enter: (d: number) => ({ opacity: 0, y: d * slide }),
                center: { opacity: 1, y: 0 },
                exit: (d: number) => ({ opacity: 0, y: -d * slide }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: reduce ? 0 : 0.28, ease: "easeOut" }}
              className="flex flex-col gap-8"
            >
              {q ? (
                <>
                  <QuestionHeader question={q} index={step} total={total} />
                  <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ duration: 0.35 }}>
                    <QuestionRenderer
                      question={q}
                      value={answers[q.id]}
                      onChange={(v) => {
                        setAnswers((a) => ({ ...a, [q.id]: v }));
                        setError(null);
                      }}
                      onEnter={next}
                      upload={upload(q.id)}
                      autoFocus
                      disabled={phase !== "filling"}
                    />
                  </motion.div>
                </>
              ) : (
                <div className="flex flex-col gap-6">
                  <header className="flex flex-col gap-3">
                    <p className="label-mono text-orange">Última etapa</p>
                    <h2 className="font-[family-name:var(--font-archivo-black)] text-2xl leading-tight tracking-tight sm:text-4xl">Tudo pronto para enviar?</h2>
                    <p className="text-base text-chumbo-100/70">
                      {answered} de {total} {total === 1 ? "pergunta respondida" : "perguntas respondidas"}. Toque numa resposta para revisar.
                    </p>
                  </header>
                  <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-1">
                    {questions.map((x, i) => (
                      <li key={x.id}>
                        <button
                          type="button"
                          onClick={() => go(i)}
                          className="flex w-full items-baseline justify-between gap-4 rounded-xl border border-white/5 bg-white/[0.03] px-4 py-2.5 text-left text-sm hover:border-orange/40"
                        >
                          <span className="min-w-0 flex-1 truncate text-chumbo-100/70">
                            {i + 1}. {x.label}
                          </span>
                          <span className={cn("max-w-[45%] truncate", isEmptyAnswer(answers[x.id]) ? "text-chumbo-100/40" : "text-white")}>{formatAnswer(x, answers[x.id])}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {phase !== "done" && (
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={next}
            disabled={phase === "submitting" || !ready}
            className="glow flex items-center gap-2 rounded-full bg-orange px-6 py-3 font-mono text-xs tracking-[0.14em] text-black uppercase disabled:opacity-60"
          >
            {phase === "submitting" ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Enviando…
              </>
            ) : step >= reviewStep ? (
              <>
                <Send className="size-4" /> Enviar respostas
              </>
            ) : (
              <>
                OK <ArrowRight className="size-4" />
              </>
            )}
          </button>
          <span className="label-mono hidden items-center gap-1.5 sm:flex">
            pressione <CornerDownLeft className="size-3" /> Enter
          </span>
        </div>
      )}
    </div>
  );
}
