import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MeldingFotoGalerij from "@/components/meldingen/MeldingFotoGalerij";
import { selecteerMeldingFotos } from "@/lib/meldingsfotos";
import type { InspectieFoto } from "@/types/inspectiefoto";

function lees(pad: string): string {
  return readFileSync(join(process.cwd(), pad), "utf-8");
}

const koppeling = {
  id: 56,
  inspectie_id: 62,
  controle_resultaat_id: 4438,
};

function foto(
  waarden: Partial<InspectieFoto> = {},
): InspectieFoto {
  return {
    id: 52,
    created_at: "2026-01-01T00:00:00Z",
    inspectie_id: 62,
    controle_resultaat_id: 4438,
    controle_afwijking_id: 56,
    bestandspad: "62/controle-52.jpg",
    bestandsnaam: "schade.jpg",
    mime_type: "image/jpeg",
    bestandsgrootte: 1024,
    omschrijving: "Zichtbare schade",
    foto_type: "situatie",
    volgorde: 0,
    tijdelijke_url:
      "https://storage.example.test/private/schade.jpg?token=test",
    ...waarden,
  };
}

test("selecteert alleen foto's die aantoonbaar bij de meldingsafwijking horen", () => {
  const selectie = selecteerMeldingFotos(
    [koppeling],
    [
      foto(),
      foto({
        id: 53,
        controle_afwijking_id: null,
      }),
      foto({
        id: 54,
        controle_resultaat_id: null,
      }),
      foto({
        id: 55,
        inspectie_id: 999,
      }),
      foto({
        id: 56,
        controle_resultaat_id: 9999,
      }),
      foto({
        id: 57,
        controle_afwijking_id: 999,
      }),
      foto({
        id: 58,
        controle_afwijking_id: null,
        controle_resultaat_id: 9999,
      }),
    ],
  );

  assert.deepEqual(
    selectie.map((item) => item.id),
    [52, 53, 54],
  );
});

test("meldingsquery beperkt afwijkingen op melding en woning zonder statusfilter", () => {
  const service = lees(
    "src/services/meldingsfotos-server.ts",
  );

  assert.match(
    service,
    /\.eq\("melding_id", meldingId\)/,
  );
  assert.match(
    service,
    /\.eq\("woning_id", woningId\)/,
  );
  assert.match(
    service,
    /controle_afwijking_id\.in/,
  );
  assert.match(
    service,
    /controle_resultaat_id\.in/,
  );
  assert.doesNotMatch(
    service,
    /\.eq\("status"|\.neq\("status"|\.in\("status"/,
  );
  assert.match(
    service,
    /createSignedUrl/,
  );
});

test("foto krijgt een voorbeeld, omschrijving, type en link naar een nieuw tabblad", () => {
  const html = renderToStaticMarkup(
    createElement(MeldingFotoGalerij, {
      fotos: [foto()],
      laadfout: false,
    }),
  );

  assert.match(html, /Foto&#x27;s bij deze melding/);
  assert.match(html, />Situatie</);
  assert.match(html, /Zichtbare schade/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /volledig formaat/);
});

test("maakt geen gekoppelde foto's en een laadfout duidelijk verschillend", () => {
  const leeg = renderToStaticMarkup(
    createElement(MeldingFotoGalerij, {
      fotos: [],
      laadfout: false,
    }),
  );
  const fout = renderToStaticMarkup(
    createElement(MeldingFotoGalerij, {
      fotos: [],
      laadfout: true,
    }),
  );

  assert.match(leeg, /geen foto&#x27;s aan deze melding/);
  assert.doesNotMatch(leeg, /konden niet worden geladen/);
  assert.match(fout, /konden niet worden geladen/);
  assert.match(fout, /melding[\s\S]*leesbaar/);
  assert.doesNotMatch(fout, /geen foto&#x27;s aan deze melding/);
});

test("meldingsdetail houdt de melding leesbaar wanneer fotoladen faalt", () => {
  const detail = lees(
    "src/app/woningen/[id]/meldingen/[meldingId]/page.tsx",
  );

  const omschrijving = detail.indexOf(
    "{melding.omschrijving}",
  );
  const galerij = detail.indexOf(
    "<MeldingFotoGalerij",
  );

  assert.ok(omschrijving >= 0);
  assert.ok(galerij > omschrijving);
  assert.match(detail, /try \{[\s\S]*getMeldingsFotos/);
  assert.match(detail, /catch \(fout\)[\s\S]*fotoLaadfout = true/);
  assert.match(detail, /console\.error/);
});
