import { describe, expect, it } from "vitest";
import { parseReps } from "@/lib/exercise-parse";

const barra = { equipment: "barra fixa", name: "Barra fixa pronada", instructions: null };
const supino = { equipment: "barra", name: "Supino reto", instructions: null };

describe("parseReps", () => {
  it("faixa / número usa o menor valor e kg normal", () => {
    for (const [r, v] of [["7-9", "7"], ["10-12", "10"], ["12", "12"]]) {
      const p = parseReps(r, supino);
      expect(p.displayReps).toBe(v);
      expect(p.displayKg).toBeNull();
      expect(p.isHold).toBe(false);
    }
  });
  it("até a falha", () => {
    const p = parseReps("até a falha", supino);
    expect(p).toMatchObject({ displayReps: "falha", isFailure: true, displayKg: null });
  });
  it("isometria bodyweight", () => {
    const p = parseReps("pendurar 20-30s", barra);
    expect(p).toMatchObject({ displayReps: "1", isHold: true, holdSeconds: "20-30s", displayKg: "peso do corpo" });
  });
  it("isometria com carga mantém kg normal", () => {
    expect(parseReps("pendurar 20s", barra, 10).displayKg).toBeNull();
    expect(parseReps("segurar 30 segundos", supino)).toMatchObject({ isHold: true, holdSeconds: "30s", displayKg: null });
  });
  it("movimento contado", () => {
    expect(parseReps("10 rotações", supino)).toMatchObject({ displayReps: "10", unit: "rotações", isHold: false });
  });
  it("myo reps", () => {
    const p = parseReps("Myo Reps 12+4+4+4", supino);
    expect(p.sequence).toEqual([12, 4, 4, 4]);
    expect(p.displayReps).toBe("12");
  });
  it("detecta peso do corpo pelo nome e equipamento nulo/vazio", () => {
    expect(parseReps("pendurar 20s", { equipment: "x", name: "Prancha" }).displayKg).toBe("peso do corpo");
    expect(parseReps("30s", { equipment: null, name: "Qualquer" }).displayKg).toBe("peso do corpo");
    expect(parseReps("30s", { equipment: "", name: "Qualquer" }).displayKg).toBe("peso do corpo");
  });
});
