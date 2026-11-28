"use client";

import {
  AlignLeft,
  Calendar,
  Camera,
  CheckSquare,
  ChevronDown,
  CircleDot,
  Hash,
  ListChecks,
  Plus,
  Star,
  ToggleLeft,
  Trash2,
  Type,
  X,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { isChoiceType, NUMBER_UNITS, QUESTION_TYPE_META, type QuestionDTO, type QuestionType, type QuestionValidations } from "@/lib/forms";
import { cn } from "@/lib/utils";

export const QUESTION_TYPE_ICONS: Record<QuestionType, ComponentType<{ className?: string }>> = {
  TEXT: Type,
  TEXTAREA: AlignLeft,
  SINGLE_CHOICE: CircleDot,
  MULTI_CHOICE: ListChecks,
  RATING: Star,
  NUMBER: Hash,
  DATE: Calendar,
  FILE_UPLOAD: Camera,
  YES_NO: ToggleLeft,
};

export type QuestionPatch = Partial<Pick<QuestionDTO, "label" | "description" | "placeholder" | "required" | "options" | "validations">>;

function Field({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="label-mono">
        {label}
      </Label>
      {children}
    </div>
  );
}

const optNumber = (raw: string) => {
  const n = Number(raw.replace(",", "."));
  return raw.trim() === "" || !Number.isFinite(n) ? undefined : n;
};

// ─── Editores por tipo ───────────────────────────────────────

function ChoiceOptionsEditor({ question, onChange }: { question: QuestionDTO; onChange: (p: QuestionPatch) => void }) {
  const { options } = question;
  const set = (next: QuestionDTO["options"]) => onChange({ options: next });
  const Mark = question.type === "SINGLE_CHOICE" ? CircleDot : CheckSquare;
  return (
    <div className="flex flex-col gap-2">
      <span className="label-mono">Opções</span>
      {options.map((o, i) => (
        <div key={o.value} className="flex items-center gap-2">
          <Mark className="size-4 shrink-0 text-chumbo-100/50" aria-hidden />
          <Input
            value={o.label}
            maxLength={120}
            placeholder={`Opção ${i + 1}`}
            aria-label={`Texto da opção ${i + 1}`}
            onChange={(e) => set(options.map((x) => (x.value === o.value ? { ...x, label: e.target.value } : x)))}
          />
          <button
            type="button"
            disabled={options.length <= 2}
            onClick={() => set(options.filter((x) => x.value !== o.value))}
            aria-label={`Remover opção ${i + 1}`}
            className="grid size-8 shrink-0 place-items-center rounded-full text-chumbo-100/60 hover:text-white disabled:opacity-30"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      {options.length < 20 && (
        <button
          type="button"
          onClick={() => set([...options, { value: crypto.randomUUID().slice(0, 8), label: "" }])}
          className="flex w-fit items-center gap-1.5 rounded-full border border-dashed border-white/20 px-3 py-1.5 text-xs text-chumbo-100 hover:border-orange hover:text-white"
        >
          <Plus className="size-3.5" /> Adicionar opção
        </button>
      )}
    </div>
  );
}

function RatingEditor({ question, onChange }: { question: QuestionDTO; onChange: (p: QuestionPatch) => void }) {
  const max = question.validations.max === 10 ? 10 : 5;
  return (
    <Field label="Escala">
      <div className="flex gap-2" role="radiogroup" aria-label="Escala da avaliação">
        {[5, 10].map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={max === m}
            onClick={() => onChange({ validations: { max: m } })}
            className={cn(
              "rounded-full border px-4 py-1.5 font-mono text-xs transition-colors",
              max === m ? "border-orange bg-orange/15 text-white" : "border-white/15 text-chumbo-100 hover:border-white/40",
            )}
          >
            1 a {m}
          </button>
        ))}
      </div>
    </Field>
  );
}

function NumberEditor({ question, onChange }: { question: QuestionDTO; onChange: (p: QuestionPatch) => void }) {
  const v = question.validations;
  const set = (patch: Partial<QuestionValidations>) => {
    const next = { ...v, ...patch };
    for (const k of Object.keys(next) as (keyof QuestionValidations)[]) if (next[k] === undefined || next[k] === "") delete next[k];
    onChange({ validations: next });
  };
  const id = `n-${question.id}`;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Field label="Unidade" htmlFor={`${id}-unit`}>
        <Input id={`${id}-unit`} list={`${id}-units`} value={v.unit ?? ""} maxLength={12} placeholder="kg, cm, min…" onChange={(e) => set({ unit: e.target.value || undefined })} />
        <datalist id={`${id}-units`}>
          {NUMBER_UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </Field>
      <Field label="Mínimo" htmlFor={`${id}-min`}>
        <Input id={`${id}-min`} inputMode="decimal" defaultValue={v.min ?? ""} onChange={(e) => set({ min: optNumber(e.target.value) })} />
      </Field>
      <Field label="Máximo" htmlFor={`${id}-max`}>
        <Input id={`${id}-max`} inputMode="decimal" defaultValue={v.max ?? ""} onChange={(e) => set({ max: optNumber(e.target.value) })} />
      </Field>
      <Field label="Casas decimais">
        <Select value={String(v.decimals ?? 2)} onValueChange={(d) => set({ decimals: Number(d) })}>
          <SelectTrigger className="w-full" aria-label="Casas decimais">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[0, 1, 2, 3, 4].map((d) => (
              <SelectItem key={d} value={String(d)}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}

// ─── Editor da pergunta (card expansível) ────────────────────

export function QuestionEditor({
  question,
  index,
  expanded,
  issue,
  locked,
  handle,
  canMoveUp,
  canMoveDown,
  onToggle,
  onChange,
  onMove,
  onDelete,
}: {
  question: QuestionDTO;
  index: number;
  expanded: boolean;
  /** Problema que impede o salvamento automático (texto vazio, poucas opções…). */
  issue: string | null;
  locked?: boolean;
  /** Alça de arrastar (vinda do dnd-kit). */
  handle?: ReactNode;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggle: () => void;
  onChange: (patch: QuestionPatch) => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}) {
  const Icon = QUESTION_TYPE_ICONS[question.type];
  const id = `q-${question.id}`;
  const hasPlaceholder = question.type === "TEXT" || question.type === "TEXTAREA" || question.type === "NUMBER";

  return (
    <div className={cn("glass rounded-2xl transition-colors", expanded && "border-orange/40", issue && "border-destructive/60")}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        {handle}
        <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/5 text-chumbo-100">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="label-mono block">
              {String(index + 1).padStart(2, "0")} · {QUESTION_TYPE_META[question.type].label}
              {!question.required && " · opcional"}
            </span>
            <span className="block truncate text-sm">{question.label || <em className="text-chumbo-100/50">Sem texto</em>}</span>
          </span>
          <ChevronDown className={cn("size-4 shrink-0 text-chumbo-100/60 transition-transform", expanded && "rotate-180")} />
        </button>
        {!locked && (
          <div className="flex shrink-0 items-center">
            <button type="button" disabled={!canMoveUp} onClick={() => onMove(-1)} aria-label="Mover para cima" className="grid size-8 place-items-center rounded-full text-chumbo-100/60 hover:text-white disabled:opacity-25">
              <ArrowUp className="size-4" />
            </button>
            <button type="button" disabled={!canMoveDown} onClick={() => onMove(1)} aria-label="Mover para baixo" className="grid size-8 place-items-center rounded-full text-chumbo-100/60 hover:text-white disabled:opacity-25">
              <ArrowDown className="size-4" />
            </button>
          </div>
        )}
      </div>

      {expanded && (
        <div className="flex flex-col gap-4 border-t border-white/5 p-4">
          <Field label="Pergunta" htmlFor={`${id}-label`}>
            <Input id={`${id}-label`} value={question.label} maxLength={200} aria-invalid={!!issue} placeholder="Ex.: Qual sua maior dificuldade esta semana?" disabled={locked} onChange={(e) => onChange({ label: e.target.value })} />
          </Field>
          <Field label="Texto de apoio (opcional)" htmlFor={`${id}-desc`}>
            <Textarea id={`${id}-desc`} rows={2} maxLength={300} value={question.description ?? ""} placeholder="Aparece embaixo da pergunta" disabled={locked} onChange={(e) => onChange({ description: e.target.value })} />
          </Field>
          {hasPlaceholder && (
            <Field label="Placeholder (opcional)" htmlFor={`${id}-ph`}>
              <Input id={`${id}-ph`} value={question.placeholder ?? ""} maxLength={120} disabled={locked} onChange={(e) => onChange({ placeholder: e.target.value })} />
            </Field>
          )}
          {isChoiceType(question.type) && <ChoiceOptionsEditor question={question} onChange={onChange} />}
          {question.type === "RATING" && <RatingEditor question={question} onChange={onChange} />}
          {question.type === "NUMBER" && <NumberEditor question={question} onChange={onChange} />}

          <div className="flex items-center justify-between gap-3 border-t border-white/5 pt-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <Switch checked={question.required} onCheckedChange={(required) => onChange({ required })} disabled={locked} aria-label="Resposta obrigatória" />
              Obrigatória
            </label>
            {!locked && (
              <button type="button" onClick={onDelete} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10">
                <Trash2 className="size-3.5" /> Excluir
              </button>
            )}
          </div>
          {issue && (
            <p role="alert" className="text-sm text-destructive">
              {issue} · não salvo ainda
            </p>
          )}
        </div>
      )}
    </div>
  );
}
