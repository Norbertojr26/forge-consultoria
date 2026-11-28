import { z } from "zod";

/**
 * Tipos, schemas e regras puras do construtor de formulários.
 * Compartilhado entre servidor (ações, rotas) e cliente (builder, player).
 */

export const QUESTION_TYPES = [
  "TEXT",
  "TEXTAREA",
  "SINGLE_CHOICE",
  "MULTI_CHOICE",
  "RATING",
  "NUMBER",
  "DATE",
  "FILE_UPLOAD",
  "YES_NO",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_META: Record<QuestionType, { label: string; hint: string }> = {
  TEXT: { label: "Texto curto", hint: "Resposta de uma linha" },
  TEXTAREA: { label: "Texto longo", hint: "Parágrafo livre" },
  SINGLE_CHOICE: { label: "Escolha única", hint: "Uma opção entre várias" },
  MULTI_CHOICE: { label: "Múltipla escolha", hint: "Uma ou mais opções" },
  RATING: { label: "Avaliação", hint: "Escala de 1 a 5 ou 1 a 10" },
  NUMBER: { label: "Número", hint: "Com unidade e limites" },
  DATE: { label: "Data", hint: "Seletor de data" },
  FILE_UPLOAD: { label: "Foto", hint: "Upload ou câmera" },
  YES_NO: { label: "Sim / Não", hint: "Dois botões grandes" },
};

export const isChoiceType = (t: QuestionType) => t === "SINGLE_CHOICE" || t === "MULTI_CHOICE";

export type QuestionOption = { value: string; label: string };
/** RATING usa `max` (5|10); NUMBER usa unit/min/max/decimals. */
export type QuestionValidations = { max?: number; min?: number; unit?: string; decimals?: number };

/** Pergunta já normalizada (o JSON do banco vira options/validations tipados). */
export type QuestionDTO = {
  id: string;
  order: number;
  type: QuestionType;
  label: string;
  description: string | null;
  placeholder: string | null;
  required: boolean;
  options: QuestionOption[];
  validations: QuestionValidations;
};

/** boolean = YES_NO, {key} = FILE_UPLOAD (chave do objeto no bucket). */
export type AnswerValue = string | number | boolean | string[] | { key: string };

export type DataResult<T> = { ok: true; data: T } | { ok: false; error: string };

export const MAX_FORM_PHOTO_BYTES = 10 * 1024 * 1024;
export const NUMBER_UNITS = ["kg", "cm", "min", "%", "h"] as const;

// ─── Normalização do JSON do banco ───────────────────────────

export function normalizeOptions(raw: unknown): QuestionOption[] {
  if (!Array.isArray(raw)) return [];
  const out: QuestionOption[] = [];
  for (const o of raw) {
    if (o && typeof o === "object" && "label" in o && typeof o.label === "string") {
      const value = "value" in o && typeof o.value === "string" && o.value ? o.value : `o${out.length + 1}`;
      out.push({ value, label: o.label });
    }
  }
  return out;
}

export function normalizeValidations(type: QuestionType, raw: unknown): QuestionValidations {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  if (type === "RATING") return { max: r.max === 10 ? 10 : 5 };
  if (type === "NUMBER") {
    const v: QuestionValidations = {};
    if (typeof r.unit === "string" && r.unit.trim()) v.unit = r.unit.trim();
    const min = num(r.min);
    const max = num(r.max);
    const decimals = num(r.decimals);
    if (min !== undefined) v.min = min;
    if (max !== undefined) v.max = max;
    if (decimals !== undefined) v.decimals = Math.min(4, Math.max(0, Math.round(decimals)));
    return v;
  }
  return {};
}

type QuestionRow = {
  id: string;
  order: number;
  type: string;
  label: string;
  description: string | null;
  placeholder: string | null;
  required: boolean;
  options: unknown;
  validations: unknown;
};

export function toQuestionDTO(q: QuestionRow): QuestionDTO {
  const type = q.type as QuestionType;
  return {
    id: q.id,
    order: q.order,
    type,
    label: q.label,
    description: q.description,
    placeholder: q.placeholder,
    required: q.required,
    options: isChoiceType(type) ? normalizeOptions(q.options) : [],
    validations: normalizeValidations(type, q.validations),
  };
}

// ─── Schemas de entrada das ações ────────────────────────────

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres`)
    .nullish()
    .transform((v) => (v ? v : null));

export const formInputSchema = z.object({
  title: z.string().trim().min(1, "Dê um título ao formulário").max(120, "Título com no máximo 120 caracteres"),
  description: optionalText(500),
});
export const formUpdateSchema = formInputSchema.partial();

const optionSchema = z.object({
  value: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1, "Toda opção precisa de um texto").max(120, "Opção com no máximo 120 caracteres"),
});

const validationsSchema = z
  .object({
    max: z.number().finite().optional(),
    min: z.number().finite().optional(),
    unit: z.string().trim().max(12).optional(),
    decimals: z.number().int().min(0).max(4).optional(),
  })
  .strict();

export const questionFields = {
  label: z.string().trim().min(1, "A pergunta precisa de um texto").max(200, "Pergunta com no máximo 200 caracteres"),
  description: optionalText(300),
  placeholder: optionalText(120),
  required: z.boolean(),
  options: z.array(optionSchema).max(20, "No máximo 20 opções").nullish(),
  validations: validationsSchema.nullish(),
};

export const questionCreateSchema = z.object({ type: z.enum(QUESTION_TYPES), ...questionFields });
export const questionUpdateSchema = z.object(questionFields).partial();

export type QuestionCreateInput = z.input<typeof questionCreateSchema>;
export type QuestionUpdateInput = z.input<typeof questionUpdateSchema>;

/** Regras que dependem do tipo (opções mínimas, limites). Devolve a 1ª falha ou null. */
export function questionIssue(q: {
  type: QuestionType;
  label: string;
  options?: QuestionOption[] | null;
  validations?: QuestionValidations | null;
}): string | null {
  if (!q.label.trim()) return "A pergunta precisa de um texto";
  if (isChoiceType(q.type)) {
    const opts = q.options ?? [];
    if (opts.length < 2) return "Adicione ao menos 2 opções";
    if (opts.some((o) => !o.label.trim())) return "Toda opção precisa de um texto";
    const labels = opts.map((o) => o.label.trim().toLowerCase());
    if (new Set(labels).size !== labels.length) return "Há opções repetidas";
  }
  if (q.type === "RATING") {
    const max = q.validations?.max;
    if (max !== undefined && max !== 5 && max !== 10) return "A escala deve ir até 5 ou 10";
  }
  if (q.type === "NUMBER") {
    const { min, max } = q.validations ?? {};
    if (min !== undefined && max !== undefined && min > max) return "O mínimo não pode ser maior que o máximo";
  }
  return null;
}

/** Garante `value` único e não vazio em cada opção. */
export function dedupeOptionValues(options: QuestionOption[]): QuestionOption[] {
  const seen = new Set<string>();
  return options.map((o, i) => {
    const base = o.value || `o${i + 1}`;
    let value = base;
    let n = 1;
    while (seen.has(value)) value = `${base}_${++n}`;
    seen.add(value);
    return { value, label: o.label.trim() };
  });
}

/** Valores iniciais ao adicionar uma pergunta de cada tipo. */
export function questionDefaults(type: QuestionType): QuestionCreateInput {
  const base = { type, label: "Nova pergunta", required: true } satisfies QuestionCreateInput;
  switch (type) {
    case "SINGLE_CHOICE":
    case "MULTI_CHOICE":
      return {
        ...base,
        options: [
          { value: "a1", label: "Opção 1" },
          { value: "a2", label: "Opção 2" },
        ],
      };
    case "RATING":
      return { ...base, validations: { max: 5 } };
    case "NUMBER":
      return { ...base, validations: { decimals: 1 } };
    default:
      return base;
  }
}

// ─── Respostas ───────────────────────────────────────────────

export const isEmptyAnswer = (v: unknown) =>
  v === undefined || v === null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);

/** Valida (e normaliza) a resposta de uma pergunta. `value: null` = sem resposta (pergunta opcional). */
export function validateAnswer(
  q: Pick<QuestionDTO, "type" | "required" | "options" | "validations">,
  raw: unknown,
): { ok: true; value: AnswerValue | null } | { ok: false; error: string } {
  if (isEmptyAnswer(raw)) {
    return q.required ? { ok: false, error: "Essa pergunta é obrigatória" } : { ok: true, value: null };
  }
  const bad = (error: string) => ({ ok: false as const, error });

  switch (q.type) {
    case "TEXT":
    case "TEXTAREA": {
      if (typeof raw !== "string") return bad("Resposta inválida");
      const max = q.type === "TEXT" ? 500 : 5000;
      const v = raw.trim();
      return v.length > max ? bad(`Máximo de ${max} caracteres`) : { ok: true, value: v };
    }
    case "SINGLE_CHOICE": {
      if (typeof raw !== "string" || !q.options.some((o) => o.value === raw)) return bad("Escolha uma das opções");
      return { ok: true, value: raw };
    }
    case "MULTI_CHOICE": {
      if (!Array.isArray(raw) || raw.some((x) => typeof x !== "string")) return bad("Resposta inválida");
      const picked = [...new Set(raw as string[])];
      if (picked.some((p) => !q.options.some((o) => o.value === p))) return bad("Escolha apenas entre as opções");
      return { ok: true, value: picked };
    }
    case "RATING": {
      const max = q.validations.max === 10 ? 10 : 5;
      if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1 || raw > max) return bad(`Escolha uma nota de 1 a ${max}`);
      return { ok: true, value: raw };
    }
    case "NUMBER": {
      if (typeof raw !== "number" || !Number.isFinite(raw)) return bad("Informe um número válido");
      const { min, max, decimals = 2, unit } = q.validations;
      const factor = 10 ** decimals;
      if (Math.abs(raw * factor - Math.round(raw * factor)) > 1e-6) {
        return bad(decimals === 0 ? "Use um número inteiro" : `No máximo ${decimals} casa${decimals > 1 ? "s" : ""} decimal${decimals > 1 ? "is" : ""}`);
      }
      const suffix = unit ? ` ${unit}` : "";
      if (min !== undefined && raw < min) return bad(`O mínimo é ${min}${suffix}`);
      if (max !== undefined && raw > max) return bad(`O máximo é ${max}${suffix}`);
      return { ok: true, value: raw };
    }
    case "DATE": {
      if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return bad("Informe uma data válida");
      const d = new Date(`${raw}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return bad("Informe uma data válida");
      return { ok: true, value: raw };
    }
    case "FILE_UPLOAD": {
      const key = raw && typeof raw === "object" && "key" in raw ? (raw as { key: unknown }).key : null;
      if (typeof key !== "string" || !key || key.length > 300) return bad("Envie uma foto");
      return { ok: true, value: { key } };
    }
    case "YES_NO": {
      if (typeof raw !== "boolean") return bad("Escolha Sim ou Não");
      return { ok: true, value: raw };
    }
  }
}

const numberFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });

/** Texto legível da resposta (visualização do treinador/aluno). Fotos retornam "Foto enviada". */
export function formatAnswer(q: Pick<QuestionDTO, "type" | "options" | "validations">, value: unknown): string {
  if (isEmptyAnswer(value)) return "—";
  switch (q.type) {
    case "SINGLE_CHOICE":
      return q.options.find((o) => o.value === value)?.label ?? String(value);
    case "MULTI_CHOICE":
      return Array.isArray(value) ? value.map((v) => q.options.find((o) => o.value === v)?.label ?? String(v)).join(", ") : String(value);
    case "RATING":
      return `${value} / ${q.validations.max === 10 ? 10 : 5}`;
    case "NUMBER":
      return typeof value === "number" ? `${numberFmt.format(value)}${q.validations.unit ? ` ${q.validations.unit}` : ""}` : String(value);
    case "DATE": {
      const [y, m, d] = String(value).split("-");
      return y && m && d ? `${d}/${m}/${y}` : String(value);
    }
    case "FILE_UPLOAD":
      return "Foto enviada";
    case "YES_NO":
      return value === true ? "Sim" : value === false ? "Não" : "—";
    default:
      return String(value);
  }
}

export function fileKeyOf(value: unknown): string | null {
  return value && typeof value === "object" && "key" in value && typeof (value as { key: unknown }).key === "string"
    ? (value as { key: string }).key
    : null;
}

/** Prefixo de chave que o aluno pode referenciar nas respostas de uma atribuição. */
export const formUploadPrefix = (userId: string, assignmentId: string) => `forms/${userId}/${assignmentId}/`;

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}min ${s}s` : `${m}min`;
}

/** Converte "yyyy-mm-dd" em fim do dia em São Paulo (UTC-3, sem horário de verão desde 2019). */
export const endOfDaySP = (yyyyMmDd: string) => new Date(`${yyyyMmDd}T23:59:59-03:00`);
