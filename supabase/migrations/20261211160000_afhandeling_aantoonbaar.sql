-- Aantoonbare afhandeling voor meldingen, taken, controleafwijkingen en compliance.
-- Bestaande dossiers worden niet gecorrigeerd; toekomstige afsluittransities worden bewaakt.

alter table public.inspectie_fotos
  add column if not exists melding_id bigint
    references public.meldingen(id)
    on update cascade
    on delete set null,
  add column if not exists taak_id bigint
    references public.taken(id)
    on update cascade
    on delete set null;

create index if not exists inspectie_fotos_melding_idx
  on public.inspectie_fotos(melding_id);

create index if not exists inspectie_fotos_taak_idx
  on public.inspectie_fotos(taak_id);

alter table public.meldingen
  add column if not exists afgehandeld_at timestamptz,
  add column if not exists afgehandeld_door uuid
    references public.profiles(id)
    on update cascade
    on delete set null,
  add column if not exists afhandelwijze text,
  add column if not exists afhandeling_type text,
  add column if not exists afhandelreden text,
  add column if not exists afhandelbron_type text,
  add column if not exists afhandelbron_verwijzing text;

alter table public.taken
  add column if not exists oplossing text,
  add column if not exists afgehandeld_at timestamptz,
  add column if not exists afgehandeld_door uuid
    references public.profiles(id)
    on update cascade
    on delete set null,
  add column if not exists afhandelwijze text,
  add column if not exists afhandeling_type text,
  add column if not exists afhandelreden text,
  add column if not exists afhandelbron_type text,
  add column if not exists afhandelbron_verwijzing text;

alter table public.controle_afwijkingen
  add column if not exists afhandelwijze text,
  add column if not exists afhandeling_type text,
  add column if not exists afhandelreden text,
  add column if not exists afhandelbron_type text,
  add column if not exists afhandelbron_verwijzing text;

alter table public.compliance_werkpunten
  add column if not exists afhandelwijze text,
  add column if not exists afhandeling_type text,
  add column if not exists afhandelreden text,
  add column if not exists afhandelbron_type text,
  add column if not exists afhandelbron_verwijzing text,
  add column if not exists afgehandeld_door uuid
    references public.profiles(id)
    on update cascade
    on delete set null;

create or replace function public.afhandelingstekst_geldig(
  p_tekst text,
  p_oorspronkelijk text
)
returns boolean
language sql
immutable
set search_path = public
as $$
  select
    length(trim(coalesce(p_tekst, ''))) >= 10
    and lower(trim(coalesce(p_tekst, ''))) not in (
      'afgehandeld',
      'opgelost',
      'gereed',
      'afwijking opgelost.',
      'melding opgelost.',
      'taak afgerond.'
    )
    and lower(trim(coalesce(p_tekst, ''))) not like
      'automatisch aangemaakt%'
    and lower(regexp_replace(
      trim(coalesce(p_tekst, '')),
      '\s+',
      ' ',
      'g'
    )) <> lower(regexp_replace(
      trim(coalesce(p_oorspronkelijk, '')),
      '\s+',
      ' ',
      'g'
    ))
$$;

create or replace function public.heeft_passend_herstelbewijs(
  p_afwijking_id bigint default null,
  p_melding_id bigint default null,
  p_taak_id bigint default null
)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.inspectie_fotos foto
    left join public.controle_afwijkingen afwijking
      on afwijking.id = foto.controle_afwijking_id
    where foto.foto_type in ('na_herstel', 'herstelbewijs')
      and (
        (
          p_afwijking_id is not null
          and foto.controle_afwijking_id = p_afwijking_id
          and afwijking.inspectie_id is not distinct from
            foto.inspectie_id
        )
        or (
          p_melding_id is not null
          and (
            foto.melding_id = p_melding_id
            or afwijking.melding_id = p_melding_id
          )
        )
        or (
          p_taak_id is not null
          and (
            foto.taak_id = p_taak_id
            or afwijking.taak_id = p_taak_id
          )
        )
      )
  )
$$;

create or replace function public.bewaak_inspectiefoto_dossierkoppeling()
returns trigger
language plpgsql
as $$
declare
  v_woning_id bigint;
  v_inspectie_woning_id bigint;
  v_dossier_woning_id bigint;
  v_dossier_inspectie_id bigint;
