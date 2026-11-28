"use client";

import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { assignForm } from "@/lib/actions/forms";
import { endOfDaySP } from "@/lib/forms";

export type AssignableStudent = {
  id: string;
  name: string | null;
  email: string;
  /** Situação da atribuição atual deste formulário (se houver). */
  status: "PENDING" | "COMPLETED" | "EXPIRED" | null;
};

const STATUS_LABEL = { PENDING: "Pendente", COMPLETED: "Respondido", EXPIRED: "Vencido" } as const;

const todaySP = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());

export function AssignFormModal({
  formId,
  formTitle,
  students,
  open,
  onOpenChange,
}: {
  formId: string;
  formTitle: string;
  students: AssignableStudent[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [due, setDue] = useState("");

  // Pendente e respondido não entram de novo; vencido pode ser reaberto com novo prazo
  const selectable = (s: AssignableStudent) => s.status === null || s.status === "EXPIRED";
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => !q || (s.name ?? "").toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
  }, [students, query]);
  const visibleSelectable = visible.filter(selectable);
  const allChecked = visibleSelectable.length > 0 && visibleSelectable.every((s) => selected.has(s.id));

  function toggle(id: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function submit() {
    startTransition(async () => {
      const res = await assignForm(formId, [...selected], due ? endOfDaySP(due) : undefined);
      if (!res.ok) return void toast.error(res.error);
      const { created, skipped } = res.data;
      toast.success(`${created} ${created === 1 ? "aluno recebeu" : "alunos receberam"} o formulário${skipped ? ` · ${skipped} já tinha${skipped === 1 ? "" : "m"}` : ""}.`);
      setSelected(new Set());
      setDue("");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Atribuir a alunos</DialogTitle>
          <DialogDescription>
            Quem receber vê “{formTitle}” em Formulários, na área do aluno.
          </DialogDescription>
        </DialogHeader>

        {students.length === 0 ? (
          <p className="text-sm text-chumbo-100/70">Você ainda não tem alunos. Convide um aluno primeiro.</p>
        ) : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-chumbo-100/50" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar aluno" aria-label="Buscar aluno" className="pl-9" />
            </div>
            <label className="flex cursor-pointer items-center gap-3 px-1 text-sm text-chumbo-100">
              <input
                type="checkbox"
                className="size-4 accent-orange"
                checked={allChecked}
                disabled={visibleSelectable.length === 0}
                onChange={() =>
                  setSelected((cur) => {
                    const next = new Set(cur);
                    for (const s of visibleSelectable) {
                      if (allChecked) next.delete(s.id);
                      else next.add(s.id);
                    }
                    return next;
                  })
                }
              />
              Selecionar todos{query ? " do filtro" : ""} ({visibleSelectable.length})
            </label>
            <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1" style={{ maxHeight: "20rem" }}>
              {visible.map((s) => {
                const ok = selectable(s);
                return (
                  <li key={s.id}>
                    <label className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${ok ? "cursor-pointer hover:bg-white/5" : "opacity-50"}`}>
                      <input type="checkbox" className="size-4 accent-orange" checked={selected.has(s.id)} disabled={!ok} onChange={() => toggle(s.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{s.name ?? s.email}</span>
                        {s.name && <span className="block truncate text-xs text-chumbo-100/50">{s.email}</span>}
                      </span>
                      {s.status && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[0.65rem] text-chumbo-100">{STATUS_LABEL[s.status]}</span>}
                    </label>
                  </li>
                );
              })}
              {visible.length === 0 && <li className="px-3 py-4 text-sm text-chumbo-100/60">Nenhum aluno encontrado.</li>}
            </ul>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="assign-due" className="label-mono">
                Prazo (opcional)
              </label>
              <Input id="assign-due" type="date" min={todaySP()} value={due} onChange={(e) => setDue(e.target.value)} className="max-w-[12rem] scheme-dark" />
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={pending || selected.size === 0} className="glow rounded-full bg-orange text-black hover:bg-orange-bright">
            {pending && <Loader2 className="animate-spin" />}
            Atribuir{selected.size > 0 ? ` a ${selected.size}` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
