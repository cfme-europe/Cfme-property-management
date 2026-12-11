import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

function lees(pad: string): string {
  return readFileSync(
    join(process.cwd(), pad),
    "utf-8"
  );
}

test(
  "actieve woningplanning kan veilig worden gewijzigd",
  () => {
    const component = lees(
      "src/components/planning/WoningPlanningBeheer.tsx"
    );
    const client = lees(
      "src/services/planning-client.ts"
    );
    const types = lees(
      "src/types/planning.ts"
    );

    assert.match(
      component,
      /Planning wijzigen/
    );
    assert.match(
      component,
      /toewijzing\.standaard_controleur_id \?\? ""/
    );
    assert.match(
      component,
      /String\(\s*toewijzing\.controlefrequentie_dagen\s*\)/
    );
    assert.match(
      component,
      /Annuleren/
    );
    assert.match(
      component,
      /verwachte_updated_at: toewijzing\.updated_at/
    );

    assert.match(
      client,
      /\.eq\("id", geldig\.toewijzing_id\)/
    );
    assert.match(
      client,
      /\.eq\("woning_id", geldig\.woning_id\)/
    );
    assert.match(
      client,
      /\.eq\("actief", true\)/
    );
    assert.match(
      client,
      /\.eq\(\s*"updated_at",\s*geldig\.verwachte_updated_at\s*\)/
    );
    assert.match(
      client,
      /niet meer actief of is ondertussen gewijzigd/
    );

    assert.match(
      types,
      /WoningPlanningWijzigingInvoer/
    );
  }
);