begin
  select inspectie.woning_id
  into v_inspectie_woning_id
  from public.inspecties inspectie
  where inspectie.id = new.inspectie_id;

  if v_inspectie_woning_id is null then
    raise exception 'De inspectie van de foto bestaat niet.';
  end if;

  if new.melding_id is not null and new.taak_id is not null then
    raise exception
      'Een bewijsfoto moet aan één direct dossier zijn gekoppeld.';
  end if;

  if (
    new.melding_id is not null
    or new.taak_id is not null
  ) and (
    new.controle_afwijking_id is not null
    or new.controle_resultaat_id is not null
  ) then
    raise exception
      'Gebruik voor controlebewijs de controleafwijkingskoppeling in plaats van een dubbele dossierkoppeling.';
  end if;

  if new.melding_id is not null then
    select melding.woning_id, melding.inspectie_id
    into v_dossier_woning_id, v_dossier_inspectie_id
    from public.meldingen melding
    where melding.id = new.melding_id;
  elsif new.taak_id is not null then
    select taak.woning_id, taak.inspectie_id
    into v_dossier_woning_id, v_dossier_inspectie_id
    from public.taken taak
    where taak.id = new.taak_id;
  end if;

  if (
    new.melding_id is not null
    or new.taak_id is not null
  ) and (
    v_dossier_woning_id is null
    or v_dossier_woning_id <> v_inspectie_woning_id
    or v_dossier_inspectie_id is distinct from new.inspectie_id
  ) then
    raise exception
      'De bewijsfoto, inspectie en dossier moeten bij dezelfde woning en inspectie horen.';
  end if;

  if new.controle_afwijking_id is not null then
    select afwijking.woning_id
    into v_woning_id
    from public.controle_afwijkingen afwijking
    where afwijking.id = new.controle_afwijking_id
      and afwijking.inspectie_id = new.inspectie_id;

    if v_woning_id is null
      or v_woning_id <> v_inspectie_woning_id
    then
      raise exception
        'De foto hoort niet bij de geselecteerde controleafwijking en inspectie.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists inspectie_fotos_dossierkoppeling
  on public.inspectie_fotos;

create trigger inspectie_fotos_dossierkoppeling
before insert or update of
  inspectie_id,
  controle_resultaat_id,
  controle_afwijking_id,
  melding_id,
  taak_id
on public.inspectie_fotos
for each row
execute function public.bewaak_inspectiefoto_dossierkoppeling();

create or replace function public.bewaak_controleafwijking_afhandeling()
returns trigger
language plpgsql
as $$
declare
  v_is_afsluiting boolean;
begin
  v_is_afsluiting :=
    new.status in ('opgelost', 'geaccepteerd', 'niet_relevant')
    and (
      tg_op = 'INSERT'
      or old.status is distinct from new.status
      or old.oplossing is distinct from new.oplossing
      or old.afhandelwijze is distinct from new.afhandelwijze
      or old.afhandelreden is distinct from new.afhandelreden
    );

  if not v_is_afsluiting then
    return new;
  end if;

  if not public.afhandelingstekst_geldig(
    new.oplossing,
    new.toelichting
  ) then
    raise exception
      'Vul een concrete afhandelverklaring in die verschilt van de probleemomschrijving.';
  end if;

  if new.status in ('geaccepteerd', 'niet_relevant') then
    new.afhandeling_type := 'niet_relevant';
  else
    new.afhandeling_type := 'uitgevoerd';
  end if;

  if new.status = 'opgelost'
    and (
      new.gebrek_type = 'beschadiging'
      or new.herstelbewijs_verplicht
    )
    and not public.heeft_passend_herstelbewijs(
      p_afwijking_id := new.id
    )
  then
    raise exception
      'Passend na-herstel- of herstelbewijs ontbreekt bij deze controleafwijking.';
  end if;

  if new.afhandelwijze is null then
    new.afhandelwijze := 'handmatig';
  end if;

  if new.afhandelwijze not in ('handmatig', 'automatisch') then
    raise exception 'Ongeldige afhandelwijze.';
  end if;

  if new.afhandelwijze = 'handmatig'
    and coalesce(new.opgelost_door, auth.uid()) is null
  then
    raise exception
      'De gebruiker die handmatig afhandelt moet aantoonbaar zijn.';
  end if;

  if new.afhandelwijze = 'automatisch'
    and (
      nullif(trim(coalesce(new.afhandelreden, '')), '') is null
      or nullif(trim(coalesce(new.afhandelbron_type, '')), '') is null
      or nullif(trim(coalesce(new.afhandelbron_verwijzing, '')), '') is null
    )
  then
    raise exception
      'Automatische afhandeling vereist een concrete reden en bronverwijzing.';
  end if;

  if new.status = 'opgelost' then
    new.opgelost_at := coalesce(new.opgelost_at, now());
    new.opgelost_door :=
      coalesce(new.opgelost_door, auth.uid());
  else
    new.opgelost_at := null;
    new.opgelost_door := null;
  end if;

  return new;
