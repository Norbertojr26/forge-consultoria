import { requireAnamnesis } from "@/lib/auth";

// Gate da anamnese: tudo em /aluno (exceto /aluno/anamnese, que fica fora deste grupo)
// exige a anamnese preenchida para alunos.
export default async function AlunoGatedLayout({ children }: { children: React.ReactNode }) {
  await requireAnamnesis();
  return children;
}
