import { GlassCard } from "@/components/app/glass-card";
import { InviteStudentForm } from "@/components/app/invite-student-form";
import { RevokeInviteButton } from "@/components/app/revoke-invite-button";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata = { title: "Convidar aluno · FORGE" };

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export default async function NovoAluno() {
  const staff = await requireStaff();
  const pending = await db.userInvitation.findMany({
    where: { acceptedAt: null, revokedAt: null, ...(staff.role === "ADMIN" ? {} : { trainerId: staff.id }) },
    orderBy: { createdAt: "desc" },
    include: { trainer: { select: { name: true, email: true } } },
  });

  return (
    <>
      <div>
        <p className="label-mono">Cadastro</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Convidar aluno</h1>
        <p className="mt-2 max-w-2xl text-sm text-chumbo-100/70">
          O aluno recebe um e-mail para criar a conta, já vinculado a você, e preenche a anamnese no primeiro acesso.
        </p>
      </div>

      <InviteStudentForm />

      <section className="flex flex-col gap-3">
        <h2 className="label-mono">Convites pendentes · {pending.length}</h2>
        {pending.length === 0 ? (
          <GlassCard className="text-sm text-chumbo-100/70">Nenhum convite pendente.</GlassCard>
        ) : (
          <GlassCard className="p-0">
            <ul className="divide-y divide-white/5">
              {pending.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{i.name ?? i.email}</p>
                    <p className="truncate text-xs text-chumbo-100/60">
                      {i.name && `${i.email} · `}enviado {dateFmt.format(i.createdAt)}
                      {staff.role === "ADMIN" && ` · por ${i.trainer.name ?? i.trainer.email}`}
                    </p>
                  </div>
                  <RevokeInviteButton invitationId={i.id} />
                </li>
              ))}
            </ul>
          </GlassCard>
        )}
      </section>
    </>
  );
}