end;
$$;

drop trigger if exists controle_afwijkingen_afhandeling_bewaken
  on public.controle_afwijkingen;

create trigger controle_afwijkingen_afhandeling_bewaken
before insert or update
on public.controle_afwijkingen
for each row
execute function public.bewaak_controleafwijking_afhandeling();

create or replace function public.bewaak_melding_afhandeling()
returns trigger
language plpgsql
as $$
declare
  v_afwijking public.controle_afwijkingen%rowtype;
  v_is_afsluiting boolean;
begin
  v_is_afsluiting :=
    new.status = 'opgelost'
    and (
      tg_op = 'INSERT'
      or old.status is distinct from new.status
      or old.oplossing is distinct from new.oplossing
      or old.afhandeling_type is distinct from new.afhandeling_type
      or old.afhandelwijze is distinct from new.afhandelwijze
      or old.afhandelreden is distinct from new.afhandelreden
    );

  if not v_is_afsluiting then
    if new.status <> 'opgelost' then
      new.afgehandeld_at := null;
      new.afgehandeld_door := null;
      new.afhandelwijze := null;
      new.afhandeling_type := null;
      new.afhandelreden := null;
      new.afhandelbron_type := null;
      new.afhandelbron_verwijzing := null;
    end if;
    return new;
  end if;

  if new.id is not null then
    select *
    into v_afwijking
    from public.controle_afwijkingen afwijking
    where afwijking.melding_id = new.id
      and afwijking.status in ('opgelost', 'geaccepteerd', 'niet_relevant')
    order by
      (afwijking.status = 'opgelost') desc,
      afwijking.updated_at desc
    limit 1;
  end if;

  if found and not public.afhandelingstekst_geldig(
    new.oplossing,
    new.omschrijving
  ) then
    new.oplossing := v_afwijking.oplossing;
    new.afhandeling_type := v_afwijking.afhandeling_type;
    new.afhandelwijze := 'automatisch';
    new.afhandelreden :=
      'Afhandeling overgenomen uit controleafwijking ' ||
      v_afwijking.id || '.';
    new.afhandelbron_type := 'controle_afwijking';
    new.afhandelbron_verwijzing :=
      'controle_afwijking:' || v_afwijking.id::text;
    new.afgehandeld_door := v_afwijking.opgelost_door;
  end if;

  if new.extern_referentienummer
    like 'energy_intelligence:%'
  then
    new.afhandelwijze := 'automatisch';
    new.afhandelreden :=
      coalesce(
        new.afhandelreden,
        'De actuele energieanalyse bevat geen actieve afwijking meer.'
      );
    new.afhandelbron_type := 'energy_intelligence';
    new.afhandelbron_verwijzing :=
      new.extern_referentienummer;
    if not public.afhandelingstekst_geldig(
      new.oplossing,
      new.omschrijving
    ) then
      new.oplossing := new.afhandelreden;
    end if;
  end if;

  if not public.afhandelingstekst_geldig(
    new.oplossing,
    new.omschrijving
  ) then
    raise exception
      'Vul een concrete oplossing in. Algemene opmerkingen of aanmaakteksten zijn geen afhandeling.';
  end if;

  new.afhandeling_type :=
    coalesce(new.afhandeling_type, 'uitgevoerd');

  if new.afhandeling_type not in (
    'uitgevoerd',
    'niet_relevant'
  ) then
    raise exception 'Ongeldig afhandelingstype.';
  end if;

  if new.afhandeling_type = 'uitgevoerd'
    and new.categorie = 'schade'
    and not public.heeft_passend_herstelbewijs(
      p_melding_id := new.id
    )
  then
    raise exception
      'Passend na-herstel- of herstelbewijs ontbreekt bij deze schademelding.';
  end if;

  new.afhandelwijze :=
    coalesce(new.afhandelwijze, 'handmatig');

  if new.afhandelwijze = 'handmatig'
    and coalesce(new.afgehandeld_door, auth.uid()) is null
  then
    raise exception
      'De gebruiker die handmatig afhandelt moet aantoonbaar zijn.';
  end if;

  if new.afhandelwijze = 'automatisch'
    and (
      nullif(trim(coalesce(new.afhandelreden, '')), '') is null
      or nullif(trim(coalesce(new.afhandelbron_type, '')), '') is null
      or nullif(trim(coalesce(new.afhandelbron_verwijzing, '')), '') is null
    )
  then
    raise exception
      'Automatische afhandeling vereist een concrete reden en bronverwijzing.';
  end if;

  new.afgehandeld_at :=
    coalesce(new.afgehandeld_at, now());
  new.afgehandeld_door :=
    coalesce(new.afgehandeld_door, auth.uid());

  return new;
