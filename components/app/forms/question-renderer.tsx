"use client";

import { motion } from "framer-motion";
import { Camera, Check, ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fileKeyOf, type QuestionDTO } from "@/lib/forms";
import { cn } from "@/lib/utils";

/** Cada tipo de pergunta tem seu próprio componente; `QuestionRenderer` escolhe pelo `type`. */

export type RendererProps = {
  question: QuestionDTO;
  value: unknown;
  onChange: (value: unknown) => void;
  /** Enter dentro de um controle de seleção: o player avança. */
  onEnter?: () => void;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Envia a foto e devolve a chave no bucket. Sem ele (preview) o upload fica desativado. */
  upload?: (file: File) => Promise<string>;
};

const bigField =
  "h-auto rounded-none border-0 border-b-2 border-white/20 bg-transparent px-0 py-3 text-2xl shadow-none focus-visible:border-orange focus-visible:ring-0 sm:text-4xl md:text-4xl dark:bg-transparent";

function enterKey(onEnter?: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing && onEnter) {
      e.preventDefault();
      onEnter();
    }
  };
}

export function TextQuestion({ question, value, onChange, autoFocus, disabled }: RendererProps) {
  return (
    <Input
      autoFocus={autoFocus}
      disabled={disabled}
      maxLength={500}
      value={typeof value === "string" ? value : ""}
      placeholder={question.placeholder ?? "Digite sua resposta…"}
      onChange={(e) => onChange(e.target.value)}
      aria-label={question.label}
      className={bigField}
    />
  );
}

export function TextareaQuestion({ question, value, onChange, autoFocus, disabled }: RendererProps) {
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        autoFocus={autoFocus}
        disabled={disabled}
        maxLength={5000}
        rows={3}
        value={typeof value === "string" ? value : ""}
        placeholder={question.placeholder ?? "Escreva aqui…"}
        onChange={(e) => onChange(e.target.value)}
        aria-label={question.label}
        className={cn(bigField, "min-h-28 resize-none text-xl sm:text-2xl md:text-2xl")}
      />
      <p className="label-mono">Shift + Enter quebra a linha · Ctrl + Enter avança</p>
    </div>
  );
}

function OptionCard({
  selected,
  letter,
  label,
  role,
  onClick,
  onEnter,
  disabled,
  autoFocus,
}: {
  selected: boolean;
  letter: string;
  label: string;
  role: "radio" | "checkbox";
  onClick: () => void;
  onEnter?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <motion.button
      type="button"
      role={role}
      aria-checked={selected}
      disabled={disabled}
      autoFocus={autoFocus}
      whileHover={disabled ? undefined : { x: 6 }}
      whileTap={disabled ? undefined : { scale: 0.985 }}
      onClick={(e) => {
        onClick();
        e.currentTarget.blur(); // Enter depois do clique avança em vez de repetir o clique
      }}
      onKeyDown={enterKey(onEnter)}
      className={cn(
        "flex w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left text-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-orange/60",
        selected ? "border-orange bg-orange/15 text-white" : "border-white/10 bg-white/[0.03] text-chumbo-100 hover:border-orange/50 hover:text-white",
      )}
    >
      <span
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-lg border font-mono text-xs transition-colors",
          selected ? "border-orange bg-orange text-black" : "border-white/20 text-chumbo-100/70",
        )}
      >
        {selected ? <Check className="size-4" /> : letter}
      </span>
      <span className="min-w-0 flex-1 break-words">{label}</span>
    </motion.button>
  );
}

const LETTERS = "ABCDEFGHIJKLMNOPQRST";

export function SingleChoiceQuestion({ question, value, onChange, onEnter, disabled }: RendererProps) {
  return (
    <div role="radiogroup" aria-label={question.label} className="flex flex-col gap-2.5">
      {question.options.map((o, i) => (
        <OptionCard
          key={o.value}
          role="radio"
          letter={LETTERS[i] ?? "•"}
          label={o.label}
          selected={value === o.value}
          onClick={() => onChange(o.value)}
          onEnter={onEnter}
          disabled={disabled}
        />
      ))}
    </div>
  );
}

