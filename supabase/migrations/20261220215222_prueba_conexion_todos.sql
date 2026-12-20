-- Tabla temporal para comprobar la conexión de la app.
create table public.todos (
  id bigint generated always as identity primary key,
  title text not null
);

alter table public.todos enable row level security;

create policy "Cualquiera puede leer todos"
  on public.todos for select
  to anon, authenticated
  using (true);

grant select on public.todos to anon, authenticated;

insert into public.todos (title) values ('Hola desde Supabase: EasyCounts está conectado');