end;
$$;

drop trigger if exists meldingen_afhandeling_bewaken
  on public.meldingen;

create trigger meldingen_afhandeling_bewaken
before insert or update
on public.meldingen
for each row
execute function public.bewaak_melding_afhandeling();

create or replace function public.bewaak_taak_afhandeling()
returns trigger
language plpgsql
as $$
declare
  v_afwijking public.controle_afwijkingen%rowtype;
  v_melding public.meldingen%rowtype;
  v_compliance public.compliance_werkpunten%rowtype;
  v_compliance_status text;
  v_certificering_id bigint;
  v_document_id bigint;
  v_archief_positie integer;
  v_is_afsluiting boolean;
begin
  v_is_afsluiting :=
    new.status in ('afgerond', 'geannuleerd')
    and (
      tg_op = 'INSERT'
      or old.status is distinct from new.status
      or old.oplossing is distinct from new.oplossing
      or old.afhandeling_type is distinct from new.afhandeling_type
      or old.afhandelwijze is distinct from new.afhandelwijze
      or old.afhandelreden is distinct from new.afhandelreden
    );

  if not v_is_afsluiting then
    if new.status not in ('afgerond', 'geannuleerd') then
      new.afgehandeld_at := null;
      new.afgehandeld_door := null;
      new.afhandelwijze := null;
      new.afhandeling_type := null;
      new.afhandelreden := null;
      new.afhandelbron_type := null;
      new.afhandelbron_verwijzing := null;
    end if;
    return new;
  end if;

  if new.status = 'geannuleerd' then
    new.afhandeling_type := 'niet_relevant';

    v_archief_positie :=
      position(
        'Geannuleerd bij woningarchivering'
        in coalesce(new.opmerkingen, '')
      );

    if v_archief_positie > 0 and new.oplossing is null then
      new.oplossing :=
        substring(
          coalesce(new.opmerkingen, '')
          from v_archief_positie
        );
      new.afhandelwijze := 'automatisch';
      new.afhandelreden :=
        'Taak geannuleerd wegens aantoonbare woningarchivering.';
      new.afhandelbron_type := 'woning_archivering';
      new.afhandelbron_verwijzing :=
        'woning:' || new.woning_id::text;
    end if;
  else
    new.afhandeling_type := 'uitgevoerd';
  end if;

  if new.id is not null then
    select *
    into v_afwijking
    from public.controle_afwijkingen afwijking
    where (
        afwijking.taak_id = new.id
        or (
          new.melding_id is not null
          and afwijking.melding_id = new.melding_id
        )
      )
      and afwijking.status in (
        'opgelost',
        'geaccepteerd',
        'niet_relevant'
      )
    order by
      (afwijking.status = 'opgelost') desc,
      afwijking.updated_at desc
    limit 1;
  end if;

  if found and not public.afhandelingstekst_geldig(
    new.oplossing,
    coalesce(new.omschrijving, new.titel)
  ) then
    new.oplossing := v_afwijking.oplossing;
    new.afhandeling_type := v_afwijking.afhandeling_type;
    new.afhandelwijze := 'automatisch';
    new.afhandelreden :=
      'Afhandeling overgenomen uit controleafwijking ' ||
      v_afwijking.id || '.';
    new.afhandelbron_type := 'controle_afwijking';
    new.afhandelbron_verwijzing :=
      'controle_afwijking:' || v_afwijking.id::text;
    new.afgehandeld_door := v_afwijking.opgelost_door;
  end if;

  if new.melding_id is not null
    and new.oplossing is null
  then
    select *
    into v_melding
    from public.meldingen melding
    where melding.id = new.melding_id
      and melding.status = 'opgelost';

    if found then
      new.oplossing := v_melding.oplossing;
      new.afhandeling_type := v_melding.afhandeling_type;
      new.afhandelwijze := 'automatisch';
      new.afhandelreden :=
        'Afhandeling overgenomen uit gekoppelde melding ' ||
        v_melding.id || '.';
      new.afhandelbron_type := 'melding';
      new.afhandelbron_verwijzing :=
        'melding:' || v_melding.id::text;
      new.afgehandeld_door := v_melding.afgehandeld_door;
    end if;
  end if;

  if new.compliance_werkpunt_id is not null
    and new.status = 'afgerond'
  then
    select *
    into v_compliance
    from public.compliance_werkpunten werkpunt
    where werkpunt.id = new.compliance_werkpunt_id
      and werkpunt.woning_id = new.woning_id;

    select
      overzicht.compliance_status,
      overzicht.certificering_id,
      overzicht.document_id
    into
      v_compliance_status,
      v_certificering_id,
      v_document_id
    from public.object_compliance_overzicht overzicht
    where overzicht.object_id = v_compliance.object_id
      and overzicht.verplichting_id =
        v_compliance.verplichting_id;

    if not found or v_compliance_status <> 'compliant' then
      raise exception
        'De juiste geldige registratie voor deze complianceverplichting ontbreekt.';
    end if;

    if not public.afhandelingstekst_geldig(
      new.oplossing,
      coalesce(new.omschrijving, new.titel)
    ) then
      new.oplossing := format(
        'Verplichting "%s" is aantoonbaar nageleefd via %s %s voor object %s.',
        v_compliance.titel,
        case
          when v_certificering_id is not null
            then 'certificering'
          else 'document'
        end,
        coalesce(
          v_certificering_id,
          v_document_id
        ),
        v_compliance.object_id
      );
    end if;
    new.afhandelwijze :=
      coalesce(new.afhandelwijze, 'automatisch');
    new.afhandeling_type := 'uitgevoerd';
    new.afhandelreden :=
      'Het centrale complianceoverzicht bevestigt een geldige registratie.';
    new.afhandelbron_type := 'compliance_verplichting';
    new.afhandelbron_verwijzing := format(
      'compliance_werkpunt:%s;registratie:%s',
      v_compliance.id,
      coalesce(v_certificering_id, v_document_id)
    );
  end if;

  if new.externe_referentie
    like 'energy_intelligence:%'
    and new.status = 'afgerond'
  then
    new.oplossing :=
      coalesce(
        new.oplossing,
        'De actuele energieanalyse heeft geen actieve afwijking meer vastgesteld.'
      );
    new.afhandelwijze := 'automatisch';
    new.afhandelreden :=
      'Automatische afsluiting volgt uit de actuele energieanalyse.';
    new.afhandelbron_type := 'energy_intelligence';
    new.afhandelbron_verwijzing :=
      new.externe_referentie;
  end if;

  if not public.afhandelingstekst_geldig(
    new.oplossing,
    coalesce(new.omschrijving, new.titel)
  ) then
    raise exception
      'Vul bij afronden of annuleren een eigen concrete verklaring in.';
  end if;

  if new.status = 'afgerond'
    and new.categorie = 'schade'
    and not public.heeft_passend_herstelbewijs(
      p_melding_id := new.melding_id,
      p_taak_id := new.id
    )
  then
    raise exception
      'Passend na-herstel- of herstelbewijs ontbreekt bij deze schadetaak.';
  end if;

  new.afhandelwijze :=
    coalesce(new.afhandelwijze, 'handmatig');

  if new.afhandelwijze = 'handmatig'
    and coalesce(new.afgehandeld_door, auth.uid()) is null
  then
    raise exception
      'De gebruiker die handmatig afhandelt moet aantoonbaar zijn.';
  end if;

  if new.afhandelwijze = 'automatisch'
    and (
      nullif(trim(coalesce(new.afhandelreden, '')), '') is null
      or nullif(trim(coalesce(new.afhandelbron_type, '')), '') is null
      or nullif(trim(coalesce(new.afhandelbron_verwijzing, '')), '') is null
    )
  then
    raise exception
      'Automatische afhandeling vereist een concrete reden en bronverwijzing.';
  end if;

  new.afgehandeld_at :=
    coalesce(new.afgehandeld_at, now());
  new.afgehandeld_door :=
    coalesce(new.afgehandeld_door, auth.uid());

  return new;
