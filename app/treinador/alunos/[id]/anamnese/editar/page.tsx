import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { AnamneseForm } from "@/components/app/anamnese-form";
import { requireManagedStudent } from "@/lib/auth";
import { toAnamnesisForm } from "@/lib/anamnese";
import { db } from "@/lib/db";

export const metadata = { title: "Editar anamnese · FORGE" };

export default async function EditarAnamnese({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { student } = await requireManagedStudent(id);
  const existing = await db.anamnesis.findUnique({ where: { userId: id } });

  return (
    <>
      <Link href={`/treinador/alunos/${id}/anamnese`} className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
        <ArrowLeft className="size-4" /> Anamnese
      </Link>
      <div>
        <p className="label-mono">{student.name ?? student.email}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Editar anamnese</h1>
      </div>
      <AnamneseForm initial={toAnamnesisForm(existing)} studentId={id} />
    </>
  );
}
