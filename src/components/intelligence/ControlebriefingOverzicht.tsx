import Link from "next/link";
import IntelligenceWerkpuntActies from "@/components/intelligence/IntelligenceWerkpuntActies";
import type {
  ControlebriefingMetWerkpunten,
  IntelligenceWerkpunt,
  IntelligenceWerkpuntPrioriteit,
  WoningDnaRisiconiveau,
} from "@/types/intelligence";

type Props = {
  gegevens: ControlebriefingMetWerkpunten | null;
  werklijstBronnen?: Array<{
    bron_type: string;
    bron_id: number | null;
  }>;
};

const risicoOpmaak: Record<
  WoningDnaRisiconiveau,
  { label: string; kaart: string; badge: string }
> = {
  laag: {
    label: "Laag",
    kaart: "border-emerald-200 bg-emerald-50",
    badge: "bg-emerald-200 text-emerald-900",
  },
  middel: {
    label: "Middel",
    kaart: "border-amber-200 bg-amber-50",
    badge: "bg-amber-200 text-amber-900",
  },
  hoog: {
    label: "Hoog",
    kaart: "border-orange-200 bg-orange-50",
    badge: "bg-orange-200 text-orange-900",
  },
  kritiek: {
    label: "Kritiek",
    kaart: "border-red-200 bg-red-50",
    badge: "bg-red-200 text-red-900",
  },
};

const prioriteitOpmaak: Record<
  IntelligenceWerkpuntPrioriteit,
  string
> = {
  laag: "bg-slate-200 text-slate-800",
  normaal: "bg-blue-100 text-blue-800",
  hoog: "bg-orange-100 text-orange-900",
  spoed: "bg-red-100 text-red-900",
};

function datum(waarde: string | null): string {
  if (!waarde) return "—";

  return new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${waarde}T00:00:00`));
}

function datumTijd(waarde: string | null): string {
  if (!waarde) return "—";

  return new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(waarde));
}

function terugmeldingUitkomst(waarde: string): string {
  if (waarde === "actie_uitgevoerd") return "Actie uitgevoerd";
  if (waarde === "vervolg_nodig") return "Vervolg nodig";
  return "Gecontroleerd";
}

function bronLink(werkpunt: IntelligenceWerkpunt): string {
  const aanwijzing = `${werkpunt.categorie} ${werkpunt.titel}`.toLowerCase();
  const basis = `/woningen/${werkpunt.woning_id}`;

  if (aanwijzing.includes("melding")) return `${basis}#opvolging`;
  if (aanwijzing.includes("taak") || aanwijzing.includes("deadline")) {
    return `${basis}#opvolging`;
  }
  if (
    aanwijzing.includes("inspectie") ||
    aanwijzing.includes("orde") ||
    aanwijzing.includes("netheid")
  ) {
    return `${basis}#inspecties`;
  }
  if (
    aanwijzing.includes("energie") ||
    aanwijzing.includes("verbruik") ||
    aanwijzing.includes("water") ||
    aanwijzing.includes("gas") ||
    aanwijzing.includes("stroom") ||
    aanwijzing.includes("meter")
  ) {
    return `${basis}#meterstanden`;
  }

  return basis;
}

