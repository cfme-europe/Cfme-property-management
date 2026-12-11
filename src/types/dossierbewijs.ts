import type { InspectieFotoType } from "@/types/inspectiefoto";

export type DossierBewijsOptie = {
  id: number;
  bestandsnaam: string;
  omschrijving: string | null;
  foto_type: InspectieFotoType;
};
