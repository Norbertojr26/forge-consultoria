"use client";

import { AlertTriangle, Camera, ImageIcon, Loader2, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { compressImage } from "@/components/aluno/compress-image";
import { CardLabel, GlassCard } from "@/components/app/glass-card";
import { discardMealPhoto, confirmMealPhoto } from "@/lib/actions/meal-photo";
import { MEAL_SLOTS, type MealPhotoItem } from "@/lib/meal-photo";
import { cn } from "@/lib/utils";

export type InitialMealPhoto = {
  id: string;
  photoUrl: string | null;
  confidence: number | null;
  aiNotes: string | null;
  items: MealPhotoItem[];
  mealSlot: string | null;
  notes: string;
  confirmed: boolean;
};

/** Linha editável: campos como texto (digitação livre) + valores-base para escalar pelas gramas. */
type Row = {
  key: string;
  food: string;
  grams: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  base: { grams: number; kcal: number; protein: number; carbs: number; fat: number } | null;
};

const toNum = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const fmt1 = (n: number) => String(Math.round(n * 10) / 10);
let seq = 0;
const nextKey = () => `r${++seq}`;

const toRow = (i: MealPhotoItem): Row => ({
  key: nextKey(),
  food: i.food,
  grams: fmt1(i.grams),
  kcal: String(Math.round(i.kcal)),
  protein: fmt1(i.protein),
  carbs: fmt1(i.carbs),
  fat: fmt1(i.fat),
  base: i.grams > 0 ? { grams: i.grams, kcal: i.kcal, protein: i.protein, carbs: i.carbs, fat: i.fat } : null,
});
const emptyRow = (): Row => ({ key: nextKey(), food: "", grams: "", kcal: "", protein: "", carbs: "", fat: "", base: null });
const rowToItem = (r: Row): MealPhotoItem => ({
  food: r.food.trim(),
  grams: toNum(r.grams),
  kcal: toNum(r.kcal),
  protein: toNum(r.protein),
  carbs: toNum(r.carbs),
  fat: toNum(r.fat),
});

function totals(rows: Row[]) {
  const t = rows.reduce((a, r) => ({ kcal: a.kcal + toNum(r.kcal), p: a.p + toNum(r.protein), c: a.c + toNum(r.carbs), f: a.f + toNum(r.fat) }), { kcal: 0, p: 0, c: 0, f: 0 });
  return { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) };
}

const inputCls =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition-colors placeholder:text-chumbo-100/40 focus:border-orange/70";

function Confidence({ value }: { value: number }) {
  const level = value >= 0.75 ? "high" : value >= 0.6 ? "mid" : "low";
  const color = { high: "bg-emerald-500", mid: "bg-yellow-400", low: "bg-red-500" }[level];
  const label = { high: "Alta", mid: "Média", low: "Baixa" }[level];
  return (
    <div className="flex flex-col gap-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label="Confiança da IA">
      <div className="flex items-center justify-between">
        <span className="label-mono !text-[0.6rem]">Confiança da IA · {label}</span>
        <span className="num-dot text-lg">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
      {level === "low" && (
        <p className="flex items-start gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>A IA não tem muita certeza dessa leitura. Confira alimentos e quantidades com cuidado antes de salvar.</span>
        </p>
      )}
    </div>
  );
}

