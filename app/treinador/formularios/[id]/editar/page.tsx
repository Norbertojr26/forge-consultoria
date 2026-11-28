import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormBuilder } from "@/components/app/forms/form-builder";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { expireOverdueAssignments, getManagedForm } from "@/lib/forms-data";

export const metadata = { title: "Editar formulário · FORGE" };

export default async function EditarFormularioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaff();
  const form = await getManagedForm(id, staff);
  if (form.status === "ARCHIVED") redirect(`/treinador/formularios/${id}/respostas`);

  await expireOverdueAssignments({ formId: id });
  const [students, assignments] = await Promise.all([
    db.user.findMany({
      where: { role: "STUDENT", ...(staff.role === "ADMIN" ? {} : { trainerId: staff.id }) },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: { id: true, name: true, email: true },
    }),
    db.formAssignment.findMany({ where: { formId: id }, select: { assignedToId: true, status: true } }),
  ]);
  const statusByStudent = new Map(assignments.map((a) => [a.assignedToId, a.status]));

  return (
    <>
      <Link href="/treinador/formularios" className="flex w-fit items-center gap-2 text-sm text-chumbo-100/70 hover:text-white">
        <ArrowLeft className="size-4" /> Formulários
      </Link>
      <FormBuilder
        formId={form.id}
        initialTitle={form.title}
        initialDescription={form.description}
        initialStatus={form.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT"}
        initialQuestions={form.questions}
        students={students.map((s) => ({ ...s, status: statusByStudent.get(s.id) ?? null }))}
      />
    </>
  );
}