end;
$$;

drop trigger if exists taken_afhandeling_bewaken
  on public.taken;

create trigger taken_afhandeling_bewaken
before insert or update
on public.taken
for each row
execute function public.bewaak_taak_afhandeling();

create or replace function public.bewaak_compliance_werkpunt_afhandeling()
returns trigger
language plpgsql
as $$
declare
  v_status text;
  v_certificering_id bigint;
  v_document_id bigint;
  v_is_afsluiting boolean;
begin
  v_is_afsluiting :=
    new.status in ('opgelost', 'genegeerd')
    and (
      tg_op = 'INSERT'
      or old.status is distinct from new.status
      or old.afhandelreden is distinct from new.afhandelreden
    );

  if not v_is_afsluiting then
    return new;
  end if;

  if new.status = 'genegeerd' then
    if not public.afhandelingstekst_geldig(
      new.afhandelreden,
      new.omschrijving
    ) then
      raise exception
        'Een eigen verklaring voor niet relevant is verplicht.';
    end if;
    new.afhandeling_type := 'niet_relevant';
    new.afhandelwijze := 'handmatig';
  else
    select
      overzicht.compliance_status,
      overzicht.certificering_id,
      overzicht.document_id
    into
      v_status,
      v_certificering_id,
      v_document_id
    from public.object_compliance_overzicht overzicht
    where overzicht.object_id = new.object_id
      and overzicht.verplichting_id = new.verplichting_id;

    if not found or v_status <> 'compliant' then
      -- Het compliance-overzicht verdween, wijzigde of is nog niet compliant.
      -- Het werkpunt blijft open in plaats van de synchronisatietransactie te blokkeren.
      new.status := 'open';
      new.opgelost_op := null;
      new.afhandeling_type := null;
      new.afhandelwijze := null;
      new.afhandelreden := null;
      new.afhandelbron_type := null;
      new.afhandelbron_verwijzing := null;
      return new;
    end if;

    new.afhandeling_type := 'uitgevoerd';
    new.afhandelwijze :=
      coalesce(new.afhandelwijze, 'automatisch');
    new.afhandelreden := coalesce(
      nullif(trim(new.afhandelreden), ''),
      format(
        'Verplichting "%s" is aantoonbaar nageleefd voor object %s.',
        new.titel,
        new.object_id
      )
    );
    new.afhandelbron_type := 'compliance_verplichting';
    new.afhandelbron_verwijzing := format(
      'object:%s;verplichting:%s;registratie:%s',
      new.object_id,
      new.verplichting_id,
      coalesce(v_certificering_id, v_document_id)
    );
  end if;

  new.afgehandeld_door :=
    coalesce(new.afgehandeld_door, auth.uid());

  return new;
