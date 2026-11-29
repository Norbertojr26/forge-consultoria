/** Interpreta o campo livre `reps` (vindo do treinador/PDF) para exibição no player. */

export type ParseExercise = {
  equipment?: string | null;
  name?: string | null;
  instructions?: string | null;
};

export type ParsedReps = {
  /** Valor para o campo de repetições (ex.: "8", "1", "falha"). */
  displayReps: string;
  /** "peso do corpo" quando aplicável; null = campo de carga normal. */
  displayKg: string | null;
  /** Isometria/duração (ex.: "pendurar 20-30s"). */
  isHold: boolean;
  /** Tempo da isometria (ex.: "20-30s"). */
  holdSeconds?: string;
  /** Myo reps: repetições de cada mini-série. */
  sequence?: number[];
  /** Falha (AMRAP). */
  isFailure?: boolean;
  /** Rótulo no lugar de "reps" (ex.: "rotações"). */
  unit?: string;
};

export const BODYWEIGHT_LABEL = "peso do corpo";

const norm = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

const BW_EQUIPMENT = new Set(["", "barra fixa", "paralelas", "anel", "aneis", "argolas"]);
const BW_NAMES = /\b(barra fixa|prancha|flexao|flexoes|pull[- ]?up|push[- ]?up|chin[- ]?up|dip|dips|mergulho|peso corporal|peso do corpo|corporal)\b/;

export function isBodyweight(ex: ParseExercise, loadKg: number | null = null): boolean {
  if (loadKg !== null) return false;
  const eq = norm(ex.equipment);
  if (BW_EQUIPMENT.has(eq) || eq.includes("corporal") || eq.includes("peso do corpo")) return true;
  return BW_NAMES.test(norm(ex.name)) || BW_NAMES.test(norm(ex.instructions));
}

export function parseReps(reps: string, exercise: ParseExercise = {}, loadKg: number | null = null): ParsedReps {
  const raw = norm(reps);
  const kgBody = isBodyweight(exercise, loadKg) ? BODYWEIGHT_LABEL : null;
  const base = { displayKg: null, isHold: false } as const;

  // Myo reps / sequência "12+4+4+4"
  const seq = raw.match(/\d+(?:\s*\+\s*\d+)+/);
  if (seq || raw.includes("myo")) {
    const sequence = seq ? seq[0].split("+").map((n) => parseInt(n, 10)) : undefined;
    const first = sequence?.[0] ?? raw.match(/\d+/)?.[0];
    return { ...base, displayReps: first != null ? String(first) : "", sequence };
  }

  // Falha
  if (/\b(falha|amrap|max(imo)?)\b/.test(raw) && !/\d/.test(raw)) {
    return { ...base, displayReps: "falha", isFailure: true };
  }

  // Isometria / duração: "20-30s", "30 seg", "45 segundos", "1 min"
  const hold = raw.match(/(\d+(?:\s*[-–a]\s*\d+)?)\s*(s|seg|segs|segundo|segundos|min|minutos?)\b/);
  if (hold) {
    const unit = hold[2].startsWith("m") ? "min" : "s";
    return {
      displayReps: "1",
      displayKg: kgBody,
      isHold: true,
      holdSeconds: `${hold[1].replace(/\s+/g, "").replace("a", "-")}${unit}`,
    };
  }

  // Número / faixa, possivelmente com rótulo ("10 rotações")
  const num = raw.match(/(\d+)(?:\s*[-–a]\s*\d+)?\s*([a-z]+)?/);
  if (num) {
    const word = num[2];
    const unit = word && !/^(reps?|repeticoes|x|vezes)$/.test(word) ? word : undefined;
    const label = unit ? reps.toLowerCase().match(/\d+(?:\s*[-–a]\s*\d+)?\s*([\p{L}]+)/u)?.[1] : undefined;
    return { ...base, displayReps: num[1], ...(label ? { unit: label } : {}) };
  }

  return { ...base, displayReps: "" };
}
