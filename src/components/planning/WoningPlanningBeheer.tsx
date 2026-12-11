"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  beeindigWoningRayonToewijzing,
  wijzigActieveWoningplanning,
  wijsWoningToeAanRayon,
} from "@/services/planning-client";
import type {
  ActieveWoningplanning,
  ProfielSamenvatting,
  Rayon,
  WoningRayonToewijzing,
} from "@/types/planning";

type Props = {
  woningId: number;
  rayons: Rayon[];
  profielen: ProfielSamenvatting[];
  planning: ActieveWoningplanning | null;
  toewijzing: WoningRayonToewijzing | null;
};

function profielNaam(
  profiel: ProfielSamenvatting
): string {
  return (
    profiel.volledige_naam ||
    profiel.email ||
    profiel.id
  );
}

export default function WoningPlanningBeheer({
  woningId,
  rayons,
  profielen,
  planning,
  toewijzing,
}: Props) {
  const router = useRouter();

  const [rayonId, setRayonId] = useState("");
  const [controleurId, setControleurId] =
    useState("");
  const [frequentie, setFrequentie] =
    useState("");
  const [geldigVanaf, setGeldigVanaf] =
    useState(
      new Date().toISOString().slice(0, 10)
    );
  const [reden, setReden] = useState("");
  const [opmerkingen, setOpmerkingen] =
    useState("");
  const [einddatum, setEinddatum] =
    useState(
      new Date().toISOString().slice(0, 10)
    );
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [wijzigModus, setWijzigModus] =
    useState(false);
  const [wijzigControleurId, setWijzigControleurId] =
    useState("");
  const [wijzigFrequentie, setWijzigFrequentie] =
    useState("");

  const invoerClass =
    "w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 disabled:bg-slate-100";

  async function opslaan(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setBezig(true);
    setFout("");

    try {
      await wijsWoningToeAanRayon({
        woning_id: woningId,
        rayon_id: Number(rayonId),
        standaard_controleur_id:
          controleurId || null,
        controlefrequentie_dagen:
          frequentie.trim() === ""
            ? null
            : Number(frequentie),
        geldig_vanaf: geldigVanaf,
        reden,
        opmerkingen,
      });

      router.push(`/woningen/${woningId}`);
      router.refresh();
    } catch (error) {
      setFout(
        error instanceof Error
          ? error.message
          : "Planning opslaan mislukt."
      );
    } finally {
      setBezig(false);
    }
  }

  async function beeindigen() {
    if (!toewijzing) return;

    const bevestigd = window.confirm(
      "De actieve rayontoewijzing beëindigen? De historie blijft behouden."
    );

    if (!bevestigd) return;

    setBezig(true);
    setFout("");

    try {
      await beeindigWoningRayonToewijzing(
        toewijzing.id,
        woningId,
        einddatum
      );

      router.refresh();
    } catch (error) {
      setFout(
        error instanceof Error
          ? error.message
          : "Planning beëindigen mislukt."
      );
    } finally {
      setBezig(false);
    }
  }

  function startWijzigen() {
    if (!toewijzing) return;

    setWijzigControleurId(
      toewijzing.standaard_controleur_id ?? ""
    );
    setWijzigFrequentie(
      toewijzing.controlefrequentie_dagen === null
        ? ""
        : String(
            toewijzing.controlefrequentie_dagen
          )
    );
    setFout("");
    setWijzigModus(true);
  }

  function annuleerWijzigen() {
    setWijzigModus(false);
    setFout("");
  }

  async function wijzigPlanning(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (!toewijzing) return;

    setBezig(true);
    setFout("");

    try {
      await wijzigActieveWoningplanning({
        toewijzing_id: toewijzing.id,
        woning_id: woningId,
        standaard_controleur_id:
          wijzigControleurId || null,
        controlefrequentie_dagen:
          wijzigFrequentie.trim() === ""
            ? null
            : Number(wijzigFrequentie),
        verwachte_updated_at: toewijzing.updated_at,
      });

      setWijzigModus(false);
      router.refresh();
    } catch (error) {
      setFout(
        error instanceof Error
          ? error.message
          : "Planning wijzigen mislukt."
      );
    } finally {
      setBezig(false);
    }
  }

  if (planning && toewijzing) {
    return (
      <div className="space-y-6">
        {fout && (
          <p className="rounded-xl bg-red-100 p-4 text-red-800">
            {fout}
          </p>
        )}

        <section className="rounded-2xl bg-white p-6 shadow">
          <h2 className="text-xl font-bold">
            Actieve planning
          </h2>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl bg-slate-100 p-4">
              <p className="text-sm text-slate-500">
                Rayon
              </p>
              <p className="mt-1 font-bold">
                {planning.rayon_naam}
              </p>
              <p className="text-sm text-slate-600">
                {planning.rayon_code}
              </p>
            </div>

            <div className="rounded-xl bg-slate-100 p-4">
              <p className="text-sm text-slate-500">
                Controleur
              </p>
              <p className="mt-1 font-bold">
                {planning.controleur_naam ||
                  planning.controleur_email ||
                  "Niet toegewezen"}
              </p>
            </div>

            <div className="rounded-xl bg-slate-100 p-4">
              <p className="text-sm text-slate-500">
                Frequentie
              </p>
              <p className="mt-1 font-bold">
                Iedere{" "}
                {planning.controlefrequentie_dagen} dagen
              </p>
            </div>
          </div>

          {wijzigModus ? (
            <form
              onSubmit={wijzigPlanning}
              className="mt-6 space-y-5 rounded-xl border border-blue-200 bg-blue-50 p-5"
            >
              <div>
                <h3 className="font-bold">
                  Planning wijzigen
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Laat een afwijkende waarde leeg om
                  de standaard van het rayon te
                  gebruiken.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Afwijkende controleur
                  </span>

                  <select
                    value={wijzigControleurId}
                    onChange={(event) =>
                      setWijzigControleurId(
                        event.target.value
                      )
                    }
                    className={invoerClass}
                  >
                    <option value="">
                      Standaard van rayon gebruiken
                    </option>

                    {profielen.map((profiel) => (
                      <option
                        key={profiel.id}
                        value={profiel.id}
                      >
                        {profielNaam(profiel)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Afwijkende frequentie
                  </span>

                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={wijzigFrequentie}
                    onChange={(event) =>
                      setWijzigFrequentie(
                        event.target.value
                      )
                    }
                    className={invoerClass}
                    placeholder="Standaard van rayon gebruiken"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  disabled={bezig}
                  className="rounded-xl bg-blue-700 px-5 py-3 font-medium text-white disabled:opacity-50"
                >
                  {bezig
                    ? "Opslaan..."
                    : "Wijziging opslaan"}
                </button>

                <button
                  type="button"
                  disabled={bezig}
                  onClick={annuleerWijzigen}
                  className="rounded-xl border border-slate-400 px-5 py-3 font-medium text-slate-700 disabled:opacity-50"
                >
                  Annuleren
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-6">
              <button
                type="button"
                disabled={bezig}
                onClick={startWijzigen}
                className="rounded-xl bg-blue-700 px-5 py-3 font-medium text-white disabled:opacity-50"
              >
                Planning wijzigen
              </button>
            </div>
          )}

          {!wijzigModus && (
            <div className="mt-8 max-w-sm border-t border-slate-200 pt-6">
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Einddatum *
                </span>

                <input
                  required
                  type="date"
                  min={toewijzing.geldig_vanaf}
                  value={einddatum}
                  onChange={(event) =>
                    setEinddatum(event.target.value)
                  }
                  className={invoerClass}
                />
              </label>

            <button
              type="button"
              disabled={bezig}
              onClick={beeindigen}
              className="mt-4 rounded-xl bg-red-700 px-5 py-3 font-medium text-white disabled:opacity-50"
            >
              {bezig
                ? "Beëindigen..."
                : "Rayontoewijzing beëindigen"}
            </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <form
      onSubmit={opslaan}
      className="space-y-6 rounded-2xl bg-white p-6 shadow"
    >
      <div>
        <h2 className="text-xl font-bold">
          Nieuwe rayontoewijzing
        </h2>

        <p className="mt-1 text-slate-600">
          Koppel de woning aan een actief rayon.
        </p>
      </div>

      {fout && (
        <p className="rounded-xl bg-red-100 p-4 text-red-800">
          {fout}
        </p>
      )}

      {rayons.length === 0 ? (
        <p className="rounded-xl bg-amber-50 p-5 text-amber-900">
          Er zijn nog geen actieve rayons geregistreerd.
        </p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <label>
              <span className="mb-1 block text-sm font-medium">
                Rayon *
              </span>

              <select
                required
                value={rayonId}
                onChange={(event) =>
                  setRayonId(event.target.value)
                }
                className={invoerClass}
              >
                <option value="">
                  Selecteer een rayon
                </option>

                {rayons.map((rayon) => (
                  <option
                    key={rayon.id}
                    value={rayon.id}
                  >
                    {rayon.naam} — {rayon.code}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Afwijkende controleur
              </span>

              <select
                value={controleurId}
                onChange={(event) =>
                  setControleurId(event.target.value)
                }
                className={invoerClass}
              >
                <option value="">
                  Standaard van rayon gebruiken
                </option>

                {profielen.map((profiel) => (
                  <option
                    key={profiel.id}
                    value={profiel.id}
                  >
                    {profielNaam(profiel)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Afwijkende frequentie
              </span>

              <input
                type="number"
                min="1"
                step="1"
                value={frequentie}
                onChange={(event) =>
                  setFrequentie(event.target.value)
                }
                className={invoerClass}
                placeholder="Standaard van rayon gebruiken"
              />
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Ingangsdatum *
              </span>

              <input
                required
                type="date"
                value={geldigVanaf}
                onChange={(event) =>
                  setGeldigVanaf(event.target.value)
                }
                className={invoerClass}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium">
              Reden
            </span>

            <input
              value={reden}
              onChange={(event) =>
                setReden(event.target.value)
              }
              className={invoerClass}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium">
              Opmerkingen
            </span>

            <textarea
              rows={4}
              value={opmerkingen}
              onChange={(event) =>
                setOpmerkingen(event.target.value)
              }
              className={invoerClass}
            />
          </label>

          <button
            disabled={bezig}
            className="rounded-xl bg-blue-700 px-6 py-3 font-medium text-white disabled:opacity-50"
          >
            {bezig
              ? "Opslaan..."
              : "Rayontoewijzing opslaan"}
          </button>
        </>
      )}
    </form>
  );
}
