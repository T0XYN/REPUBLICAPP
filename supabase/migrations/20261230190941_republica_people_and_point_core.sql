-- REPÚBLICA – Gestão: perfis, funcionários e controle de ponto
create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'pending' check (role in ('admin','point_terminal','stock_manager','pending')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.employee_codes (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  code_hash text not null,
  updated_at timestamptz not null default now()
);
create table public.point_sessions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id),
  work_date date not null,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  elapsed_minutes integer,
  deduction_minutes integer not null default 15 check (deduction_minutes = 15),
  net_minutes integer,
  created_at timestamptz not null default now(),
  constraint point_sessions_one_per_day unique(employee_id, work_date),
  constraint point_sessions_valid_times check (
    (clock_out is null and elapsed_minutes is null and net_minutes is null)
    or (clock_out is not null and elapsed_minutes is not null and net_minutes is not null and clock_out >= clock_in)
  )
);
create table public.point_attempts (
  id bigint generated always as identity primary key,
  terminal_user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index point_sessions_employee_date_idx on public.point_sessions(employee_id, work_date desc);
create index point_attempts_terminal_time_idx on public.point_attempts(terminal_user_id, attempted_at desc);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end; $$;
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger employees_set_updated_at before update on public.employees for each row execute function public.set_updated_at();

create or replace function public.bootstrap_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(user_id,email,full_name,role)
  values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',split_part(coalesce(new.email,''),'@',1)),
    case when lower(coalesce(new.email,''))='gruporepublica001@gmail.com' then 'admin' else 'pending' end)
  on conflict(user_id) do update set email=excluded.email,full_name=coalesce(public.profiles.full_name,excluded.full_name);
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_republica on auth.users;
create trigger on_auth_user_created_republica after insert on auth.users for each row execute function public.bootstrap_profile();

create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.user_id=(select auth.uid()) and p.active=true limit 1; $$;

alter table public.profiles enable row level security;
alter table public.employees enable row level security;
alter table public.employee_codes enable row level security;
alter table public.point_sessions enable row level security;
alter table public.point_attempts enable row level security;
revoke all on public.profiles,public.employees,public.employee_codes,public.point_sessions,public.point_attempts from anon,authenticated;
grant select on public.profiles to authenticated;
grant update(full_name,role,active) on public.profiles to authenticated;
grant select,insert,update on public.employees to authenticated;
grant select on public.point_sessions to authenticated;

create policy profiles_read_self_or_admin on public.profiles for select to authenticated
using(user_id=(select auth.uid()) or (select public.current_app_role())='admin');
create policy profiles_admin_update on public.profiles for update to authenticated
using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy employees_admin_read on public.employees for select to authenticated
using((select public.current_app_role())='admin');
create policy employees_admin_insert on public.employees for insert to authenticated
with check((select public.current_app_role())='admin');
create policy employees_admin_update on public.employees for update to authenticated
using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy point_sessions_admin_read on public.point_sessions for select to authenticated
using((select public.current_app_role())='admin');

create or replace function public.admin_create_employee(p_full_name text,p_code text)
returns table(id uuid,full_name text,active boolean)
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if (select public.current_app_role())<>'admin' then raise exception 'Acesso negado.' using errcode='42501'; end if;
  if nullif(trim(p_full_name),'') is null then raise exception 'Informe o nome do funcionário.'; end if;
  if p_code is null or p_code !~ '^[0-9]{1,20}$' then raise exception 'O código deve conter apenas números.'; end if;
  if exists(select 1 from public.employee_codes c where c.code_hash=extensions.crypt(p_code,c.code_hash)) then raise exception 'Este código já está em uso. Escolha outro.'; end if;
  insert into public.employees(full_name) values(trim(p_full_name)) returning employees.id into v_id;
  insert into public.employee_codes(employee_id,code_hash) values(v_id,extensions.crypt(p_code,extensions.gen_salt('bf',12)));
  return query select e.id,e.full_name,e.active from public.employees e where e.id=v_id;
end;
$$;

create or replace function public.admin_update_employee(p_employee_id uuid,p_full_name text,p_active boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select public.current_app_role())<>'admin' then raise exception 'Acesso negado.' using errcode='42501'; end if;
  if nullif(trim(p_full_name),'') is null then raise exception 'Informe o nome do funcionário.'; end if;
  update public.employees set full_name=trim(p_full_name),active=p_active where id=p_employee_id;
  if not found then raise exception 'Funcionário não encontrado.'; end if;
