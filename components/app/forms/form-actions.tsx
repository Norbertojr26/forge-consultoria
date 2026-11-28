"use client";

import { Archive, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { archiveForm, unassignForm } from "@/lib/actions/forms";

export function ArchiveFormButton({ formId, title }: { formId: string; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Arquivar “${title}”? Alunos com resposta pendente deixam de poder responder.`)) return;
        start(async () => {
          const res = await archiveForm(formId);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Formulário arquivado.");
          router.refresh();
        });
      }}
      className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs hover:border-white/30 disabled:opacity-50"
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Archive className="size-3.5" />} Arquivar
    </button>
  );
}

export function UnassignButton({ assignmentId, name }: { assignmentId: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Remover atribuição de ${name}`}
      onClick={() => {
        if (!window.confirm(`Remover o formulário de ${name}?`)) return;
        start(async () => {
          const res = await unassignForm(assignmentId);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Atribuição removida.");
          router.refresh();
        });
      }}
      className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-chumbo-100/70 hover:text-destructive disabled:opacity-50"
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />} Remover
    </button>
  );
}
