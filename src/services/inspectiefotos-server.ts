import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { InspectieFoto } from "@/types/inspectiefoto";
import type { DossierBewijsOptie } from "@/types/dossierbewijs";

const BUCKET = "inspectiefotos";

export async function getBeschikbaarHerstelbewijs(
  inspectieId: number,
): Promise<DossierBewijsOptie[]> {
  if (!Number.isInteger(inspectieId) || inspectieId <= 0) {
    throw new Error("Ongeldige inspectie.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inspectie_fotos")
    .select("id, bestandsnaam, omschrijving, foto_type")
    .eq("inspectie_id", inspectieId)
    .in("foto_type", ["na_herstel", "herstelbewijs"])
    .is("controle_resultaat_id", null)
    .is("controle_afwijking_id", null)
    .is("melding_id", null)
    .is("taak_id", null)
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(
      `Beschikbaar herstelbewijs ophalen mislukt: ${error.message}`,
    );
  }

  return (data ?? []) as DossierBewijsOptie[];
}

export async function getInspectieFotos(
  inspectieId: number
): Promise<InspectieFoto[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("inspectie_fotos")
    .select("*")
    .eq("inspectie_id", inspectieId)
    .order("volgorde", {
      ascending: true,
    })
    .order("created_at", {
      ascending: true,
    });

  if (error) {
    throw new Error(
      `Inspectiefoto's ophalen mislukt: ${error.message}`
    );
  }

  const fotos =
    (data ?? []) as InspectieFoto[];

  return Promise.all(
    fotos.map(async (foto) => {
      const {
        data: urlData,
        error: urlFout,
      } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(
          foto.bestandspad,
          3600
        );

      return {
        ...foto,
        tijdelijke_url:
          urlFout
            ? null
            : urlData.signedUrl,
      };
    })
  );
}
