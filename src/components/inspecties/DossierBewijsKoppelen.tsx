"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { koppelHerstelbewijsAanDossier } from "@/services/inspectiefotos";
import type { DossierBewijsOptie } from "@/types/dossierbewijs";

type Props = {
  inspectieId: number;
  opties: DossierBewijsOptie[];
  doel:
    | { melding_id: number; taak_id: null }
    | { melding_id: null; taak_id: number };
};

export default function DossierBewijsKoppelen({
  inspectieId,
  opties,
  doel,
}: Props) {
  const router = useRouter();
  const [fotoId, setFotoId] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  async function koppelen(): Promise<void> {
    if (!fotoId) return;

    setBezig(true);
    setFout("");
    try {
      await koppelHerstelbewijsAanDossier(
        Number(fotoId),
        inspectieId,
        doel,
      );
      router.refresh();
    } catch (error) {
      setFout(
        error instanceof Error
          ? error.message
          : "Herstelbewijs koppelen mislukt.",
      );
    } finally {
      setBezig(false);
    }
  }

  if (opties.length === 0) return null;

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
      <h3 className="font-semibold text-emerald-950">
        Bestaand herstelbewijs koppelen
      </h3>
      <p className="mt-1 text-sm text-emerald-900">
        Gebruik een reeds geüploade herstel- of na-herstelfoto
        zonder hetzelfde bestand opnieuw te uploaden.
      </p>

      {fout && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {fout}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <select
          value={fotoId}
          onChange={(event) => setFotoId(event.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-emerald-300 bg-white px-4 py-3"
        >
          <option value="">Selecteer bestaand bewijs</option>
          {opties.map((optie) => (
            <option key={optie.id} value={optie.id}>
              {optie.bestandsnaam}
              {optie.omschrijving
                ? ` — ${optie.omschrijving}`
                : ""}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!fotoId || bezig}
          onClick={() => void koppelen()}
          className="rounded-xl bg-emerald-700 px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          {bezig ? "Koppelen…" : "Koppelen"}
        </button>
      </div>
    </div>
  );
}
