"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical, Loader2, Plus, Rocket, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { AssignFormModal, type AssignableStudent } from "@/components/app/forms/assign-form-modal";
import { FormPreview } from "@/components/app/forms/form-preview";
import { QUESTION_TYPE_ICONS, QuestionEditor, type QuestionPatch } from "@/components/app/forms/question-editor";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { addQuestion, deleteQuestion, publishForm, reorderQuestions, updateForm, updateQuestion } from "@/lib/actions/forms";
import { isChoiceType, QUESTION_TYPE_META, QUESTION_TYPES, type QuestionDTO, questionDefaults, questionIssue } from "@/lib/forms";
import { cn } from "@/lib/utils";

type FormStatus = "DRAFT" | "PUBLISHED";
type SaveState = "idle" | "saving" | "saved" | "error";

const DEBOUNCE_MS = 700;

function SortableRow({ id, children }: { id: string; children: (handle: React.ReactNode) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label="Arrastar para reordenar"
      className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-full text-chumbo-100/50 hover:text-white active:cursor-grabbing"
    >
      <GripVertical className="size-4" />
    </button>
  );
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && "relative z-10 opacity-80")}>
      {children(handle)}
    </div>
  );
}

/** Construtor do treinador: lista ordenável de perguntas à esquerda, preview do aluno à direita. */
export function FormBuilder({
  formId,
  initialTitle,
  initialDescription,
  initialStatus,
  initialQuestions,
  students,
}: {
  formId: string;
  initialTitle: string;
  initialDescription: string | null;
  initialStatus: FormStatus;
  initialQuestions: QuestionDTO[];
  students: AssignableStudent[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [status, setStatus] = useState<FormStatus>(initialStatus);
  const [questions, setQuestions] = useState<QuestionDTO[]>(initialQuestions);
  const [expandedId, setExpandedId] = useState<string | null>(initialQuestions[0]?.id ?? null);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [assignOpen, setAssignOpen] = useState(false);
  const [publishing, startPublish] = useTransition();

  // Edições com debounce: guardamos o que está sujo e salvamos o estado mais recente de cada pergunta.
  const questionsRef = useRef(questions);
  const metaRef = useRef({ title, description });
  const dirtyQuestions = useRef(new Set<string>());
  const dirtyMeta = useRef(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const inflight = useRef(0);

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);
  useEffect(() => {
    metaRef.current = { title, description };
  }, [title, description]);

  const track = useCallback(async <T extends { ok: boolean }>(p: Promise<T>) => {
    inflight.current++;
    setSaveState("saving");
    try {
      return await p;
    } finally {
      inflight.current--;
    }
  }, []);

  const settle = useCallback((ok: boolean) => {
    if (inflight.current === 0) setSaveState(ok ? "saved" : "error");
    else if (!ok) setSaveState("error");
  }, []);

  const flushQuestion = useCallback(
    async (id: string) => {
      timers.current.delete(id);
      if (!dirtyQuestions.current.has(id)) return;
      const q = questionsRef.current.find((x) => x.id === id);
      if (!q) return void dirtyQuestions.current.delete(id);
      const issue = questionIssue(q);
      setIssues((cur) => {
        const next = { ...cur };
        if (issue) next[id] = issue;
        else delete next[id];
        return next;
      });
      if (issue) return; // fica sujo: salva quando o treinador corrigir
      dirtyQuestions.current.delete(id);
      const res = await track(
        updateQuestion(id, {
          label: q.label,
          description: q.description,
          placeholder: q.placeholder,
          required: q.required,
          ...(isChoiceType(q.type) && { options: q.options }),
          ...((q.type === "RATING" || q.type === "NUMBER") && { validations: q.validations }),
        }),
      );
      if (!res.ok) {
        dirtyQuestions.current.add(id);
        toast.error(res.error);
      }
      settle(res.ok);
    },
    [track, settle],
  );

  const flushMeta = useCallback(async () => {
    timers.current.delete("meta");
    if (!dirtyMeta.current) return;
    const { title: t, description: d } = metaRef.current;
    if (!t.trim()) return; // título vazio não salva
    dirtyMeta.current = false;
    const res = await track(updateForm(formId, { title: t, description: d }));
    if (!res.ok) {
      dirtyMeta.current = true;
      toast.error(res.error);
    }
    settle(res.ok);
  }, [formId, track, settle]);

  const schedule = useCallback(
    (key: string, fn: () => void) => {
      const prev = timers.current.get(key);
      if (prev) clearTimeout(prev);
      timers.current.set(key, setTimeout(fn, DEBOUNCE_MS));
    },
    [],
  );

  /** Salva tudo que está pendente já (antes de publicar/atribuir). Devolve false se algo não pôde ser salvo. */
  const flushAll = useCallback(async () => {
    for (const t of timers.current.values()) clearTimeout(t);
    timers.current.clear();
    await flushMeta();
    await Promise.all([...dirtyQuestions.current].map((id) => flushQuestion(id)));
    return !dirtyMeta.current && dirtyQuestions.current.size === 0;
  }, [flushMeta, flushQuestion]);

  // Tenta salvar o que sobrou ao sair da tela
  useEffect(() => {
    const t = timers.current;
    const dirty = dirtyQuestions.current; // o Set é o mesmo objeto durante toda a vida do componente
    return () => {
      for (const timer of t.values()) clearTimeout(timer);
      void flushMeta();
      for (const id of dirty) void flushQuestion(id);
    };
  }, [flushMeta, flushQuestion]);

  function patchQuestion(id: string, patch: QuestionPatch) {
    setQuestions((cur) => cur.map((q) => (q.id === id ? { ...q, ...patch } : q)));
    dirtyQuestions.current.add(id);
    setSaveState("saving");
    schedule(id, () => void flushQuestion(id));
  }

  function editMeta(next: { title?: string; description?: string }) {
    if (next.title !== undefined) setTitle(next.title);
    if (next.description !== undefined) setDescription(next.description);
    dirtyMeta.current = true;
    setSaveState("saving");
    schedule("meta", () => void flushMeta());
  }

  async function add(type: (typeof QUESTION_TYPES)[number]) {
    const res = await track(addQuestion(formId, questionDefaults(type)));
    if (!res.ok) {
      toast.error(res.error);
      return settle(false);
    }
    setQuestions((cur) => [...cur, res.data]);
    setExpandedId(res.data.id);
    settle(true);
    requestAnimationFrame(() => document.getElementById(`q-card-${res.data.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  async function remove(id: string) {
    if (!window.confirm("Excluir esta pergunta?")) return;
    const res = await track(deleteQuestion(id));
    if (!res.ok) {
      toast.error(res.error);
      return settle(false);
    }
    dirtyQuestions.current.delete(id);
    setQuestions((cur) => cur.filter((q) => q.id !== id));
    setIssues((cur) => Object.fromEntries(Object.entries(cur).filter(([k]) => k !== id)));
    setExpandedId((cur) => (cur === id ? null : cur));
    settle(true);
  }

  async function applyOrder(next: QuestionDTO[]) {
    const before = questions;
    setQuestions(next);
    const res = await track(reorderQuestions(formId, next.map((q) => q.id)));
    if (!res.ok) {
      setQuestions(before);
      toast.error(res.error);
    }
    settle(res.ok);
  }

  const move = (id: string, delta: -1 | 1) => {
    const from = questions.findIndex((q) => q.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= questions.length) return;
    void applyOrder(arrayMove(questions, from, to));
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = questions.findIndex((q) => q.id === active.id);
    const to = questions.findIndex((q) => q.id === over.id);
    if (from >= 0 && to >= 0) void applyOrder(arrayMove(questions, from, to));
  }

  const hasIssues = Object.keys(issues).length > 0 || questions.some((q) => questionIssue(q));
  const canPublish = status === "DRAFT" && questions.length > 0 && !hasIssues && title.trim().length > 0;

  function publish() {
    startPublish(async () => {
      if (!(await flushAll())) return void toast.error("Corrija os campos destacados antes de publicar.");
      const res = await publishForm(formId);
      if (!res.ok) return void toast.error(res.error);
      setStatus("PUBLISHED");
      toast.success("Formulário publicado. Agora você pode atribuir a alunos.");
      router.refresh();
      setAssignOpen(true);
    });
  }

  async function openAssign() {
    if (!(await flushAll())) return void toast.error("Corrija os campos destacados antes de atribuir.");
    setAssignOpen(true);
  }

  const saveLabel =
    saveState === "saving" ? (
      <>
        <Loader2 className="size-3 animate-spin" /> Salvando…
      </>
    ) : saveState === "saved" ? (
      <>
        <Check className="size-3 text-orange" /> Salvo
      </>
    ) : saveState === "error" ? (
      <span className="text-destructive">Não salvo</span>
    ) : null;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className={cn("rounded-full px-2 py-0.5 text-[0.65rem]", status === "PUBLISHED" ? "bg-orange/15 text-orange" : "bg-white/10 text-chumbo-100")}>
              {status === "PUBLISHED" ? "PUBLICADO" : "RASCUNHO"}
            </span>
            <span className="label-mono flex items-center gap-1.5" aria-live="polite">
              {saveLabel}
            </span>
          </div>
          <Input
            value={title}
            maxLength={120}
            aria-label="Título do formulário"
            aria-invalid={!title.trim()}
            placeholder="Título do formulário"
            onChange={(e) => editMeta({ title: e.target.value })}
            className="h-auto border-0 bg-transparent px-0 py-1 text-3xl font-semibold tracking-tight shadow-none focus-visible:ring-0 md:text-3xl dark:bg-transparent"
          />
          <Textarea
            value={description}
            maxLength={500}
            rows={1}
            aria-label="Descrição do formulário"
            placeholder="Descrição (opcional): o aluno vê na lista de formulários"
            onChange={(e) => editMeta({ description: e.target.value })}
            className="min-h-0 resize-none border-0 bg-transparent px-0 py-1 text-chumbo-100/80 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void openAssign()}
            disabled={status !== "PUBLISHED"}
            title={status !== "PUBLISHED" ? "Publique o formulário para atribuir a alunos" : undefined}
            className="flex items-center gap-2 rounded-full border border-orange/50 px-5 py-3 font-mono text-xs tracking-[0.14em] text-orange uppercase hover:bg-orange/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <Send className="size-4" /> Atribuir a alunos
          </button>
          {status === "DRAFT" && (
            <button
              type="button"
              onClick={publish}
              disabled={!canPublish || publishing}
              title={questions.length === 0 ? "Adicione ao menos 1 pergunta" : hasIssues ? "Corrija as perguntas com problema" : undefined}
              className="glow flex items-center gap-2 rounded-full bg-orange px-5 py-3 font-mono text-xs tracking-[0.14em] text-black uppercase disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
            >
              {publishing ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />} Publicar
            </button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section aria-label="Perguntas" className="flex flex-col gap-3">
          {questions.length === 0 && (
            <div className="glass rounded-2xl p-6 text-sm text-chumbo-100/70">Nenhuma pergunta ainda. Use “Adicionar pergunta” e escolha o tipo.</div>
          )}
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={questions.map((q) => q.id)} strategy={verticalListSortingStrategy}>
              {questions.map((q, i) => (
                <SortableRow key={q.id} id={q.id}>
                  {(handle) => (
                    <div id={`q-card-${q.id}`}>
                      <QuestionEditor
                        question={q}
                        index={i}
                        expanded={expandedId === q.id}
                        issue={issues[q.id] ?? null}
                        handle={handle}
                        canMoveUp={i > 0}
                        canMoveDown={i < questions.length - 1}
                        onToggle={() => setExpandedId((cur) => (cur === q.id ? null : q.id))}
                        onChange={(patch) => patchQuestion(q.id, patch)}
                        onMove={(d) => move(q.id, d)}
                        onDelete={() => void remove(q.id)}
                      />
                    </div>
                  )}
                </SortableRow>
              ))}
            </SortableContext>
          </DndContext>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="flex w-fit items-center gap-2 rounded-full border border-dashed border-orange/50 px-5 py-3 font-mono text-xs tracking-[0.14em] text-orange uppercase hover:bg-orange/10">
                <Plus className="size-4" /> Adicionar pergunta
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Tipo de pergunta</DropdownMenuLabel>
              {QUESTION_TYPES.map((t) => {
                const Icon = QUESTION_TYPE_ICONS[t];
                return (
                  <DropdownMenuItem key={t} onSelect={() => void add(t)}>
                    <Icon className="text-orange" />
                    <span className="flex flex-col">
                      <span>{QUESTION_TYPE_META[t].label}</span>
                      <span className="text-xs text-chumbo-100/50">{QUESTION_TYPE_META[t].hint}</span>
                    </span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </section>

        <aside className="lg:sticky lg:top-6">
          <FormPreview title={title} questions={questions} selectedId={expandedId} onSelect={setExpandedId} />
        </aside>
      </div>

      <AssignFormModal formId={formId} formTitle={title} students={students} open={assignOpen} onOpenChange={setAssignOpen} />
    </>
  );
}
