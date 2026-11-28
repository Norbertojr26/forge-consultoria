"use server";

import { clerkClient } from "@clerk/nextjs/server";
import type { UserInvitation } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/strava";
import type { ActionResult } from "@/lib/validations";
import { type InviteInput, inviteSchema } from "@/lib/validations-anamnese";

const clerkError = (err: unknown, fallback: string) => {
  const msg = (err as { errors?: { longMessage?: string; message?: string }[] })?.errors?.[0];
  return msg?.longMessage ?? msg?.message ?? fallback;
};

/** Convida um aluno novo por e-mail (Clerk) e registra o convite pendente. */
export async function inviteStudent(
  input: InviteInput,
): Promise<{ success: true; invitation: UserInvitation } | { success: false; error: string }> {
  const staff = await requireStaff();
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const { email } = parsed.data;
  const name = parsed.data.name || null;

  if (await db.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } }))
    return { success: false, error: "Já existe uma conta com esse e-mail." };
  if (await db.userInvitation.findFirst({ where: { email: { equals: email, mode: "insensitive" }, acceptedAt: null, revokedAt: null }, select: { id: true } }))
    return { success: false, error: "Já existe um convite pendente para esse e-mail." };

  // O Clerk anexa o ticket do convite ao redirectUrl, que precisa ser a página de cadastro
  // (ela consome o ticket). Depois do cadastro o aluno cai na anamnese.
  const redirectUrl = `${appUrl()}/cadastro?redirect_url=${encodeURIComponent("/aluno/anamnese")}`;

  let clerkInviteId: string;
  try {
    const client = await clerkClient();
    const invite = await client.invitations.createInvitation({
      emailAddress: email,
      redirectUrl,
      publicMetadata: { trainerId: staff.id, invitedName: name },
    });
    clerkInviteId = invite.id;
  } catch (err) {
    return { success: false, error: clerkError(err, "Não foi possível enviar o convite.") };
  }

  const invitation = await db.userInvitation.create({
    data: { email, name, clerkInviteId, trainerId: staff.id, role: "STUDENT" },
  });
  revalidatePath("/treinador/alunos/novo");
  return { success: true, invitation };
}

/** Revoga um convite pendente (Clerk + marca revokedAt). */
export async function revokeInvite(invitationId: string): Promise<ActionResult> {
  const staff = await requireStaff();
  const invitation = await db.userInvitation.findUnique({ where: { id: invitationId } });
  if (!invitation || (staff.role !== "ADMIN" && invitation.trainerId !== staff.id))
    return { ok: false, error: "Convite não encontrado" };
  if (invitation.acceptedAt || invitation.revokedAt) return { ok: false, error: "Este convite não está mais pendente" };

  if (invitation.clerkInviteId) {
    try {
      const client = await clerkClient();
      await client.invitations.revokeInvitation(invitation.clerkInviteId);
    } catch (err) {
      return { ok: false, error: clerkError(err, "Não foi possível revogar o convite.") };
    }
  }
  await db.userInvitation.update({ where: { id: invitationId }, data: { revokedAt: new Date() } });
  revalidatePath("/treinador/alunos/novo");
  return { ok: true };
}