export function MultiChoiceQuestion({ question, value, onChange, onEnter, disabled }: RendererProps) {
  const picked = Array.isArray(value) ? (value as string[]) : [];
  const toggle = (v: string) => onChange(picked.includes(v) ? picked.filter((p) => p !== v) : [...picked, v]);
  return (
    <div role="group" aria-label={question.label} className="flex flex-col gap-2.5">
      {question.options.map((o, i) => (
        <OptionCard
          key={o.value}
          role="checkbox"
          letter={LETTERS[i] ?? "•"}
          label={o.label}
          selected={picked.includes(o.value)}
          onClick={() => toggle(o.value)}
          onEnter={onEnter}
          disabled={disabled}
        />
      ))}
      <p className="label-mono mt-1">Escolha quantas quiser</p>
    </div>
  );
}

export function RatingQuestion({ question, value, onChange, onEnter, disabled }: RendererProps) {
  const max = question.validations.max === 10 ? 10 : 5;
  return (
    <div role="radiogroup" aria-label={question.label} className="flex flex-wrap gap-3">
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
        const selected = value === n;
        return (
          <motion.button
            key={n}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`Nota ${n}`}
            disabled={disabled}
            whileHover={disabled ? undefined : { scale: 1.15 }}
            whileTap={disabled ? undefined : { scale: 0.95 }}
            onClick={(e) => {
              onChange(n);
              e.currentTarget.blur();
            }}
            onKeyDown={enterKey(onEnter)}
            className={cn(
              "grid size-14 place-items-center rounded-full border text-xl font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-orange/60",
              selected ? "glow border-orange bg-orange text-black" : "border-white/15 bg-white/[0.03] text-chumbo-100 hover:border-orange hover:text-white",
            )}
          >
            {n}
          </motion.button>
        );
      })}
    </div>
  );
}

export function NumberQuestion({ question, value, onChange, autoFocus, disabled }: RendererProps) {
  const { unit, min, max, decimals = 2 } = question.validations;
  // O texto digitado fica local ("80," ainda não é número); o player recebe número ou o texto inválido
  const [text, setText] = useState(typeof value === "number" ? String(value).replace(".", ",") : typeof value === "string" ? value : "");
  return (
    <div className="flex items-end gap-3">
      <Input
        autoFocus={autoFocus}
        disabled={disabled}
        inputMode={decimals === 0 && (min === undefined || min >= 0) ? "numeric" : "decimal"}
        value={text}
        placeholder={question.placeholder ?? "0"}
        aria-label={question.label}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.,-]/g, "");
          setText(raw);
          if (raw.trim() === "") return onChange(undefined);
          const n = Number(raw.replace(",", "."));
          onChange(Number.isFinite(n) && /^-?\d*[.,]?\d+$/.test(raw.trim()) ? n : raw);
        }}
        className={cn(bigField, "max-w-[14rem]")}
      />
      {unit && <span className="pb-3 font-mono text-xl text-chumbo-100/70 sm:text-2xl">{unit}</span>}
      {(min !== undefined || max !== undefined) && (
        <span className="label-mono pb-4">
          {min !== undefined && max !== undefined ? `${min}–${max}` : min !== undefined ? `mín. ${min}` : `máx. ${max}`}
        </span>
      )}
    </div>
  );
}

export function DateQuestion({ question, value, onChange, autoFocus, disabled }: RendererProps) {
  return (
    <Input
      type="date"
      autoFocus={autoFocus}
      disabled={disabled}
      value={typeof value === "string" ? value : ""}
      min="1900-01-01"
      max="2100-12-31"
      aria-label={question.label}
      onChange={(e) => onChange(e.target.value)}
      className={cn(bigField, "max-w-[18rem] scheme-dark")}
    />
  );
}

export function YesNoQuestion({ question, value, onChange, onEnter, disabled }: RendererProps) {
  return (
    <div role="radiogroup" aria-label={question.label} className="grid max-w-md grid-cols-2 gap-4">
      {([true, false] as const).map((opt) => {
        const selected = value === opt;
        return (
          <motion.button
            key={String(opt)}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            whileHover={disabled ? undefined : { scale: 1.03 }}
            whileTap={disabled ? undefined : { scale: 0.97 }}
            onClick={(e) => {
              onChange(opt);
              e.currentTarget.blur();
            }}
            onKeyDown={enterKey(onEnter)}
            className={cn(
              "rounded-3xl border px-6 py-8 text-2xl font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-orange/60",
              selected ? "glow border-orange bg-orange text-black" : "border-white/10 bg-white/[0.03] text-chumbo-100 hover:border-orange/60 hover:text-white",
            )}
          >
            {opt ? "Sim" : "Não"}
          </motion.button>
        );
      })}
    </div>
  );
}