end;
$$;

create or replace function public.admin_set_employee_code(p_employee_id uuid,p_code text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select public.current_app_role())<>'admin' then raise exception 'Acesso negado.' using errcode='42501'; end if;
  if p_code is null or p_code !~ '^[0-9]{1,20}$' then raise exception 'O código deve conter apenas números.'; end if;
  if not exists(select 1 from public.employees where id=p_employee_id and active=true) then raise exception 'Funcionário não encontrado ou inativo.'; end if;
  if exists(select 1 from public.employee_codes c where c.employee_id<>p_employee_id and c.code_hash=extensions.crypt(p_code,c.code_hash)) then raise exception 'Este código já está em uso. Escolha outro.'; end if;
  insert into public.employee_codes(employee_id,code_hash) values(p_employee_id,extensions.crypt(p_code,extensions.gen_salt('bf',12)))
  on conflict(employee_id) do update set code_hash=excluded.code_hash,updated_at=now();
end;
$$;

create or replace function public.punch_with_code(p_code text)
returns table(employee_name text,punch_type text,punched_at timestamptz,net_minutes integer)
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid:=auth.uid();
  v_employee public.employees%rowtype;
  v_session public.point_sessions%rowtype;
  v_now timestamptz:=now();
  v_work_date date:=(now() at time zone 'America/Sao_Paulo')::date;
  v_elapsed integer;
  v_net integer;
  v_failures integer;
begin
  if v_user_id is null or (select public.current_app_role())<>'point_terminal' then raise exception 'Este acesso não pode registrar ponto.' using errcode='42501'; end if;
  if p_code is null or p_code !~ '^[0-9]{1,20}$' then raise exception 'Código inválido.'; end if;
  delete from public.point_attempts where attempted_at<now()-interval '1 day';
  select count(*) into v_failures from public.point_attempts where terminal_user_id=v_user_id and attempted_at>now()-interval '10 minutes';
  if v_failures>=10 then raise exception 'Muitas tentativas. Aguarde 10 minutos e tente novamente.'; end if;
  select e.* into v_employee from public.employees e join public.employee_codes c on c.employee_id=e.id
    where e.active=true and c.code_hash=extensions.crypt(p_code,c.code_hash) limit 1 for update of e;
  if v_employee.id is null then
    insert into public.point_attempts(terminal_user_id) values(v_user_id);
    raise exception 'Código não encontrado. Confira e tente novamente.';
  end if;
  select ps.* into v_session from public.point_sessions ps
    where ps.employee_id=v_employee.id and ps.clock_out is null order by ps.clock_in desc limit 1 for update;
  if v_session.id is not null then
    v_elapsed:=greatest(0,floor(extract(epoch from(v_now-v_session.clock_in))/60)::integer);
    v_net:=greatest(0,v_elapsed-15);
    update public.point_sessions set clock_out=v_now,elapsed_minutes=v_elapsed,net_minutes=v_net where id=v_session.id;
    return query select v_employee.full_name,'saida'::text,v_now,v_net;
  else
    begin
      insert into public.point_sessions(employee_id,work_date,clock_in) values(v_employee.id,v_work_date,v_now);
    exception when unique_violation then raise exception 'Este funcionário já registrou entrada e saída hoje.';
    end;
    return query select v_employee.full_name,'entrada'::text,v_now,null::integer;
  end if;
end;
$$;

revoke all on function public.current_app_role() from public,anon;
grant execute on function public.current_app_role() to authenticated;
revoke all on function public.admin_create_employee(text,text) from public,anon;
grant execute on function public.admin_create_employee(text,text) to authenticated;
revoke all on function public.admin_update_employee(uuid,text,boolean) from public,anon;
grant execute on function public.admin_update_employee(uuid,text,boolean) to authenticated;
revoke all on function public.admin_set_employee_code(uuid,text) from public,anon;
grant execute on function public.admin_set_employee_code(uuid,text) to authenticated;
revoke all on function public.punch_with_code(text) from public,anon;
grant execute on function public.punch_with_code(text) to authenticated;

comment on table public.point_sessions is 'Uma jornada por funcionário por data local; saída desconta 15 minutos fixos.';
comment on table public.employee_codes is 'Hashes bcrypt dos códigos individuais; nunca expostos via Data API.';
