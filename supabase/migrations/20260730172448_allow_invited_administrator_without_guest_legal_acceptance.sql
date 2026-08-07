CREATE OR REPLACE FUNCTION private.capture_signup_legal_acceptance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  acceptance jsonb := coalesce(new.raw_user_meta_data -> 'legal_acceptance', new.raw_user_meta_data, '{}'::jsonb);
  legacy_accepted boolean;
  single_agreement_accepted boolean;
  has_current_versions boolean;
  is_valid boolean;
  is_internal_administrator boolean;
  terms_version text;
  waiver_version text;
  accepted_at text;
  client_user_agent text;
  client_platform text;
begin
  terms_version := coalesce(nullif(acceptance ->> 'terms_version', ''), '2026-07-27');
  waiver_version := coalesce(nullif(acceptance ->> 'waiver_version', ''), '2026-07-27');
  accepted_at := nullif(acceptance ->> 'client_accepted_at', '');
  client_user_agent := nullif(left(coalesce(acceptance ->> 'client_user_agent', ''), 1000), '');
  client_platform := nullif(acceptance ->> 'client_platform', '');

  legacy_accepted :=
    coalesce(acceptance ->> 'terms_accepted', 'false') = 'true'
    and coalesce(acceptance ->> 'waiver_acknowledged', 'false') = 'true'
    and coalesce(acceptance ->> 'adult_certified', 'false') = 'true'
    and coalesce(acceptance ->> 'release_acknowledged', 'false') = 'true';

  single_agreement_accepted :=
    coalesce(acceptance ->> 'agreement_accepted', 'false') = 'true'
    or coalesce(acceptance ->> 'legal_agreement_accepted', 'false') = 'true'
    or coalesce(acceptance ->> 'legal_acceptance_accepted', 'false') = 'true'
    or coalesce(acceptance ->> 'terms_and_waiver_accepted', 'false') = 'true'
    or coalesce(acceptance ->> 'waiver_and_terms_accepted', 'false') = 'true'
    or coalesce(acceptance ->> 'agreementAccepted', 'false') = 'true'
    or coalesce(acceptance ->> 'legalAgreementAccepted', 'false') = 'true';

  has_current_versions :=
    terms_version = '2026-07-27'
    and waiver_version = '2026-07-27';

  is_valid := has_current_versions and (legacy_accepted or single_agreement_accepted);
  is_internal_administrator := lower(coalesce(new.email, '')) = 'steve.myers@rovah.dog';

  if coalesce(new.raw_app_meta_data ->> 'provider', 'email') = 'email'
     and not is_valid
     and not is_internal_administrator then
    raise exception using
      message = 'Legal acceptance is required to create a ROVAH account.',
      errcode = 'P0001';
  end if;

  if is_valid then
    insert into public.user_legal_acceptances (
      user_id, document_key, document_title, document_version, user_agent, acceptance_context
    ) values
      (
        new.id, 'terms_of_service', 'ROVAH Terms of Service', terms_version, client_user_agent,
        jsonb_build_object(
          'source', 'account_creation',
          'client_accepted_at', accepted_at,
          'client_platform', client_platform,
          'acceptance_method', case when legacy_accepted then 'four_acknowledgements' else 'single_required_agreement' end,
          'adult_certified', true,
          'release_acknowledged', true
        )
      ),
      (
        new.id, 'liability_waiver_release', 'ROVAH Guest Liability Waiver and Release', waiver_version, client_user_agent,
        jsonb_build_object(
          'source', 'account_creation',
          'client_accepted_at', accepted_at,
          'client_platform', client_platform,
          'acceptance_method', case when legacy_accepted then 'four_acknowledgements' else 'single_required_agreement' end,
          'adult_certified', true,
          'release_acknowledged', true
        )
      )
    on conflict (user_id, document_key, document_version) do nothing;
  end if;

  return new;
end;
$function$;;
