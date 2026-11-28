import { AnamneseForm } from "@/components/app/anamnese-form";
import { PageTitle } from "@/components/aluno/page-title";
import { requireUser } from "@/lib/auth";
import { toAnamnesisForm } from "@/lib/anamnese";
import { db } from "@/lib/db";

export const metadata = { title: "Anamnese · FORGE" };

export default async function AnamnesePage() {
  const user = await requireUser();
  const existing = await db.anamnesis.findUnique({ where: { userId: user.id } });

  return (
    <>
      <PageTitle
        eyebrow={existing ? "Editar anamnese" : "Primeiro acesso"}
        title={existing ? "Sua anamnese" : "Conte sobre você"}
      />
      {!existing && (
        <p className="max-w-2xl text-sm text-chumbo-100/70">
          Antes de começar, preencha a anamnese. Seu treinador usa essas respostas para montar treino e dieta sob medida.
        </p>
      )}
      <AnamneseForm initial={toAnamnesisForm(existing)} />
    </>
  );
}
