create table companies(id uuid primary key);create table tasks(id uuid primary key default gen_random_uuid(),title text,no_quota bool,quota_m30 int);
create table task_plans(id uuid default gen_random_uuid(),task_id uuid,boxes jsonb);
alter table routes add task_id uuid, add adj_s int default 0, add together_s int default 0, add track_deleted_at timestamptz;
create function my_company() returns uuid language sql as $$select null::uuid$$;
create table time_adjustments(id bigserial,route_id uuid,minutes int,reason text);
