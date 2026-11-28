import { describe, expect, it } from "vitest";
import {
  dedupeOptionValues,
  endOfDaySP,
  formatAnswer,
  formatDuration,
  isEmptyAnswer,
  normalizeValidations,
  questionCreateSchema,
  questionDefaults,
  questionIssue,
  validateAnswer,
  type QuestionDTO,
} from "@/lib/forms";

const q = (over: Partial<QuestionDTO>): QuestionDTO => ({
  id: "q1",
  order: 0,
  type: "TEXT",
  label: "Pergunta",
  description: null,
  placeholder: null,
  required: true,
  options: [],
  validations: {},
  ...over,
});
const choices = [
  { value: "a", label: "A" },
  { value: "b", label: "B" },
];

describe("validateAnswer", () => {
  it("obrigatória vazia falha; opcional vazia vira null", () => {
    expect(validateAnswer(q({}), "  ").ok).toBe(false);
    expect(validateAnswer(q({ required: false }), "")).toEqual({ ok: true, value: null });
    expect(validateAnswer(q({ type: "MULTI_CHOICE", options: choices }), [])).toMatchObject({ ok: false });
  });

  it("texto é aparado e limitado", () => {
    expect(validateAnswer(q({}), "  oi ")).toEqual({ ok: true, value: "oi" });
    expect(validateAnswer(q({}), "x".repeat(501)).ok).toBe(false);
    expect(validateAnswer(q({ type: "TEXTAREA" }), "x".repeat(501)).ok).toBe(true);
  });

  it("escolhas só aceitam valores das opções", () => {
    const single = q({ type: "SINGLE_CHOICE", options: choices });
    expect(validateAnswer(single, "a").ok).toBe(true);
    expect(validateAnswer(single, "z").ok).toBe(false);
    const multi = q({ type: "MULTI_CHOICE", options: choices });
    expect(validateAnswer(multi, ["a", "b", "a"])).toEqual({ ok: true, value: ["a", "b"] });
    expect(validateAnswer(multi, ["a", "z"]).ok).toBe(false);
  });

  it("rating respeita a escala", () => {
    expect(validateAnswer(q({ type: "RATING", validations: { max: 5 } }), 5).ok).toBe(true);
    expect(validateAnswer(q({ type: "RATING", validations: { max: 5 } }), 6).ok).toBe(false);
    expect(validateAnswer(q({ type: "RATING", validations: { max: 10 } }), 10).ok).toBe(true);
    expect(validateAnswer(q({ type: "RATING", validations: { max: 10 } }), 2.5).ok).toBe(false);
  });

  it("número: limites e casas decimais", () => {
    const n = q({ type: "NUMBER", validations: { min: 30, max: 200, decimals: 1, unit: "kg" } });
    expect(validateAnswer(n, 80.5).ok).toBe(true);
    expect(validateAnswer(n, 80.55)).toMatchObject({ ok: false });
    expect(validateAnswer(n, 20)).toMatchObject({ ok: false, error: "O mínimo é 30 kg" });
    expect(validateAnswer(n, 201).ok).toBe(false);
    expect(validateAnswer(n, "80").ok).toBe(false);
    expect(validateAnswer(n, Number.NaN).ok).toBe(false);
    expect(validateAnswer(q({ type: "NUMBER", validations: { decimals: 0 } }), 1.5).ok).toBe(false);
    // 0.1 + 0.2 não deve reprovar por ruído de ponto flutuante
    expect(validateAnswer(q({ type: "NUMBER", validations: { decimals: 1 } }), 0.1 + 0.2).ok).toBe(true);
  });

  it("data, sim/não e foto", () => {
    expect(validateAnswer(q({ type: "DATE" }), "2026-02-28").ok).toBe(true);
    expect(validateAnswer(q({ type: "DATE" }), "2026-02-30").ok).toBe(false);
    expect(validateAnswer(q({ type: "DATE" }), "28/02/2026").ok).toBe(false);
    expect(validateAnswer(q({ type: "YES_NO" }), false)).toEqual({ ok: true, value: false });
    expect(validateAnswer(q({ type: "YES_NO" }), "sim").ok).toBe(false);
    expect(validateAnswer(q({ type: "FILE_UPLOAD" }), { key: "forms/u/a/q.jpg" }).ok).toBe(true);
    expect(validateAnswer(q({ type: "FILE_UPLOAD" }), { nope: 1 }).ok).toBe(false);
  });
});

