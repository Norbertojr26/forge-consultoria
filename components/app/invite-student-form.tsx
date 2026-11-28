"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteStudent } from "@/lib/actions/invites";

const labelClass = "font-mono text-xs tracking-[0.12em] uppercase";

export function InviteStudentForm() {
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await inviteStudent({ name, email });
      if (result.success) {
        toast.success(`Convite enviado para ${result.invitation.email}.`);
        setName("");
        setEmail("");
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid max-w-2xl gap-6 md:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor="invite-name" className={labelClass}>Nome (opcional)</Label>
        <Input id="invite-name" autoComplete="off" className="h-11" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="invite-email" className={labelClass}>E-mail</Label>
        <Input id="invite-email" type="email" required autoComplete="off" placeholder="aluno@exemplo.com" className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <Button type="submit" size="lg" disabled={pending || !email} className="h-12 justify-self-start px-8 font-mono uppercase md:col-span-2">
        {pending ? "Enviando…" : "Enviar convite"}
      </Button>
    </form>
  );
}
