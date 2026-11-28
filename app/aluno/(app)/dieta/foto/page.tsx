import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MealPhotoUploader, type InitialMealPhoto } from "@/components/app/meal-photo-uploader";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseStoredItems } from "@/lib/meal-photo";
import { trySignedReadUrl } from "@/lib/storage";

export const metadata = { title: "Foto da refeição · FORGE" };

export default async function FotoRefeicaoPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requireUser();
  const { id } = await searchParams;

  // ?id= abre uma refeição por foto existente para editar ou excluir
  let initial: InitialMealPhoto | undefined;
  if (id) {
    const photo = await db.mealPhoto.findUnique({ where: { id } });
    if (!photo || photo.userId !== user.id) notFound();
    initial = {
      id: photo.id,
      photoUrl: await trySignedReadUrl(photo.photoKey),
      confidence: photo.aiConfidence,
      aiNotes: null,
      items: parseStoredItems(photo.items),
      mealSlot: photo.mealSlot,
      notes: photo.notes ?? "",
      confirmed: photo.confirmedAt != null,
    };
  }

  return (
    <>
      <div>
        <Link href="/aluno/dieta" className="mb-3 inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.14em] text-chumbo-100/70 uppercase hover:text-white">
          <ArrowLeft className="size-3.5" /> Dieta
        </Link>
        <p className="label-mono">Foto + IA</p>
        <h1 className="font-display-forge mt-2 text-4xl">{initial ? "Editar refeição" : "Lançar refeição"}</h1>
      </div>
      <MealPhotoUploader initial={initial} />
    </>
  );
}
