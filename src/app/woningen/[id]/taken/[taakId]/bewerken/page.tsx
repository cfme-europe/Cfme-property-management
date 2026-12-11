import Link from "next/link";
import { notFound } from "next/navigation";
import TaakForm from "@/components/taken/TaakForm";
import InspectieFotoUpload from "@/components/inspecties/InspectieFotoUpload";
import DossierBewijsKoppelen from "@/components/inspecties/DossierBewijsKoppelen";
import { getTaakById } from "@/services/taken";
import { getBeschikbaarHerstelbewijs } from "@/services/inspectiefotos-server";
import type { DossierBewijsOptie } from "@/types/dossierbewijs";
import { getWoningById } from "@/services/woningen-server";

type Props = {
  params: Promise<{
    id: string;
    taakId: string;
  }>;
};

export default async function TaakBewerkenPage({
  params,
}: Props) {
  const { id, taakId } = await params;
  const woningId = Number(id);
  const taakNummer = Number(taakId);

  if (
    !Number.isInteger(woningId) ||
    woningId <= 0 ||
    !Number.isInteger(taakNummer) ||
    taakNummer <= 0
  ) {
    notFound();
  }

  const [woning, taak] = await Promise.all([
    getWoningById(woningId),
    getTaakById(taakNummer),
  ]);

  if (!woning || !taak || taak.woning_id !== woning.id) {
    notFound();
  }

  let beschikbaarHerstelbewijs: DossierBewijsOptie[] = [];
  if (taak.inspectie_id) {
    try {
      beschikbaarHerstelbewijs =
        await getBeschikbaarHerstelbewijs(
          taak.inspectie_id,
        );
    } catch (fout) {
      console.error(
        `Bestaand herstelbewijs voor taak ${taak.id} laden mislukt.`,
        fout,
      );
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6 text-slate-950 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-4xl">
        <Link
          href={`/woningen/${woning.id}`}
          className="text-emerald-700 hover:underline"
        >
          ← Terug naar woning
        </Link>

        <section className="mt-6 rounded-3xl bg-white p-6 shadow-sm md:p-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
            Takenplanner
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Taak bewerken
          </h1>

          <p className="mt-2 text-slate-600">
            {woning.adres}, {woning.postcode}{" "}
            {woning.plaats}
          </p>

          <div className="mt-8">
            <TaakForm woningId={woning.id} taak={taak} />
          </div>

          {taak.categorie === "schade" && (
            <div className="mt-6 border-t border-slate-200 pt-6">
              {taak.inspectie_id ? (
                <div className="space-y-4">
                  <DossierBewijsKoppelen
                    inspectieId={taak.inspectie_id}
                    opties={beschikbaarHerstelbewijs}
                    doel={{
                      melding_id: null,
                      taak_id: taak.id,
                    }}
                  />
                  <InspectieFotoUpload
                    inspectieId={taak.inspectie_id}
                    taakId={taak.id}
                    fotoType="herstelbewijs"
                  />
                </div>
              ) : (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
                  Koppel deze schadetaak eerst aan de juiste
                  inspectie voordat herstelbewijs wordt toegevoegd.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
