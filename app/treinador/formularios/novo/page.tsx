import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { NewFormForm } from "@/components/app/forms/new-form";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Novo formulário · FORGE" };

export default async function NovoFormularioPage() {
  await requireStaff();
  return (
    <>
      <Link href="/treinador/formularios" className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
        <ArrowLeft className="size-4" /> Formulários
      </Link>
      <div>
        <p className="label-mono">Questionário personalizado</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Novo formulário</h1>
      </div>
      <NewFormForm />
    </>
  );
}
