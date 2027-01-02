create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create table admins(user_id uuid, company_id uuid, role text, display_name text, email text); create table platform_admins(user_id uuid);
alter table routes add adj_s int default 0;
create table time_adjustments(id bigserial, route_id uuid, worker_id uuid, company_id uuid, minutes int not null check (minutes <> 0), reason text, by_user uuid, by_name text, created_at timestamptz default clock_timestamp());
create function my_company() returns uuid language sql stable as $$ select company_id from admins where user_id = auth.uid() $$;
create function my_company_rw() returns uuid language sql stable as $$ select company_id from admins where user_id = auth.uid() and role = 'admin' $$;
