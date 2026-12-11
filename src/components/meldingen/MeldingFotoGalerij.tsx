import Image from "next/image";
import type {
  InspectieFoto,
  InspectieFotoType,
} from "@/types/inspectiefoto";

const FOTO_TYPE_LABELS: Record<
  InspectieFotoType,
  string
> = {
  situatie: "Situatie",
  voor_herstel: "Voor herstel",
  na_herstel: "Na herstel",
  herstelbewijs: "Herstelbewijs",
};

export default function MeldingFotoGalerij({
  fotos,
  laadfout,
}: {
  fotos: InspectieFoto[];
  laadfout: boolean;
}) {
  return (
    <section className="mt-8">
      <div>
        <h2 className="text-xl font-bold">
          Foto&apos;s bij deze melding
        </h2>
        <p className="mt-1 text-slate-600">
          Gekoppeld controlebewijs bij deze melding en woning.
        </p>
      </div>

      {laadfout ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-900"
        >
          De foto&apos;s konden niet worden geladen. De melding
          blijft leesbaar.
        </p>
      ) : fotos.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-100 p-5 text-slate-600">
          Er zijn geen foto&apos;s aan deze melding
          gekoppeld.
        </p>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {fotos.map((foto) => (
            <article
              key={foto.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              {foto.tijdelijke_url ? (
                <a
                  href={foto.tijdelijke_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${foto.bestandsnaam} op volledig formaat`}
                  className="relative block aspect-[4/3] bg-slate-100"
                >
                  <Image
                    src={foto.tijdelijke_url}
                    alt={
                      foto.omschrijving ||
                      foto.bestandsnaam
                    }
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </a>
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center bg-slate-100 p-4 text-center text-sm text-slate-500">
                  Voorbeeld niet beschikbaar
                </div>
              )}

              <div className="p-4">
                <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold">
                  {FOTO_TYPE_LABELS[
                    foto.foto_type ?? "situatie"
                  ]}
                </span>
                <p className="mt-3 break-words text-sm font-semibold">
                  {foto.bestandsnaam}
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {foto.omschrijving ||
                    "Geen omschrijving beschikbaar."}
                </p>
                <p className="mt-3 text-xs text-slate-500">
                  Klik op het voorbeeld om de volledige foto
                  te openen.
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
