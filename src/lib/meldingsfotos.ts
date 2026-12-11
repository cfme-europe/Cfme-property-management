import type { InspectieFoto } from "@/types/inspectiefoto";

export type MeldingFotoKoppeling = {
  id: number;
  inspectie_id: number | null;
  controle_resultaat_id: number;
};

export function selecteerMeldingFotos(
  koppelingen: MeldingFotoKoppeling[],
  fotos: InspectieFoto[],
  meldingId?: number,
): InspectieFoto[] {
  const koppelingenOpAfwijking = new Map(
    koppelingen.map((koppeling) => [
      koppeling.id,
      koppeling,
    ]),
  );
  const koppelingenOpResultaat = new Map(
    koppelingen.map((koppeling) => [
      koppeling.controle_resultaat_id,
      koppeling,
    ]),
  );

  return fotos.filter((foto) => {
    if (
      meldingId !== undefined &&
      foto.melding_id === meldingId
    ) {
      return true;
    }

    const viaAfwijking =
      foto.controle_afwijking_id === null ||
      foto.controle_afwijking_id === undefined
        ? null
        : koppelingenOpAfwijking.get(
            foto.controle_afwijking_id,
          ) ?? null;
    const viaResultaat =
      foto.controle_resultaat_id === null ||
      foto.controle_resultaat_id === undefined
        ? null
        : koppelingenOpResultaat.get(
            foto.controle_resultaat_id,
          ) ?? null;

    if (viaAfwijking) {
      return (
        viaAfwijking.inspectie_id !== null &&
        foto.inspectie_id === viaAfwijking.inspectie_id &&
        (foto.controle_resultaat_id == null ||
          foto.controle_resultaat_id ===
            viaAfwijking.controle_resultaat_id)
      );
    }

    if (viaResultaat) {
      return (
        viaResultaat.inspectie_id !== null &&
        foto.inspectie_id === viaResultaat.inspectie_id &&
        (foto.controle_afwijking_id == null ||
          foto.controle_afwijking_id ===
            viaResultaat.id)
      );
    }

    return false;
  });
}
