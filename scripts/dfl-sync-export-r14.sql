-- R14: only the existing service_role may call this fixed, read-only export.
-- One STABLE statement snapshot. No data or DDL from Finance.
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE FUNCTION public.dfl_sync_backup_export_r14()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
SET timezone = 'UTC'
SET datestyle = 'ISO, YMD'
AS $backup$
DECLARE
  names constant text[] := ARRAY['dfl_messaging_outbox','dfl_messaging_semantic_fence_v1','dfl_tracking_provider_attempts_v1'];
  fnames constant text[] := ARRAY['dfl_bot_available_stages_v1','dfl_bot_begin_send_v1','dfl_bot_reserve_send_v1','dfl_bot_settle_send_v1','dfl_bot_settle_tracking_v1'];
  descriptor jsonb;
  a jsonb;
  b jsonb;
  c jsonb;
  result text;
  bytes bigint;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'backup role denied' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'backup requires full row visibility' USING ERRCODE='42501';
  END IF;
  SELECT sum(pg_total_relation_size(x.oid)) INTO bytes
    FROM pg_class x JOIN pg_namespace n ON n.oid=x.relnamespace
    WHERE n.nspname='public' AND x.relname=ANY(names) AND x.relkind='r';
  IF bytes IS NULL OR bytes > 33554432 THEN
    RAISE EXCEPTION 'backup size guard';
  END IF;

  SELECT jsonb_build_object(
    'tables', (SELECT jsonb_agg(jsonb_build_object(
      'name',x.relname,'owner',pg_get_userbyid(x.relowner),
      'kind',x.relkind,'persistence',x.relpersistence,'partition',x.relispartition,
      'rls',x.relrowsecurity,'force_rls',x.relforcerowsecurity,'replident',x.relreplident,
      'options',x.reloptions,
      'acl',(SELECT jsonb_agg(jsonb_build_array(CASE WHEN q.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(q.grantee) END,pg_get_userbyid(q.grantor),q.privilege_type,q.is_grantable) ORDER BY CASE WHEN q.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(q.grantee) END,pg_get_userbyid(q.grantor),q.privilege_type,q.is_grantable) FROM aclexplode(coalesce(x.relacl,acldefault('r',x.relowner))) q),
      'columns',(SELECT jsonb_agg(jsonb_build_object(
        'name',at.attname,'type',format_type(at.atttypid,at.atttypmod),
        'not_null',at.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid),
        'identity',at.attidentity,'generated',at.attgenerated,'acl',at.attacl::text,
        'collation',(SELECT ns.nspname||'.'||co.collname FROM pg_collation co JOIN pg_namespace ns ON ns.oid=co.collnamespace WHERE co.oid=at.attcollation)
      ) ORDER BY at.attnum) FROM pg_attribute at LEFT JOIN pg_attrdef d ON d.adrelid=at.attrelid AND d.adnum=at.attnum WHERE at.attrelid=x.oid AND at.attnum>0 AND NOT at.attisdropped),
      'constraints',(SELECT jsonb_agg(jsonb_build_array(k.conname,pg_get_constraintdef(k.oid),k.convalidated,k.condeferrable,k.condeferred) ORDER BY k.conname) FROM pg_constraint k WHERE k.conrelid=x.oid),
      'indexes',(SELECT jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready,i.indisclustered) ORDER BY pg_get_indexdef(i.indexrelid)) FROM pg_index i WHERE i.indrelid=x.oid),
      'policies',(SELECT jsonb_agg(jsonb_build_object('name',p.polname,'permissive',p.polpermissive,'cmd',p.polcmd,'roles',(SELECT jsonb_agg(r ORDER BY r) FROM (SELECT CASE WHEN u=0 THEN 'PUBLIC' ELSE pg_get_userbyid(u) END AS r FROM unnest(p.polroles) u) rnames),'using',pg_get_expr(p.polqual,p.polrelid),'check',pg_get_expr(p.polwithcheck,p.polrelid)) ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid=x.oid),
      'triggers',(SELECT jsonb_agg(jsonb_build_array(t.tgname,t.tgenabled,pg_get_triggerdef(t.oid)) ORDER BY t.tgname) FROM pg_trigger t WHERE t.tgrelid=x.oid AND NOT t.tgisinternal)
    ) ORDER BY x.relname) FROM pg_class x JOIN pg_namespace n ON n.oid=x.relnamespace WHERE n.nspname='public' AND x.relname=ANY(names) AND x.relkind='r'),
    'functions',(SELECT jsonb_agg(jsonb_build_object('name',p.proname,'arguments',pg_get_function_identity_arguments(p.oid),'definition',pg_get_functiondef(p.oid),'owner',pg_get_userbyid(p.proowner),
      'acl',(SELECT jsonb_agg(jsonb_build_array(CASE WHEN q.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(q.grantee) END,pg_get_userbyid(q.grantor),q.privilege_type,q.is_grantable) ORDER BY CASE WHEN q.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(q.grantee) END,pg_get_userbyid(q.grantor),q.privilege_type,q.is_grantable) FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) q)
    ) ORDER BY p.proname,pg_get_function_identity_arguments(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY(fnames) AND p.prokind='f')
  ) INTO descriptor;
  IF coalesce(jsonb_array_length(descriptor->'tables'),0)<>3 OR coalesce(jsonb_array_length(descriptor->'functions'),0)<>6 THEN
    RAISE EXCEPTION 'backup scope guard';
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id),'[]'::jsonb) INTO a FROM public.dfl_messaging_outbox t;
  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.order_id COLLATE "C",t.stage COLLATE "C"),'[]'::jsonb) INTO b FROM public.dfl_messaging_semantic_fence_v1 t;
  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.order_key_hmac COLLATE "C"),'[]'::jsonb) INTO c FROM public.dfl_tracking_provider_attempts_v1 t;
  result := jsonb_build_object(
    'format','DFL_SYNC_SNAPSHOT_R14','project','bwggczkzsqcdeayyysmx',
    'captured_at',statement_timestamp(),
    'schema',descriptor,
    'schema_sha256',encode(sha256(convert_to(descriptor::text,'UTF8')),'hex'),
    'counts',jsonb_build_array(jsonb_array_length(a),jsonb_array_length(b),jsonb_array_length(c)),
    'hashes',jsonb_build_array(encode(sha256(convert_to(a::text,'UTF8')),'hex'),encode(sha256(convert_to(b::text,'UTF8')),'hex'),encode(sha256(convert_to(c::text,'UTF8')),'hex')),
    'data',jsonb_build_object(names[1],a,names[2],b,names[3],c)
  )::text;
  IF octet_length(result)>8388608 THEN RAISE EXCEPTION 'backup payload guard'; END IF;
  RETURN result;
END;
$backup$;
REVOKE ALL ON FUNCTION public.dfl_sync_backup_export_r14() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dfl_sync_backup_export_r14() TO service_role;
COMMIT;
