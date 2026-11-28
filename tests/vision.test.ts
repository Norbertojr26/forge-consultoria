import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sumMealItems } from "@/lib/meal-photo";
import { sumMacrosWithPhotos } from "@/lib/diet";

vi.mock("server-only", () => ({}));

const good = { pratos: [{ food: "Arroz branco cozido", grams: 150, kcal: 195, protein: 4, carbs: 42, fat: 0.5 }], confidence: 0.85, notes: "ok" };
const reply = (obj: unknown, wrap = false) =>
  new Response(JSON.stringify({ choices: [{ message: { content: wrap ? "```json\n" + JSON.stringify(obj) + "\n```" : JSON.stringify(obj) } }] }), { status: 200 });

describe("analyzeMealPhoto", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    vi.stubEnv("OPENROUTER_VISION_MODEL", "m/primary");
    vi.stubEnv("OPENROUTER_VISION_FALLBACK_MODEL", "m/fallback");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.test");
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("usa o modelo padrão quando a confiança é boa (e tolera cerca ```json)", async () => {
    fetchMock.mockResolvedValueOnce(reply(good, true));
    const { analyzeMealPhoto } = await import("@/lib/vision");
    const r = await analyzeMealPhoto("data:image/jpeg;base64,AAAA");
    expect(r.model).toBe("m/primary");
    expect(r.items).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers["HTTP-Referer"]).toBe("https://app.test");
    expect(init.headers["X-Title"]).toBe("FORGE Consultoria");
    const body = JSON.parse(init.body);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[1].content[1]).toEqual({ type: "image_url", image_url: { url: "data:image/jpeg;base64,AAAA" } });
  });

  it("cai pro fallback quando a confiança é < 0.6", async () => {
    fetchMock.mockResolvedValueOnce(reply({ ...good, confidence: 0.4 })).mockResolvedValueOnce(reply({ ...good, confidence: 0.8 }));
    const { analyzeMealPhoto } = await import("@/lib/vision");
    const r = await analyzeMealPhoto("data:image/jpeg;base64,AAAA");
    expect(r.model).toBe("m/fallback");
    expect(r.confidence).toBe(0.8);
  });

  it("cai pro fallback quando o JSON é inválido", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "desculpe, não sei" } }] }))).mockResolvedValueOnce(reply(good));
    const { analyzeMealPhoto } = await import("@/lib/vision");
    expect((await analyzeMealPhoto("AAAA")).model).toBe("m/fallback");
  });

  it("foto que não é refeição volta isMeal=false", async () => {
    const none = { pratos: [], confidence: 0, notes: "foto não é refeição" };
    fetchMock.mockImplementation(async () => reply(none));
    const { analyzeMealPhoto } = await import("@/lib/vision");
    const r = await analyzeMealPhoto("data:image/png;base64,AAAA");
    expect(r.isMeal).toBe(false);
  });
});

describe("totais", () => {
  it("sumMealItems arredonda kcal e macros", () => {
    expect(sumMealItems([{ kcal: 195.4, protein: 4, carbs: 42, fat: 0.5 }, { kcal: 100, protein: 20.04, carbs: 0, fat: 1.26 }])).toEqual({
      totalKcal: 295,
      totalProteinG: 24,
      totalCarbsG: 42,
      totalFatG: 1.8,
    });
  });
  it("sumMacrosWithPhotos soma refeições marcadas + fotos", () => {
    const r = sumMacrosWithPhotos([{ kcal: 500, proteinG: 30, carbsG: 50, fatG: 10 }], [{ totalKcal: 300, totalProteinG: 20, totalCarbsG: 30, totalFatG: 5 }]);
    expect(r).toEqual({ kcal: 800, proteinG: 50, carbsG: 80, fatG: 15 });
  });
});