export function FileQuestion({ value, onChange, disabled, upload }: RendererProps) {
  const uid = useId();
  const pickRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const stored = fileKeyOf(value);
  const locked = disabled || !upload || busy;

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function handle(file: File | null | undefined) {
    if (!file || !upload) return;
    if (!file.type.startsWith("image/")) return setError("Envie uma imagem (JPG, PNG ou WEBP)");
    setError(null);
    setBusy(true);
    try {
      const key = await upload(file);
      setPreview(URL.createObjectURL(file));
      onChange({ key });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar a foto");
    } finally {
      setBusy(false);
    }
  }

  const hasPhoto = !!stored;
  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!locked) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!locked) void handle(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "relative flex min-h-56 flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl border-2 border-dashed p-6 text-center transition-colors",
          dragging ? "border-orange bg-orange/10" : hasPhoto ? "border-orange/60" : "border-white/20 bg-white/[0.02]",
        )}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob local, sem otimização do next/image
          <img src={preview} alt="Prévia da foto enviada" className="max-h-72 rounded-2xl object-contain" />
        ) : hasPhoto ? (
          <div className="flex flex-col items-center gap-2 text-chumbo-100">
            <span className="grid size-12 place-items-center rounded-full bg-orange text-black">
              <Check className="size-6" />
            </span>
            Foto já enviada
          </div>
        ) : (
          <>
            <ImagePlus className="size-10 text-chumbo-100/60" aria-hidden />
            <p className="text-chumbo-100">Arraste uma foto aqui ou escolha abaixo</p>
          </>
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-black/60">
            <Loader2 className="size-8 animate-spin text-orange" aria-label="Enviando" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={locked}
          onClick={() => cameraRef.current?.click()}
          className="glow flex items-center gap-2 rounded-full bg-orange px-5 py-3 font-mono text-xs tracking-[0.14em] text-black uppercase disabled:opacity-50"
        >
          <Camera className="size-4" /> Tirar foto
        </button>
        <button
          type="button"
          disabled={locked}
          onClick={() => pickRef.current?.click()}
          className="flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 font-mono text-xs tracking-[0.14em] uppercase hover:border-white/40 disabled:opacity-50"
        >
          <ImagePlus className="size-4" /> {hasPhoto ? "Trocar foto" : "Escolher da galeria"}
        </button>
        {hasPhoto && !locked && (
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              onChange(undefined);
            }}
            className="flex items-center gap-2 rounded-full px-4 py-3 font-mono text-xs tracking-[0.14em] text-chumbo-100/70 uppercase hover:text-white"
          >
            <X className="size-4" /> Remover
          </button>
        )}
      </div>
      {!upload && <p className="label-mono">Pré-visualização: o envio de fotos fica ativo para o aluno</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <input
        ref={pickRef}
        id={`${uid}-pick`}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void handle(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraRef}
        id={`${uid}-camera`}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void handle(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function QuestionRenderer(props: RendererProps) {
  switch (props.question.type) {
    case "TEXT":
      return <TextQuestion {...props} />;
    case "TEXTAREA":
      return <TextareaQuestion {...props} />;
    case "SINGLE_CHOICE":
      return <SingleChoiceQuestion {...props} />;
    case "MULTI_CHOICE":
      return <MultiChoiceQuestion {...props} />;
    case "RATING":
      return <RatingQuestion {...props} />;
    case "NUMBER":
      return <NumberQuestion {...props} />;
    case "DATE":
      return <DateQuestion {...props} />;
    case "FILE_UPLOAD":
      return <FileQuestion {...props} />;
    case "YES_NO":
      return <YesNoQuestion {...props} />;
  }
}

/** Cabeçalho da pergunta (número, enunciado, texto de apoio), igual no player e no preview. */
export function QuestionHeader({ question, index, total }: { question: Pick<QuestionDTO, "label" | "description" | "required">; index: number; total?: number }) {
  return (
    <header className="flex flex-col gap-3">
      <p className="label-mono text-orange">
        {String(index + 1).padStart(2, "0")}
        {total ? ` / ${String(total).padStart(2, "0")}` : ""}
        {!question.required && <span className="ml-3 text-chumbo-100/60">opcional</span>}
      </p>
      <h2 className="font-[family-name:var(--font-archivo-black)] text-2xl leading-tight tracking-tight break-words sm:text-4xl">
        {question.label || "Sua pergunta aparece aqui"}
        {question.required && <span className="ml-1 text-orange">*</span>}
      </h2>
      {question.description && <p className="text-base text-chumbo-100/70 sm:text-lg">{question.description}</p>}
    </header>
  );
}
