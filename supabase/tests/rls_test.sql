\set ON_ERROR_STOP 0
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','a@x.com','{"full_name":"Agent A"}'),('00000000-0000-0000-0000-00000000000b','b@x.com','{"full_name":"Agent B"}'),('00000000-0000-0000-0000-00000000000c','c@x.com','{}');
set role authenticated;
set request.jwt.sub = '00000000-0000-0000-0000-00000000000a';
insert into clients(name,status,property_type,deal_type,min_sf,max_sf,areas,last_engaged_at) values ('Flagged Co','active','industrial','lease',30000,45000,'{Vaughan}',now()-interval '3 days'),('Fresh Co','active','office','lease',null,null,'{}',now());
insert into properties(address,city,property_type,deal_type,size_sf) values ('1 Test','Vaughan','industrial','lease',38000),('2 Test','Brampton','industrial','lease',38000);
select name,is_flagged,is_mine from my_clients order by is_flagged desc, last_engaged_at;
select address from matching_properties((select id from clients where name='Flagged Co'));
-- B cannot see A's clients
set request.jwt.sub = '00000000-0000-0000-0000-00000000000b';
select 'B sees', count(*) from clients;
-- B cannot share A's client
insert into client_shares(client_id,agent_id) select id,'00000000-0000-0000-0000-00000000000b' from clients;
-- A shares with B as view
set request.jwt.sub = '00000000-0000-0000-0000-00000000000a';
insert into client_shares(client_id,agent_id,access) select id,'00000000-0000-0000-0000-00000000000b','view' from clients where name='Flagged Co';
set request.jwt.sub = '00000000-0000-0000-0000-00000000000b';
select 'B sees', name, owner_name, my_access, is_mine from my_clients;
-- view-only B cannot log activity
insert into activities(client_id,kind,body) select id,'call','x' from clients;
-- B cannot take ownership
update clients set owner_id='00000000-0000-0000-0000-00000000000b';
-- B cannot reshare to C
insert into client_shares(client_id,agent_id) select id,'00000000-0000-0000-0000-00000000000c' from clients;
-- upgrade to collaborate, B logs call, flag clears
set request.jwt.sub = '00000000-0000-0000-0000-00000000000a';
update client_shares set access='collaborate';
set request.jwt.sub = '00000000-0000-0000-0000-00000000000b';
insert into activities(client_id,kind,body) select id,'call','Called' from clients;
update clients set owner_id='00000000-0000-0000-0000-00000000000b';
select 'after call', name, is_flagged from my_clients;
-- C sees nothing
set request.jwt.sub = '00000000-0000-0000-0000-00000000000c';
select 'C sees', count(*) from clients;
select 'C acts', count(*) from activities;
-- B cannot promote self to admin
update profiles set role='admin' where id=auth.uid();
