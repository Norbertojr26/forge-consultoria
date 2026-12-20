import { InstallPrompt } from "@/components/app/install-prompt";
import { requireAnamnesis } from "@/lib/auth";

// Gate da anamnese: tudo em /aluno (exceto /aluno/anamnese, que fica fora deste grupo)
// exige a anamnese preenchida para alunos.
// Monta o banner "Instalar app" aqui — só aparece pros alunos navegando na área deles.
export default async function AlunoGatedLayout({ children }: { children: React.ReactNode }) {
  await requireAnamnesis();
  return (
    <>
      {children}
      <InstallPrompt />
    </>
  );
}
