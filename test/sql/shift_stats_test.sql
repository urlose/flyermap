-- 1h walk at 4.5 km/h north, 10 min standing, 10 min drive at 36 km/h; second worker walks the same street later
insert into tasks(title,quota_m30) values('T',2500);
insert into workers(name) values('A'),('B');
insert into routes(worker_id,task_id,started_at,ended_at,ended_reason,point_count) select w.id,t.id, x.s, x.s+'80 min','user',1 from tasks t, workers w join (values('A',timestamptz '2027-01-01 10:00+01'),('B','2027-01-01 13:00+01')) x(n,s) on x.n=w.name;
insert into route_points(route_id,t,lat,lng,acc) select r.id,r.started_at+g*interval '4 s',50+g*5/111195.0,10,5 from routes r,generate_series(0,900)g;
insert into route_points(route_id,t,lat,lng,acc) select r.id,r.started_at+'70 min'+g*interval '5 s',50+(4500+g*50)/111195.0,10,5 from routes r,generate_series(0,120)g;
insert into task_plans(task_id,boxes) select id,(select jsonb_agg(jsonb_build_array(50+g*45/111195.0,10.0002,1.5)) from generate_series(0,200)g) from tasks;
update routes set break_s=1200, adj_s=39000;
insert into time_adjustments(route_id,minutes,reason) select r.id,x.m,x.t from routes r join workers w on w.id=r.worker_id and w.name='A', (values(10,'falsche Pause'),(600,'Fahrrad'))x(m,t);
insert into time_adjustments(route_id,minutes,reason) select r.id,120,'Pause' from routes r join workers w on w.id=r.worker_id and w.name='B';
select collect_shift_stats(); select 'again',collect_shift_stats();
select w.name,walk_s,walk_m,fast_s,drive_s,drive_m,stop_s,break_s,pause_back_s,work_s,boxes,hours from shift_stats join workers w on w.id=worker_id order by 1;