export function MealPhotoUploader({ initial }: { initial?: InitialMealPhoto }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "loading" | "review">(initial ? "review" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(initial?.id ?? null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(initial?.photoUrl ?? null);
  const [confidence, setConfidence] = useState<number | null>(initial?.confidence ?? null);
  const [aiNotes, setAiNotes] = useState<string | null>(initial?.aiNotes ?? null);
  const [rows, setRows] = useState<Row[]>(() => initial?.items.map(toRow) ?? []);
  const [slot, setSlot] = useState<string>(initial?.mealSlot ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [pending, start] = useTransition();
  const isEdit = Boolean(initial?.confirmed);

  // Libera o blob da prévia local
  useEffect(() => () => void (photoUrl?.startsWith("blob:") && URL.revokeObjectURL(photoUrl)), [photoUrl]);

  async function upload(file: File) {
    setError(null);
    setPhase("loading");
    const preview = URL.createObjectURL(file);
    try {
      // Reduz a foto (~5 MB → ~300 KB): upload e análise mais rápidos. Se falhar, envia o original.
      const body = new FormData();
      body.set("photo", await compressImage(file).catch(() => file));
      const res = await fetch("/api/aluno/meal-photo", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        URL.revokeObjectURL(preview);
        setError(data.error ?? "Não foi possível analisar a foto. Tente de novo.");
        setPhase("idle");
        return;
      }
      setId(data.id);
      setPhotoUrl(preview);
      setConfidence(data.confidence ?? null);
      setAiNotes(data.notes ?? null);
      setRows((data.items as MealPhotoItem[]).map(toRow));
      setSlot("");
      setNotes("");
      setPhase("review");
    } catch {
      URL.revokeObjectURL(preview);
      setError("Sem conexão ou tempo esgotado. Tente de novo.");
      setPhase("idle");
    }
  }

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) void upload(f);
  };

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  /** Gramas mudaram: kcal e macros acompanham proporcionalmente (itens vindos da IA / já salvos). */
  const setGrams = (r: Row, grams: string) => {
    const b = r.base;
    if (!b) return update(r.key, { grams });
    const f = toNum(grams) / b.grams;
    update(r.key, { grams, kcal: String(Math.round(b.kcal * f)), protein: fmt1(b.protein * f), carbs: fmt1(b.carbs * f), fat: fmt1(b.fat * f) });
  };

  function reset() {
    setPhase("idle");
    setId(null);
    setPhotoUrl(null);
    setRows([]);
    setError(null);
  }

  function save() {
    if (!id) return;
    const valid = rows.filter((r) => r.food.trim());
    if (!valid.length) return toast.error("Adicione ao menos um alimento");
    start(async () => {
      const r = await confirmMealPhoto(id, { items: valid.map(rowToItem), mealSlot: (slot || null) as never, notes: notes.trim() || null });
      if (!r.ok) return void toast.error(r.error);
      toast.success("Refeição salva!");
      router.push("/aluno/dieta");
    });
  }

  function discard() {
    if (!id) return;
    if (isEdit && !window.confirm("Excluir esta refeição?")) return;
    start(async () => {
      const r = await discardMealPhoto(id);
      if (!r.ok) return void toast.error(r.error);
      if (isEdit) {
        toast.success("Refeição excluída");
        router.push("/aluno/dieta");
      } else reset();
    });
  }

  // ─── Estado 1: upload ───
  if (phase === "idle" || phase === "loading") {
    const loading = phase === "loading";
    return (
      <div className="flex flex-col gap-4">
        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-3xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-100">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="flex-1">
              <p>{error}</p>
              <p className="mt-1 text-xs text-red-200/70">Escolha ou tire outra foto para tentar de novo.</p>
            </div>
            <button type="button" onClick={() => setError(null)} aria-label="Fechar aviso" className="text-red-200/70 hover:text-white">
              <X className="size-4" />
            </button>
          </div>
        )}

        <GlassCard glow className="flex flex-col items-center gap-5 py-10 text-center">
          {loading ? (
            <div className="flex flex-col items-center gap-4 py-6" role="status" aria-live="polite">
              <Loader2 className="size-10 animate-spin text-orange" />
              <p className="text-lg font-medium">Analisando sua refeição…</p>
              <p className="max-w-xs text-sm text-chumbo-100/70">A IA está identificando os alimentos e calculando as calorias. Leva de 3 a 10 segundos.</p>
            </div>
          ) : (
            <>
              <p className="max-w-xs text-sm text-chumbo-100/70">Fotografe o prato de cima, com boa luz e todos os alimentos visíveis. Você confere tudo antes de salvar.</p>
              <label className="glow flex w-full max-w-sm cursor-pointer items-center justify-center gap-3 rounded-2xl bg-orange px-6 py-5 text-lg font-semibold text-black transition-transform hover:-translate-y-0.5 focus-within:ring-2 focus-within:ring-white">
                <Camera className="size-6" aria-hidden />
                📷 Tirar foto da refeição
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
              </label>
              <label className="flex cursor-pointer items-center gap-2 font-mono text-xs tracking-[0.14em] text-chumbo-100/80 uppercase hover:text-white focus-within:text-white">
                <ImageIcon className="size-4" aria-hidden />
                Escolher da galeria
                <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only" onChange={pick} />
              </label>
            </>
          )}
        </GlassCard>
      </div>
    );
  }

  // ─── Estado 2: revisão ───
  const t = totals(rows);
  return (
    <div className="flex flex-col gap-4">
      {photoUrl && (
        <div className="overflow-hidden rounded-3xl border border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element -- blob/URL assinada */}
          <img src={photoUrl} alt="Foto da refeição" className="max-h-80 w-full object-cover" />
        </div>
      )}

      {confidence != null && (
        <GlassCard>
          <Confidence value={confidence} />
          {aiNotes && <p className="mt-3 text-xs text-chumbo-100/60">IA: {aiNotes}</p>}
        </GlassCard>
      )}

      <GlassCard glow className="flex flex-col gap-4">
        <CardLabel>Total da refeição</CardLabel>
        <div className="flex items-end gap-3">
          <span className="num-dot text-5xl">{t.kcal}</span>
          <span className="mb-1 text-sm text-chumbo-100/60">kcal</span>
        </div>
        <p className="font-mono text-xs text-chumbo-100/80">
          P {t.p} g · C {t.c} g · G {t.f} g
        </p>
      </GlassCard>

      <section className="flex flex-col gap-3">
        <h2 className="label-mono">Alimentos identificados · confira as quantidades</h2>
        {rows.map((r) => (
          <div key={r.key} className="glass flex flex-col gap-3 rounded-3xl p-4">
            <div className="flex items-center gap-2">
              <input className={inputCls} value={r.food} onChange={(e) => update(r.key, { food: e.target.value })} placeholder="Alimento" aria-label="Nome do alimento" maxLength={80} />
              <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} className="shrink-0 rounded-full p-2 text-chumbo-100/60 hover:text-orange" aria-label={`Remover ${r.food || "alimento"}`}>
                <Trash2 className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-[1fr_auto] items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-chumbo-100/70">
                <span className="label-mono !text-[0.6rem]">Gramas</span>
                <input className={cn(inputCls, "max-w-28")} inputMode="decimal" value={r.grams} onChange={(e) => setGrams(r, e.target.value)} placeholder="0" />
              </label>
              {r.base ? (
                <p className="text-right font-mono text-xs text-chumbo-100/80">
                  {toNum(r.kcal)} kcal · P {toNum(r.protein)} · C {toNum(r.carbs)} · G {toNum(r.fat)}
                </p>
              ) : null}
            </div>
            {!r.base && (
              <div className="grid grid-cols-4 gap-2">
                {([["kcal", "kcal"], ["protein", "Prot g"], ["carbs", "Carbo g"], ["fat", "Gord g"]] as const).map(([k, label]) => (
                  <label key={k} className="flex flex-col gap-1">
                    <span className="label-mono !text-[0.55rem]">{label}</span>
                    <input className={inputCls} inputMode="decimal" value={r[k]} onChange={(e) => update(r.key, { [k]: e.target.value })} placeholder="0" />
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => setRows((rs) => [...rs, emptyRow()])}
          className="flex items-center justify-center gap-2 rounded-3xl border border-dashed border-white/15 py-3 font-mono text-xs tracking-[0.14em] text-chumbo-100/80 uppercase hover:border-orange/60 hover:text-white"
        >
          <Plus className="size-4" /> Adicionar alimento
        </button>
      </section>

      <GlassCard className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="label-mono">Refeição</span>
          <select className={inputCls} value={slot} onChange={(e) => setSlot(e.target.value)}>
            <option value="">Selecione…</option>
            {MEAL_SLOTS.map((s) => (
              <option key={s.value} value={s.value} className="bg-black">
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2">
          <span className="label-mono">Observações</span>
          <textarea className={cn(inputCls, "min-h-20 resize-y")} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Opcional" />
        </label>
      </GlassCard>

      <div className="flex flex-col gap-3">
        <button type="button" onClick={save} disabled={pending} className="glow flex items-center justify-center gap-2 rounded-2xl bg-orange px-6 py-4 text-base font-semibold text-black transition-transform hover:-translate-y-0.5 disabled:opacity-60">
          {pending && <Loader2 className="size-4 animate-spin" />} Salvar
        </button>
        <button type="button" onClick={discard} disabled={pending} className="flex items-center justify-center gap-2 py-2 font-mono text-xs tracking-[0.14em] text-chumbo-100/70 uppercase hover:text-white disabled:opacity-60">
          {isEdit ? <Trash2 className="size-4" /> : <RefreshCw className="size-4" />}
          {isEdit ? "Excluir refeição" : "Descartar e tirar outra foto"}
        </button>
      </div>
    </div>
  );
}
