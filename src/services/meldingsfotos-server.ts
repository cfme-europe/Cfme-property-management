import "server-only";

import {
  selecteerMeldingFotos,
  type MeldingFotoKoppeling,
} from "@/lib/meldingsfotos";
import { createClient } from "@/lib/supabase/server";
import type { InspectieFoto } from "@/types/inspectiefoto";

const BUCKET = "inspectiefotos";
const GELDIGHEID_SECONDEN = 3600;

function valideerId(
  waarde: number,
  naam: string,
): void {
  if (!Number.isInteger(waarde) || waarde <= 0) {
    throw new Error(`Ongeldige ${naam}.`);
  }
}

export async function getMeldingsFotos(
  meldingId: number,
  woningId: number,
): Promise<InspectieFoto[]> {
  valideerId(meldingId, "melding");
  valideerId(woningId, "woning");

  const supabase = await createClient();
  const {
    data: afwijkingData,
    error: afwijkingFout,
  } = await supabase
    .from("controle_afwijkingen")
    .select("id, inspectie_id, controle_resultaat_id")
    .eq("melding_id", meldingId)
    .eq("woning_id", woningId);

  if (afwijkingFout) {
    throw new Error(
      `Meldingsfotokoppelingen ophalen mislukt: ${afwijkingFout.message}`,
    );
  }

  const koppelingen =
    (afwijkingData ??
      []) as MeldingFotoKoppeling[];

  const afwijkingIds = koppelingen.map(
    (koppeling) => koppeling.id,
  );
  const resultaatIds = koppelingen.map(
    (koppeling) => koppeling.controle_resultaat_id,
  );
  const { data: fotoData, error: fotoFout } =
    await supabase
      .from("inspectie_fotos")
      .select("*")
      .or(
        [
          `melding_id.eq.${meldingId}`,
          ...(afwijkingIds.length > 0
            ? [
                `controle_afwijking_id.in.(${afwijkingIds.join(",")})`,
                `controle_resultaat_id.in.(${resultaatIds.join(",")})`,
              ]
            : []),
        ].join(","),
      )
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

  if (fotoFout) {
    throw new Error(
      `Meldingsfoto's ophalen mislukt: ${fotoFout.message}`,
    );
  }

  const fotos = selecteerMeldingFotos(
    koppelingen,
    (fotoData ?? []) as InspectieFoto[],
    meldingId,
  );

  return Promise.all(
    fotos.map(async (foto) => {
      const {
        data: urlData,
        error: urlFout,
      } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(
          foto.bestandspad,
          GELDIGHEID_SECONDEN,
        );

      if (urlFout || !urlData?.signedUrl) {
        throw new Error(
          `Tijdelijke URL voor meldingsfoto ${foto.id} maken mislukt: ${
            urlFout?.message ??
            "geen URL ontvangen"
          }`,
        );
      }

      return {
        ...foto,
        tijdelijke_url: urlData.signedUrl,
      };
    }),
  );
}
