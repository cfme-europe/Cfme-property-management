const GENERIEKE_AFHANDELINGEN = new Set([
  "afgehandeld",
  "opgelost",
  "gereed",
  "afwijking opgelost.",
  "melding opgelost.",
  "taak afgerond.",
]);

function genormaliseerd(waarde: string): string {
  return waarde.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isConcreteAfhandeling(
  afhandeling: string | null | undefined,
  omschrijving?: string | null,
): boolean {
  const tekst = afhandeling?.trim() ?? "";
  const waarde = genormaliseerd(tekst);

  return (
    tekst.length >= 10 &&
    !GENERIEKE_AFHANDELINGEN.has(waarde) &&
    !waarde.startsWith("automatisch aangemaakt") &&
    (!omschrijving || waarde !== genormaliseerd(omschrijving))
  );
}

export function valideerAfhandeling(
  statusWordtAfgesloten: boolean,
  afhandeling: string | null | undefined,
  omschrijving?: string | null,
): string | null {
  const tekst = afhandeling?.trim() || null;

  if (
    statusWordtAfgesloten &&
    !isConcreteAfhandeling(tekst, omschrijving)
  ) {
    throw new Error(
      "Vul een concrete afhandeling in die beschrijft wat is gedaan en met welk resultaat.",
    );
  }

  return tekst;
}
