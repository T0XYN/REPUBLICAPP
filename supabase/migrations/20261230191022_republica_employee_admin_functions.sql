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

revoke all on function public.admin_create_employee(text,text) from public,anon;
grant execute on function public.admin_create_employee(text,text) to authenticated;
revoke all on function public.admin_update_employee(uuid,text,boolean) from public,anon;
grant execute on function public.admin_update_employee(uuid,text,boolean) to authenticated;
revoke all on function public.admin_set_employee_code(uuid,text) from public,anon;
grant execute on function public.admin_set_employee_code(uuid,text) to authenticated;