describe("questionIssue", () => {
  it("exige texto e ao menos 2 opções distintas nas escolhas", () => {
    expect(questionIssue({ type: "TEXT", label: " " })).toMatch(/texto/);
    expect(questionIssue({ type: "SINGLE_CHOICE", label: "x", options: [choices[0]] })).toMatch(/2 opções/);
    expect(questionIssue({ type: "SINGLE_CHOICE", label: "x", options: [choices[0], { value: "c", label: "a" }] })).toMatch(/repetidas/);
    expect(questionIssue({ type: "SINGLE_CHOICE", label: "x", options: choices })).toBeNull();
    expect(questionIssue({ type: "NUMBER", label: "x", validations: { min: 10, max: 1 } })).toMatch(/mínimo/);
  });

  it("os valores padrão de cada tipo já são válidos", () => {
    for (const t of ["TEXT", "TEXTAREA", "SINGLE_CHOICE", "MULTI_CHOICE", "RATING", "NUMBER", "DATE", "FILE_UPLOAD", "YES_NO"] as const) {
      const d = questionCreateSchema.parse(questionDefaults(t));
      expect(questionIssue({ type: t, label: d.label, options: d.options, validations: d.validations })).toBeNull();
    }
  });
});

describe("helpers", () => {
  it("normaliza validações por tipo", () => {
    expect(normalizeValidations("RATING", { max: 7 })).toEqual({ max: 5 });
    expect(normalizeValidations("RATING", { max: 10 })).toEqual({ max: 10 });
    expect(normalizeValidations("NUMBER", { unit: " kg ", min: 1, decimals: 9, lixo: true })).toEqual({ unit: "kg", min: 1, decimals: 4 });
    expect(normalizeValidations("TEXT", { max: 1 })).toEqual({});
  });

  it("dedupeOptionValues garante valores únicos", () => {
    const out = dedupeOptionValues([
      { value: "a", label: " X " },
      { value: "a", label: "Y" },
      { value: "", label: "Z" },
    ]);
    expect(new Set(out.map((o) => o.value)).size).toBe(3);
    expect(out[0].label).toBe("X");
  });

  it("formata respostas", () => {
    expect(formatAnswer(q({ type: "SINGLE_CHOICE", options: choices }), "b")).toBe("B");
    expect(formatAnswer(q({ type: "MULTI_CHOICE", options: choices }), ["a", "b"])).toBe("A, B");
    expect(formatAnswer(q({ type: "RATING", validations: { max: 10 } }), 7)).toBe("7 / 10");
    expect(formatAnswer(q({ type: "NUMBER", validations: { unit: "kg" } }), 80.5)).toBe("80,5 kg");
    expect(formatAnswer(q({ type: "DATE" }), "2026-02-28")).toBe("28/02/2026");
    expect(formatAnswer(q({ type: "YES_NO" }), false)).toBe("Não");
    expect(formatAnswer(q({}), null)).toBe("—");
  });

  it("isEmptyAnswer, duração e prazo", () => {
    expect(isEmptyAnswer(false)).toBe(false);
    expect(isEmptyAnswer(0)).toBe(false);
    expect(isEmptyAnswer([])).toBe(true);
    expect(formatDuration(75)).toBe("1min 15s");
    expect(formatDuration(null)).toBe("—");
    expect(endOfDaySP("2026-12-01").toISOString()).toBe("2026-12-02T02:59:59.000Z");
  });
});
