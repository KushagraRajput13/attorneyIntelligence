-- Run once in Supabase SQL Editor. All app tables are private to their owner.
create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  client_name text not null check (char_length(client_name) between 2 and 120),
  matter_type text not null check (char_length(matter_type) between 2 and 80),
  jurisdiction text not null default '',
  client_context text not null default '',
  lawyer_notes text not null default '',
  status text not null default 'Active' check (status in ('Active','Review','Closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cases enable row level security;
drop policy if exists "Lawyers manage their cases" on public.cases;
create policy "Lawyers manage their cases" on public.cases
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create index if not exists cases_owner_updated on public.cases(owner_id, updated_at desc);
create unique index if not exists cases_id_owner_unique on public.cases(id, owner_id);

create table if not exists public.case_documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  original_filename text not null,
  storage_path text not null unique,
  content_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  image_count integer not null default 0,
  extracted_text text not null default '',
  created_at timestamptz not null default now(),
  constraint case_documents_owner_matches_case foreign key (case_id, owner_id)
    references public.cases(id, owner_id) on delete cascade
);
alter table public.case_documents enable row level security;
drop policy if exists "Lawyers manage their case documents" on public.case_documents;
create policy "Lawyers manage their case documents" on public.case_documents
  for all to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.cases c where c.id = case_id and c.owner_id = (select auth.uid())
    )
  ) with check (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.cases c where c.id = case_id and c.owner_id = (select auth.uid())
    )
  );
create index if not exists case_documents_by_case on public.case_documents(case_id, created_at);

create table if not exists public.case_messages (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) <= 20000),
  created_at timestamptz not null default now(),
  constraint case_messages_owner_matches_case foreign key (case_id, owner_id)
    references public.cases(id, owner_id) on delete cascade
);
alter table public.case_messages enable row level security;
drop policy if exists "Lawyers manage their case messages" on public.case_messages;
create policy "Lawyers manage their case messages" on public.case_messages
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create index if not exists case_messages_by_case on public.case_messages(case_id, created_at);

grant select, insert, update, delete on public.cases to authenticated;
grant select, insert, update, delete on public.case_documents to authenticated;
grant select, insert, update, delete on public.case_messages to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'case-files', 'case-files', false, 15728640,
  array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 15728640,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Lawyers upload into their own folder" on storage.objects;
create policy "Lawyers upload into their own folder" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'case-files' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists "Lawyers read their own files" on storage.objects;
create policy "Lawyers read their own files" on storage.objects
  for select to authenticated using (
    bucket_id = 'case-files' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists "Lawyers delete their own files" on storage.objects;
create policy "Lawyers delete their own files" on storage.objects
  for delete to authenticated using (
    bucket_id = 'case-files' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
