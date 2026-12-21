-- Fase 2 · valores nuevos de estado, en su propia migración: Postgres no permite usar un valor
-- de enum en la misma transacción en que se añade (el editor SQL ejecuta todo en una).
alter type public.expense_status add value if not exists 'disputed';
alter type public.approval_decision add value if not exists 'info';
