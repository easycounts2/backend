-- Película de introducción: tres eventos nuevos en el catálogo de métricas.
-- No cambia tablas, permisos ni datos. Hasta aplicarla, el servidor descarta estos eventos sin error.
-- Copiado de src/lib/analytics/catalog.ts; lo comprueba catalogSql.test.ts.

-- BEGIN CATALOG
create or replace function private.event_catalog() returns jsonb
language sql immutable set search_path = '' as $cat$
select '{"welcome_viewed":{"lang":["es","en"]},"demo_opened":{},"signup_started":{"method":["email","google","apple","passkey"]},"signup_completed":{"method":["email","google","apple","passkey"],"duration":"duration"},"intro_started":{"film":["footage","native"],"replay":"bool"},"intro_completed":{"film":["footage","native"],"replay":"bool"},"intro_skipped":{"film":["footage","native"],"replay":"bool","second":["0","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"]},"onboarding_answered":{"step":["who","split","start"],"answer":["coparenting","couple","flat","family","trip","friends","other","equal","percent","shares","exact","manual","bank"],"skipped":"bool"},"onboarding_completed":{"template":["coparenting","couple","flat","family","trip","friends","other"],"skipped_all":"bool","duration":"duration"},"group_created":{"template":["coparenting","couple","flat","family","trip","friends","other"],"first":"bool"},"invite_shared":{"channel":["link","qr","system"],"role":["admin","member","observer"]},"invite_accepted":{"role":["admin","member","observer"]},"expense_created":{"first":"bool","split":["equal","percent","shares","exact"],"payers":["one","many"],"source":["manual","bank","recurring","import"],"receipt":"bool","duration":"duration"},"expense_decided":{"decision":["accepted","rejected"],"first":"bool"},"settlement_recorded":{"method":["efectivo","bizum","transferencia","tarjeta","otro"],"duration":"duration"},"settlement_confirmed":{},"app_opened":{"theme":["light","dark"]},"export_done":{"format":["csv","pdf"],"duration":"duration"},"account_deleted":{"reason":["not_needed","privacy","price","other","none"]}}'::jsonb
$cat$;
-- END CATALOG
revoke all on function private.event_catalog() from public;
