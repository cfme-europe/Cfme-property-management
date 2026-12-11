import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { isConcreteAfhandeling } from "@/lib/afhandeling";
import { groepeerOpvolging } from "@/services/opvolging-groepering";
import type { ControleAfwijkingBeheer } from "@/types/controleafwijking";
import type { Melding } from "@/types/melding";
import type { Taak } from "@/types/taak";

const migratie = readFileSync(
  "supabase/migrations/20261211160000_afhandeling_aantoonbaar.sql",
  "utf8",
);

async function maakDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create function auth.uid() returns uuid
      language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table public.profiles(id uuid primary key);
    create table public.inspecties(
      id bigint primary key,
      woning_id bigint not null
    );
    create table public.meldingen(
      id bigint primary key,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      woning_id bigint not null,
      inspectie_id bigint references public.inspecties(id),
      titel text not null,
      omschrijving text not null,
      categorie text not null,
      prioriteit text not null default 'normaal',
      status text not null default 'open',
      melddatum date not null default current_date,
      oplosdatum date,
      verantwoordelijke text,
      oplossing text,
      extern_referentienummer text,
      opmerkingen text
    );
    create table public.taken(
      id bigint primary key,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      woning_id bigint not null,
      inspectie_id bigint references public.inspecties(id),
      melding_id bigint references public.meldingen(id),
      object_id bigint,
      compliance_werkpunt_id bigint,
      titel text not null,
      omschrijving text,
      categorie text not null default 'overig',
      prioriteit text not null default 'normaal',
      status text not null default 'open',
      startdatum date,
      deadline date,
      afgerond_op date,
      toegewezen_aan text,
      externe_referentie text,
      opmerkingen text
    );
    create table public.controle_afwijkingen(
      id bigint primary key,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      woning_id bigint not null,
      inspectie_id bigint,
      controle_resultaat_id bigint not null,
      melding_id bigint references public.meldingen(id),
      taak_id bigint references public.taken(id),
      gebrek_type text not null,
      toelichting text not null,
      status text not null default 'open',
      oplossing text,
      opgelost_at timestamptz,
      opgelost_door uuid references public.profiles(id),
      herstelbewijs_verplicht boolean not null default false
    );
    create table public.compliance_werkpunten(
      id bigint primary key,
      woning_id bigint not null,
      object_id bigint not null,
      verplichting_id bigint not null,
      titel text not null,
      omschrijving text,
      status text not null default 'open',
      opgelost_op timestamptz,
      genegeerd_op timestamptz
    );
    create table public.object_compliance_overzicht(
      object_id bigint not null,
      verplichting_id bigint not null,
      compliance_status text not null,
      certificering_id bigint,
      document_id bigint
    );
    create table public.inspectie_fotos(
      id bigint primary key,
      created_at timestamptz not null default now(),
      inspectie_id bigint not null references public.inspecties(id),
      controle_resultaat_id bigint,
      controle_afwijking_id bigint,
      foto_type text not null default 'situatie'
    );
    create function public.mag_wijzigen() returns boolean
      language sql stable
      as $$ select true $$;
    insert into public.profiles(id) values
      ('00000000-0000-0000-0000-000000000001');
    insert into public.inspecties values (62, 14);
  `);

  await db.exec(migratie);
  await db.exec(migratie);
  await db.exec(`
    set "request.jwt.claim.sub" =
      '00000000-0000-0000-0000-000000000001';
  `);
  return db;
}

test("migratie bewaakt concrete handmatige schade-afhandeling en passend bewijs", async () => {
  const db = await maakDatabase();

  await db.exec(`
    insert into public.meldingen(
      id, woning_id, inspectie_id, titel, omschrijving,
      categorie, status
    ) values (
      145, 14, 62, 'Keuken 1 schade', 'Zichtbare schade',
      'schade', 'open'
    );
  `);

  await assert.rejects(
    db.exec(`
      update public.meldingen
      set status = 'opgelost', oplossing = ''
      where id = 145
    `),
    /concrete oplossing/i,
  );
  await assert.rejects(
    db.exec(`
      update public.meldingen
      set status = 'opgelost',
          oplossing = 'Automatisch aangemaakt door Compliance Intelligence.'
      where id = 145
    `),
    /concrete oplossing/i,
  );

  await db.exec(`
    insert into public.inspectie_fotos(
      id, inspectie_id, melding_id, foto_type
    ) values (51, 62, 145, 'situatie');
  `);
  await assert.rejects(
    db.exec(`
      update public.meldingen
      set status = 'opgelost',
          oplossing = 'Schade verwijderd en keuken gecontroleerd.'
      where id = 145
    `),
    /Passend na-herstel- of herstelbewijs ontbreekt/i,
  );

  await db.exec(`
    insert into public.inspectie_fotos(
      id, inspectie_id, melding_id, foto_type
    ) values (52, 62, 145, 'herstelbewijs');
    update public.meldingen
    set status = 'opgelost',
        oplossing = 'Schade verwijderd en keuken gecontroleerd.'
    where id = 145;
  `);

  const { rows } = await db.query<{
    afhandelwijze: string;
    afhandeling_type: string;
    afgehandeld_door: string;
  }>(`
    select afhandelwijze, afhandeling_type,
           afgehandeld_door::text
    from public.meldingen
    where id = 145
  `);
  assert.equal(rows[0]?.afhandelwijze, "handmatig");
  assert.equal(rows[0]?.afhandeling_type, "uitgevoerd");
  assert.equal(
    rows[0]?.afgehandeld_door,
    "00000000-0000-0000-0000-000000000001",
  );

  await db.close();
});

test("verkeerd gekoppeld herstelbewijs en alleen situatiefoto worden geweigerd", async () => {
  const db = await maakDatabase();
  await db.exec(`
    insert into public.meldingen(
      id, woning_id, inspectie_id, titel, omschrijving,
      categorie, prioriteit, status, melddatum
    ) values
      (1, 14, 62, 'Melding een', 'Beschadiging een', 'schade', 'normaal', 'open', current_date),
      (2, 14, 62, 'Melding twee', 'Beschadiging twee', 'schade', 'normaal', 'open', current_date);
    insert into public.inspectie_fotos(
      id, inspectie_id, melding_id, foto_type
    ) values
      (1, 62, 2, 'na_herstel'),
      (2, 62, 1, 'situatie');
  `);

  await assert.rejects(
    db.exec(`
      update public.meldingen
      set status = 'opgelost',
          oplossing = 'Reparatie uitgevoerd en nader gecontroleerd.'
      where id = 1
    `),
    /Passend na-herstel- of herstelbewijs ontbreekt/i,
  );
  await db.close();
});

test("automatische compliance-afhandeling vereist een geldige exacte registratie", async () => {
  const db = await maakDatabase();
  await db.exec(`
    insert into public.compliance_werkpunten(
      id, woning_id, object_id, verplichting_id,
      titel, status
    ) values (10, 14, 101, 202, 'Keuring ontbreekt', 'open');
    insert into public.taken(
      id, woning_id, inspectie_id, object_id,
      compliance_werkpunt_id, titel, omschrijving,
      categorie, status
    ) values (
      20, 14, 62, 101, 10, 'Keuring herstellen',
      'Geldige keuring ontbreekt.', 'veiligheid', 'open'
    );
  `);

  await assert.rejects(
    db.exec(`
      update public.taken
      set status = 'afgerond',
          oplossing = 'Keuring uitgevoerd en gecontroleerd.'
      where id = 20
    `),
    /juiste geldige registratie/i,
  );

  await db.exec(`
    insert into public.object_compliance_overzicht(
      object_id, verplichting_id, compliance_status,
      certificering_id
    ) values (101, 202, 'compliant', 303);
    update public.compliance_werkpunten
    set status = 'opgelost'
    where id = 10;
    update public.taken
    set status = 'afgerond'
    where id = 20;
  `);

  const { rows } = await db.query<{
    oplossing: string;
    afhandelwijze: string;
    afhandelbron_verwijzing: string;
  }>(`
    select oplossing, afhandelwijze,
           afhandelbron_verwijzing
    from public.taken
    where id = 20
  `);
  assert.equal(rows[0]?.afhandelwijze, "automatisch");
  assert.match(rows[0]?.oplossing ?? "", /certificering 303/);
  assert.match(
    rows[0]?.afhandelbron_verwijzing ?? "",
    /compliance_werkpunt:10;registratie:303/,
  );
  await db.close();
});

test("verdwijnen uit compliance-overzicht sluit het werkpunt niet stilzwijgend", async () => {
  const db = await maakDatabase();
  await db.exec(`
    insert into public.compliance_werkpunten(
      id, woning_id, object_id, verplichting_id,
      titel, status
    ) values (11, 14, 101, 202, 'Registratie ontbreekt', 'open');
    update public.compliance_werkpunten
    set status = 'opgelost'
    where id = 11;
  `);

  const { rows } = await db.query<{ status: string }>(
    "select status from public.compliance_werkpunten where id = 11",
  );
  assert.equal(rows[0]?.status, "open");
  await db.close();
});

test("centrale werklijst-RPC houdt gekoppelde dossiers consistent", async () => {
  const db = await maakDatabase();
  await db.exec(`
    insert into public.meldingen(
      id, woning_id, inspectie_id, titel, omschrijving,
      categorie, status, opmerkingen
    ) values (
      80, 14, 62, 'Kapotte kast', 'De kast sluit niet.',
      'onderhoud', 'open',
      'Automatisch aangemaakt vanuit controleafwijking 1.'
    );
    insert into public.taken(
      id, woning_id, inspectie_id, melding_id,
      titel, omschrijving, categorie, status, opmerkingen
    ) values (
      81, 14, 62, 80, 'Kast repareren',
      'De kast sluit niet.', 'onderhoud', 'open',
      'Automatisch aangemaakt vanuit controleafwijking 1.'
    );
  `);

  await assert.rejects(
    db.exec(`
      select public.beheer_opvolgitem(
        'melding', 80, 14, 'afgehandeld',
        'Onderhoudsbedrijf', null, ''
      )
    `),
    /concrete afhandelverklaring/i,
  );

  await db.exec(`
    select public.beheer_opvolgitem(
      'melding', 80, 14, 'afgehandeld',
      'Onderhoudsbedrijf', null,
      'Scharnieren vervangen; kast sluit weer volledig.'
    );
  `);

  const gekoppeld = await db.query<{
    melding_status: string;
    taak_status: string;
    melding_oplossing: string;
    taak_oplossing: string;
    taak_opmerkingen: string;
  }>(`
    select
      melding.status as melding_status,
      taak.status as taak_status,
      melding.oplossing as melding_oplossing,
      taak.oplossing as taak_oplossing,
      taak.opmerkingen as taak_opmerkingen
    from public.meldingen melding
    join public.taken taak on taak.melding_id = melding.id
    where melding.id = 80
  `);

  assert.equal(gekoppeld.rows[0]?.melding_status, "opgelost");
  assert.equal(gekoppeld.rows[0]?.taak_status, "afgerond");
  assert.equal(
    gekoppeld.rows[0]?.melding_oplossing,
    gekoppeld.rows[0]?.taak_oplossing,
  );
  assert.equal(
    gekoppeld.rows[0]?.taak_opmerkingen,
    "Automatisch aangemaakt vanuit controleafwijking 1.",
  );

  await db.exec(`
    select public.beheer_opvolgitem(
      'melding', 80, 14, 'niet_relevant',
      'Onderhoudsbedrijf', null,
      'Geen herstel uitgevoerd: kast valt buiten de opdracht.'
    );
  `);
  const nietRelevant = await db.query<{
    afhandeling_type: string;
    status: string;
    taak_type: string;
  }>(`
    select melding.afhandeling_type, melding.status,
           taak.afhandeling_type as taak_type
    from public.meldingen melding
    join public.taken taak on taak.melding_id = melding.id
    where melding.id = 80
  `);
  assert.equal(nietRelevant.rows[0]?.afhandeling_type, "niet_relevant");
  assert.equal(nietRelevant.rows[0]?.status, "opgelost");
  assert.equal(nietRelevant.rows[0]?.taak_type, "niet_relevant");
  await db.close();
});

test("automatische controle- en energieafsluiting ontvangt bron en concrete verklaring", async () => {
  const db = await maakDatabase();
  await db.exec(`
    insert into public.meldingen(
      id, woning_id, inspectie_id, titel, omschrijving,
      categorie, status
    ) values
      (90, 14, 62, 'Controlepunt', 'Deur sluit niet.',
       'onderhoud', 'open'),
      (91, 14, 62, 'Energieafwijking', 'Verbruik is onwaarschijnlijk.',
       'overig', 'open');
    insert into public.taken(
      id, woning_id, inspectie_id, melding_id,
      titel, omschrijving, categorie, status, externe_referentie,
      opmerkingen
    ) values
      (92, 14, 62, 90, 'Opvolgen controlepunt',
       'Deur sluit niet.', 'onderhoud', 'open', null, null),
      (93, 14, 62, 91, 'Controleer energie',
       'Verbruik is onwaarschijnlijk.', 'administratie', 'open',
       'energy_intelligence:44',
       'Automatisch aangemaakt door Energy Intelligence.');
    insert into public.controle_afwijkingen(
      id, woning_id, inspectie_id, controle_resultaat_id,
      melding_id, taak_id, gebrek_type, toelichting,
      status
    ) values (
      94, 14, 62, 4438, 90, 92, 'defect',
      'Deur sluit niet.', 'open'
    );
    update public.controle_afwijkingen
    set status = 'opgelost',
        oplossing = 'Deurslot afgesteld; deur sluit en vergrendelt gecontroleerd.'
    where id = 94;
    update public.meldingen
    set status = 'opgelost',
        oplossing = 'Afwijking opgelost.',
        extern_referentienummer = 'controle_afwijking:94:melding'
    where id = 90;
    update public.taken
    set status = 'afgerond'
    where id = 92;
    update public.meldingen
    set status = 'opgelost',
        oplossing = 'Energieanalyse geeft geen actieve afwijking meer.',
        extern_referentienummer = 'energy_intelligence:44'
    where id = 91;
    update public.taken
    set status = 'afgerond'
    where id = 93;
  `);

  const { rows } = await db.query<{
    titel: string;
    afhandelwijze: string;
    bron: string;
    oplossing: string;
  }>(`
    select titel, afhandelwijze, afhandelbron_verwijzing as bron, oplossing
    from (
      select titel, afhandelwijze, afhandelbron_verwijzing, oplossing from public.meldingen
      where id in (90, 91)
      union all
      select titel, afhandelwijze, afhandelbron_verwijzing, oplossing from public.taken
      where id in (92, 93)
    ) dossiers
    order by titel
  `);
  assert.equal(rows.length, 4);
  assert.ok(rows.every((rij) => rij.afhandelwijze === "automatisch"));
  assert.ok(rows.every((rij) => rij.bron.length > 0));
  assert.ok(rows.every((rij) => rij.oplossing.length >= 10));
  assert.ok(
    rows.some(
      (rij) =>
        rij.oplossing ===
        "Deurslot afgesteld; deur sluit en vergrendelt gecontroleerd.",
    ),
  );
  await db.close();
});

test("standaard aanmaaktekst en oorspronkelijke taakomschrijving zijn geen oplossing", () => {
  assert.equal(
    isConcreteAfhandeling(
      "Automatisch aangemaakt door Compliance Intelligence.",
    ),
    false,
  );
  assert.equal(
    isConcreteAfhandeling(
      "Kast is beschadigd",
      "Kast is beschadigd",
    ),
    false,
  );
  assert.equal(
    isConcreteAfhandeling(
      "Kast is hersteld en de sluiting is gecontroleerd.",
      "Kast is beschadigd",
    ),
    true,
  );
});

test("werklijst toont taakoplossing en gebruikt opmerkingen nooit als afhandeling", () => {
  const taak = {
    id: 3,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    woning_id: 14,
    inspectie_id: null,
    melding_id: null,
    titel: "Bestaande taak",
    omschrijving: "Origineel probleem",
    categorie: "schade",
    prioriteit: "hoog",
    status: "afgerond",
    startdatum: null,
    deadline: null,
    afgerond_op: "2026-01-02",
    toegewezen_aan: null,
    externe_referentie: null,
    opmerkingen: "Automatisch aangemaakt door Compliance Intelligence.",
    oplossing: "Schade hersteld en gecontroleerd.",
    herstelbewijs_aantal: 1,
  } satisfies Taak;
  const items = groepeerOpvolging(
    [] as ControleAfwijkingBeheer[],
    [] as Melding[],
    [taak],
  );

  assert.equal(
    items[0]?.oplossing,
    "Schade hersteld en gecontroleerd.",
  );
  assert.equal(items[0]?.bewijs_aantal, 1);
  assert.equal(items[0]?.bewijs_vereist, true);
});

test("database-RPC en UI bewaren rechten, bewijs en niet-relevante verklaring", () => {
  assert.match(migratie, /if not public\.mag_wijzigen\(\)/);
  assert.match(
    migratie,
    /afhandeling_type = 'niet_relevant'|v_afhandeling_type/,
  );
  assert.match(
    migratie,
    /heeft_passend_herstelbewijs/,
  );
  assert.match(
    migratie,
    /afhandelbron_verwijzing/,
  );

  const component = readFileSync(
    "src/components/opvolging/OpvolgingOverzicht.tsx",
    "utf8",
  );
  assert.match(component, /Uitgevoerde oplossing en resultaat/);
  assert.match(component, /Eigen verklaring waarom niet uitgevoerd/);
  assert.match(
    component,
    /situatiefoto telt niet mee/,
  );
});

test("herstelupload registreert type en direct dossier zonder dubbele koppelroute", () => {
  const uploadService = readFileSync(
    "src/services/inspectiefotos.ts",
    "utf8",
  );
  const uploader = readFileSync(
    "src/components/inspecties/InspectieFotoUpload.tsx",
    "utf8",
  );

  assert.match(uploadService, /melding_id: invoer\.melding_id/);
  assert.match(uploadService, /taak_id: invoer\.taak_id/);
  assert.match(uploadService, /foto_type: invoer\.foto_type/);
  assert.match(uploader, /fotoType = "situatie"/);
  assert.match(uploader, /foto_type: fotoType/);
  assert.match(
    readFileSync(
      "src/components/inspecties/DossierBewijsKoppelen.tsx",
      "utf8",
    ),
    /zonder hetzelfde bestand opnieuw te uploaden/,
  );
  assert.match(
    uploadService,
    /\.is\("melding_id", null\)/,
  );
});

test("bestaand ongekoppeld herstelbewijs kan zonder upload worden hergebruikt", async () => {
  const db = await maakDatabase();
  await db.exec(`
    insert into public.meldingen(
      id, woning_id, inspectie_id, titel, omschrijving,
      categorie, status
    ) values (
      70, 14, 62, 'Schade opnieuw koppelen',
      'Vloerbeschadiging.', 'schade', 'open'
    );
    insert into public.inspectie_fotos(
      id, inspectie_id, foto_type
    ) values (70, 62, 'herstelbewijs');
    update public.inspectie_fotos
    set melding_id = 70
    where id = 70;
  `);

  const { rows } = await db.query<{ melding_id: number }>(
    "select melding_id from public.inspectie_fotos where id = 70",
  );
  assert.equal(rows[0]?.melding_id, 70);

  await db.exec(`
    update public.meldingen
    set status = 'opgelost',
        oplossing = 'Vloer hersteld; oppervlak opnieuw gecontroleerd.'
    where id = 70;
  `);
  await db.close();
});

test("dubbele controlebriefing-afhandeling verwijst naar centrale werklijst", () => {
  const component = readFileSync(
    "src/components/intelligence/ControlebriefingOverzicht.tsx",
    "utf8",
  );

  assert.match(component, /werklijstBronnen/);
  assert.match(component, /centraal afgehandeld in/);
  assert.match(component, /Naar werklijst/);
  assert.match(component, /<IntelligenceWerkpuntActies/);
});
