import { createClient } from "@/lib/supabase/client";
import type { OpvolgBronType, OpvolgItemInvoer } from "@/types/opvolging";
import { valideerAfhandeling } from "@/lib/afhandeling";

export async function updateOpvolgitem(
  bronType: OpvolgBronType,
  bronId: number,
  woningId: number,
  invoer: OpvolgItemInvoer,
): Promise<void> {
  if (!Number.isInteger(bronId) || bronId <= 0 || !Number.isInteger(woningId) || woningId <= 0) {
    throw new Error("Ongeldig opvolgitem.");
  }

  const oplossing = valideerAfhandeling(
    ["afgehandeld", "niet_relevant"].includes(invoer.status),
    invoer.oplossing,
  );

  const supabase = createClient();
  const { error } = await supabase.rpc("beheer_opvolgitem", {
    p_bron_type: bronType,
    p_bron_id: bronId,
    p_woning_id: woningId,
    p_status: invoer.status,
    p_verantwoordelijke: invoer.verantwoordelijke?.trim() || null,
    p_deadline: invoer.deadline || null,
    p_oplossing: oplossing,
  });

  if (error) throw new Error(`Opvolging opslaan mislukt: ${error.message}`);
}
