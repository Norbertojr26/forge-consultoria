"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { revokeInvite } from "@/lib/actions/invites";

export function RevokeInviteButton({ invitationId }: { invitationId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await revokeInvite(invitationId);
          if (result.ok) toast.success("Convite revogado.");
          else toast.error(result.error);
        })
      }
      className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-chumbo-100 hover:border-red-400/60 hover:text-red-300 disabled:opacity-50"
    >
      {pending ? "Revogando…" : "Revogar"}
    </button>
  );
}
