"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createForm } from "@/lib/actions/forms";

export function NewFormForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  return (
    <form
      className="glass flex max-w-xl flex-col gap-5 rounded-3xl p-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createForm({ title, description });
          if (!res.ok) return void toast.error(res.error);
          router.push(`/treinador/formularios/${res.data.id}/editar`);
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="form-title" className="label-mono">
          Título
        </Label>
        <Input id="form-title" autoFocus required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Avaliação trimestral" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="form-desc" className="label-mono">
          Descrição (opcional)
        </Label>
        <Textarea id="form-desc" rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="O aluno vê esse texto na lista de formulários" />
      </div>
      <button
        type="submit"
        disabled={pending || !title.trim()}
        className="glow flex w-fit items-center gap-2 rounded-full bg-orange px-6 py-3 font-mono text-xs tracking-[0.14em] text-black uppercase disabled:opacity-50 disabled:shadow-none"
      >
        {pending && <Loader2 className="size-4 animate-spin" />} Criar
      </button>
    </form>
  );
}