export default function ControlebriefingOverzicht({
  gegevens,
  werklijstBronnen = [],
}: Props) {
  if (!gegevens) {
    return (
      <section className="mb-8 rounded-2xl border border-violet-200 bg-white p-6 shadow">
        <p className="text-sm font-semibold uppercase tracking-wide text-violet-700">
          Uitsluitend intern
        </p>

        <h2 className="mt-1 text-xl font-bold">
          Controlebriefing
        </h2>

        <p className="mt-1 text-slate-600">
          Interne voorbereiding voor controles. Niet geschikt
          voor automatische opname in klantdocumenten.
        </p>

        <p className="mt-5 rounded-xl bg-slate-100 p-5 text-slate-600">
          Voor deze woning is nog geen actieve controlebriefing
          beschikbaar.
        </p>
      </section>
    );
  }

  const {
    briefing,
    werkpunten,
    terugmeldingen,
    afgehandelde_werkpunten: afgehandeldeWerkpunten,
  } = gegevens;
  const risico = risicoOpmaak[briefing.risiconiveau];
  const inWerklijst = (werkpunt: IntelligenceWerkpunt) =>
    werklijstBronnen.some(
      (bron) =>
        (
          bron.bron_type === werkpunt.bron_type ||
          (
            bron.bron_type === "afwijking" &&
            werkpunt.bron_type === "controle_afwijking"
          )
        ) &&
        bron.bron_id === werkpunt.bron_id,
    );

  return (
    <section className="mb-8 rounded-2xl border border-violet-200 bg-white p-6 shadow">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-violet-700">
            Uitsluitend intern
          </p>

          <h2 className="mt-1 text-xl font-bold">
            Controlebriefing
          </h2>

          <p className="mt-1 text-slate-600">
            Voorbereidende interpretatie op basis van
            geregistreerde bronnen. Geen vastgestelde feiten.
          </p>
        </div>

        <div
          className={`rounded-xl border px-5 py-4 ${risico.kaart}`}
        >
          <p className="text-sm font-medium">Risicoscore</p>

          <div className="mt-2 flex items-center gap-3">
            <p className="text-3xl font-bold">
              {briefing.risicoscore}
            </p>

            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold ${risico.badge}`}
            >
              {risico.label}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl bg-slate-100 p-5">
          <h3 className="font-semibold">Samenvatting</h3>
          <p className="mt-3 text-sm leading-6 text-slate-700">
            {briefing.samenvatting}
          </p>
        </div>

        <div className="rounded-xl border border-violet-200 bg-violet-50 p-5">
          <h3 className="font-semibold text-violet-950">
            Intern advies
          </h3>
          <p className="mt-3 text-sm leading-6 text-violet-900">
            {briefing.advies || "Geen aanvullend advies."}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">
            Actieve interne werkpunten
          </h3>

          <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-semibold text-slate-800">
            {werkpunten.length}
          </span>
        </div>

        {werkpunten.length === 0 ? (
          <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
            Geen actieve interne werkpunten.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {werkpunten.map((werkpunt) => (
              <article
                key={werkpunt.id}
                className="rounded-xl border border-slate-200 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {werkpunt.titel}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {werkpunt.omschrijving}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${prioriteitOpmaak[werkpunt.prioriteit]}`}
                  >
                    {werkpunt.prioriteit}
                  </span>
                </div>

                <p className="mt-3 text-xs text-slate-500">
                  Bron: {werkpunt.bron_type}
                  {werkpunt.bron_id
                    ? ` #${werkpunt.bron_id}`
                    : ""}
                </p>

                <div className="mt-3">
                  <Link
                    href={bronLink(werkpunt)}
                    className="text-sm font-semibold text-violet-700 underline decoration-violet-300 underline-offset-4 hover:text-violet-900"
                  >
                    Bron bekijken
                  </Link>
                </div>

                {terugmeldingen
                  .filter(
                    (terugmelding) =>
                      terugmelding.werkpunt_id === werkpunt.id,
                  )
                  .map((terugmelding) => (
                    <div
                      key={terugmelding.id}
                      className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950"
                    >
                      <p className="font-bold">
                        Controleur: {terugmeldingUitkomst(terugmelding.uitkomst)}
                      </p>
                      <p className="mt-1">{terugmelding.bevinding}</p>
                      <p className="mt-2 text-xs text-blue-800">
                        {terugmelding.geregistreerd_door_naam} ·{" "}
                        {datumTijd(terugmelding.created_at)} · sessie #{terugmelding.controlesessie_id}
                      </p>
                      {terugmelding.controle_resultaat_id &&
                        terugmelding.inspectie_id && (
                        <Link
                          href={`/woningen/${terugmelding.woning_id}/inspecties/${terugmelding.inspectie_id}`}
                          className="mt-2 inline-block font-bold text-violet-700 underline"
                        >
                          Gekoppeld controlebewijs bekijken
                        </Link>
                      )}
                    </div>
                  ))}

                {inWerklijst(werkpunt) ? (
                  <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
                    Dit dossier wordt centraal afgehandeld in
                    de werklijst. Bewijs en historie blijven
                    hieronder beschikbaar.
                    <Link
                      href={`/woningen/${werkpunt.woning_id}#opvolging`}
                      className="ml-2 font-semibold underline"
                    >
                      Naar werklijst
                    </Link>
                  </p>
                ) : (
                  <IntelligenceWerkpuntActies
                    werkpuntId={werkpunt.id}
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {afgehandeldeWerkpunten.length > 0 && (
        <details className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <summary className="cursor-pointer font-semibold text-slate-800">
            Recent afgehandeld ({afgehandeldeWerkpunten.length})
          </summary>

          <div className="mt-4 space-y-3">
            {afgehandeldeWerkpunten.map((werkpunt) => (
              <article
                key={werkpunt.id}
                className="rounded-lg border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="font-semibold">{werkpunt.titel}</p>
                  <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-800">
                    {werkpunt.status === "opgevolgd"
                      ? "Gereed / opgevolgd"
                      : "Niet relevant"}
                  </span>
                </div>

                <p className="mt-2 text-sm text-slate-700">
                  {werkpunt.afhandelnotitie || "Geen notitie vastgelegd."}
                </p>

                <p className="mt-2 text-xs text-slate-500">
                  {datumTijd(werkpunt.afgehandeld_at)} · door{" "}
                  {werkpunt.afgehandeld_door_naam || "onbekend"}
                </p>

                {terugmeldingen
                  .filter(
                    (terugmelding) =>
                      terugmelding.werkpunt_id === werkpunt.id,
                  )
                  .map((terugmelding) => (
                    <p
                      key={terugmelding.id}
                      className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-950"
                    >
                      Controleur ({terugmeldingUitkomst(terugmelding.uitkomst)}):{" "}
                      {terugmelding.bevinding} ·{" "}
                      {terugmelding.geregistreerd_door_naam} ·{" "}
                      {datumTijd(terugmelding.created_at)}
                    </p>
                  ))}
              </article>
            ))}
          </div>
        </details>
      )}

      <p className="mt-5 text-xs text-slate-500">
        Peildatum {datum(briefing.peildatum)} · Geldig tot{" "}
        {datum(briefing.geldig_tot)} · Briefing #{briefing.id}
      </p>
    </section>
  );
}