end;
$$;

drop trigger if exists compliance_werkpunten_afhandeling_bewaken
  on public.compliance_werkpunten;

create trigger compliance_werkpunten_afhandeling_bewaken
before insert or update
on public.compliance_werkpunten
for each row
execute function public.bewaak_compliance_werkpunt_afhandeling();

create or replace function public.beheer_opvolgitem(
  p_bron_type text,
  p_bron_id bigint,
  p_woning_id bigint,
  p_status text,
  p_verantwoordelijke text,
  p_deadline date,
  p_oplossing text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_nu timestamptz := now();
  v_vandaag date := current_date;
  v_verantwoordelijke text := nullif(btrim(coalesce(p_verantwoordelijke, '')), '');
  v_oplossing text := nullif(btrim(coalesce(p_oplossing, '')), '');
  v_melding public.meldingen%rowtype;
  v_taak public.taken%rowtype;
  v_afwijking public.controle_afwijkingen%rowtype;
  v_afhandeling_type text :=
    case
      when p_status = 'niet_relevant' then 'niet_relevant'
      when p_status = 'afgehandeld' then 'uitgevoerd'
      else null
    end;
begin
  if not public.mag_wijzigen() then
    raise exception 'Alleen management mag opvolging definitief beheren.';
  end if;

  if p_bron_type not in ('afwijking', 'melding', 'taak') then
    raise exception 'Ongeldig opvolgtype.';
  end if;

  if p_bron_id is null or p_bron_id <= 0
    or p_woning_id is null or p_woning_id <= 0
  then
    raise exception 'Ongeldig opvolgitem of woning.';
  end if;

  if p_status not in ('open', 'in_behandeling', 'afgehandeld', 'niet_relevant') then
    raise exception 'Ongeldige opvolgstatus.';
  end if;

  if p_status in ('afgehandeld', 'niet_relevant')
    and v_oplossing is null
  then
    raise exception 'Een concrete afhandelverklaring is verplicht.';
  end if;

  if p_bron_type = 'afwijking' then
    select * into v_afwijking
    from public.controle_afwijkingen
    where id = p_bron_id and woning_id = p_woning_id
    for update;

    if not found then
      raise exception 'Controleafwijking niet gevonden.';
    end if;

    if not public.afhandelingstekst_geldig(
      v_oplossing,
      v_afwijking.toelichting
    ) and p_status in ('afgehandeld', 'niet_relevant')
    then
      raise exception
        'De afhandeling moet concreet beschrijven wat is gedaan of waarom dit niet relevant is.';
    end if;

    if p_status = 'afgehandeld'
      and (
        v_afwijking.gebrek_type = 'beschadiging'
        or v_afwijking.herstelbewijs_verplicht
      )
      and not public.heeft_passend_herstelbewijs(
        p_afwijking_id := v_afwijking.id
      )
    then
      raise exception
        'Voeg eerst een na-herstel- of herstelbewijsfoto toe aan deze afwijking.';
    end if;

    update public.controle_afwijkingen
    set status = case p_status
        when 'open' then 'open'
        when 'in_behandeling' then 'in_opvolging'
        when 'afgehandeld' then 'opgelost'
        else 'niet_relevant'
      end,
      verantwoordelijke = v_verantwoordelijke,
      deadline = p_deadline,
      oplossing = case
        when p_status in ('afgehandeld', 'niet_relevant')
          then v_oplossing
        else null
      end,
      opgelost_at = case
        when p_status = 'afgehandeld'
          then coalesce(opgelost_at, v_nu)
        else null
      end,
      opgelost_door = case
        when p_status = 'afgehandeld'
          then auth.uid()
        else null
      end,
      afhandeling_type = v_afhandeling_type,
      afhandelwijze = case
        when v_afhandeling_type is not null
          then 'handmatig'
        else null
      end,
      afhandelreden = null,
      afhandelbron_type = null,
      afhandelbron_verwijzing = null,
      updated_at = v_nu
    where id = v_afwijking.id;

  elsif p_bron_type = 'melding' then
    select * into v_melding
    from public.meldingen
    where id = p_bron_id and woning_id = p_woning_id
    for update;

    if not found then
      raise exception 'Melding niet gevonden.';
    end if;

    update public.meldingen
    set status = case
        when p_status in ('afgehandeld', 'niet_relevant')
          then 'opgelost'
        else p_status
      end,
      verantwoordelijke = v_verantwoordelijke,
      oplossing = case
        when p_status in ('afgehandeld', 'niet_relevant')
          then v_oplossing
        else null
      end,
      oplosdatum = case
        when p_status in ('afgehandeld', 'niet_relevant')
          then coalesce(oplosdatum, v_vandaag)
        else null
      end,
      afhandeling_type = v_afhandeling_type,
      afhandelwijze = case
        when v_afhandeling_type is not null
          then 'handmatig'
        else null
      end,
      afhandelreden = null,
      afhandelbron_type = null,
      afhandelbron_verwijzing = null,
      updated_at = v_nu
    where id = v_melding.id;

    update public.taken
    set status = case
        when p_status = 'open' then 'open'
        when p_status = 'in_behandeling' then 'in_behandeling'
        when p_status = 'afgehandeld' then 'afgerond'
        else 'geannuleerd'
      end,
      toegewezen_aan = v_verantwoordelijke,
      deadline = p_deadline,
      afgerond_op = case
        when p_status = 'afgehandeld'
          then coalesce(afgerond_op, v_vandaag)
        else null
      end,
      oplossing = case
        when p_status in ('afgehandeld', 'niet_relevant')
          then v_oplossing
        else null
      end,
      afhandeling_type = v_afhandeling_type,
      afhandelwijze = case
        when v_afhandeling_type is not null
          then 'automatisch'
        else null
      end,
      afhandelreden = case
        when v_afhandeling_type is not null
          then 'Afhandeling overgenomen uit gekoppelde melding ' ||
            v_melding.id || '.'
        else null
      end,
      afhandelbron_type = case
        when v_afhandeling_type is not null then 'melding'
        else null
      end,
      afhandelbron_verwijzing = case
        when v_afhandeling_type is not null
          then 'melding:' || v_melding.id::text
        else null
      end,
      updated_at = v_nu
    where melding_id = v_melding.id
      and woning_id = p_woning_id;

    if not found and (
      p_status in ('open', 'in_behandeling')
      or p_deadline is not null
      or v_verantwoordelijke is not null
    ) then
      insert into public.taken (
        woning_id, inspectie_id, melding_id, titel, omschrijving,
        categorie, prioriteit, status, startdatum, deadline,
        toegewezen_aan, externe_referentie, opmerkingen
      ) values (
        v_melding.woning_id, v_melding.inspectie_id, v_melding.id,
        'Opvolgen – ' || v_melding.titel, v_melding.omschrijving,
        case when v_melding.categorie in (
          'schade','onderhoud','veiligheid',
          'schoonmaak','installatie'
        ) then v_melding.categorie else 'overig' end,
        v_melding.prioriteit,
        case when p_status = 'in_behandeling'
          then 'in_behandeling' else 'open' end,
        v_vandaag, p_deadline, v_verantwoordelijke,
        'melding:' || v_melding.id || ':opvolging',
        'Aangemaakt vanuit centrale opvolging.'
      );
    end if;

  else
    select * into v_taak
    from public.taken
    where id = p_bron_id and woning_id = p_woning_id
    for update;

    if not found then
      raise exception 'Taak niet gevonden.';
    end if;

    if v_taak.compliance_werkpunt_id is not null
      and p_status in ('afgehandeld', 'niet_relevant')
    then
      update public.compliance_werkpunten
      set
        status = case
          when p_status = 'afgehandeld'
            then 'opgelost'
          else 'genegeerd'
        end,
        afhandeling_type = v_afhandeling_type,
        afhandelwijze = 'handmatig',
        afhandelreden = v_oplossing,
        afhandelbron_type = 'werklijst_taak',
        afhandelbron_verwijzing =
          'taak:' || v_taak.id::text
      where id = v_taak.compliance_werkpunt_id
        and woning_id = p_woning_id;
    end if;

    update public.taken
    set status = case
        when p_status = 'open' then 'open'
        when p_status = 'in_behandeling' then 'in_behandeling'
        when p_status = 'afgehandeld' then 'afgerond'
        else 'geannuleerd'
      end,
      toegewezen_aan = v_verantwoordelijke,
      deadline = p_deadline,
      afgerond_op = case
        when p_status = 'afgehandeld'
          then coalesce(afgerond_op, v_vandaag)
        else null
      end,
      oplossing = case
        when p_status in ('afgehandeld', 'niet_relevant')
          then v_oplossing
        else null
      end,
      afhandeling_type = v_afhandeling_type,
      afhandelwijze = case
        when v_afhandeling_type is not null
          then 'handmatig'
        else null
      end,
      afhandelreden = null,
      afhandelbron_type = null,
      afhandelbron_verwijzing = null,
      updated_at = v_nu
    where id = v_taak.id;
  end if;

  return jsonb_build_object(
    'bron_type', p_bron_type,
    'bron_id', p_bron_id,
    'woning_id', p_woning_id,
    'status', p_status
  );
end;
$$;

revoke all on function public.beheer_opvolgitem(
  text, bigint, bigint, text, text, date, text
) from public, anon;

grant execute on function public.beheer_opvolgitem(
  text, bigint, bigint, text, text, date, text
) to authenticated, service_role;

comment on column public.taken.oplossing is
  'Concrete afhandelverklaring; taakopmerkingen blijven probleem- of beheercontext.';
