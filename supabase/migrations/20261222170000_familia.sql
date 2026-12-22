-- Tipo de grupo «familia». Va sola: un valor nuevo de un enum no se puede usar en la misma transacción.
alter type public.group_kind add value if not exists 'familia' before 'amigos';
