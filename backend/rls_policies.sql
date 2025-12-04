-- LearnLynk Tech Test - Task 2: RLS Policies on leads

alter table public.leads enable row level security;

-- SELECT Policy
create policy "leads_select_policy"
on public.leads
for select
using (
  WITH jwt_claims AS (
    SELECT 
      (current_setting('request.jwt.claims', true)::jsonb ->> 'user_id')::uuid as user_id,
      (current_setting('request.jwt.claims', true)::jsonb ->> 'tenant_id')::uuid as tenant_id,
      (current_setting('request.jwt.claims', true)::jsonb ->> 'role') as role
  )
  SELECT tenant_id = leads.tenant_id
  AND (
    role = 'admin'
    OR owner_id = user_id
    OR EXISTS (
      SELECT 1 FROM user_teams ut1
      JOIN user_teams ut2 ON ut1.team_id = ut2.team_id
      WHERE ut1.user_id = (SELECT user_id FROM jwt_claims)
      AND ut2.user_id = leads.owner_id
    )
  )
  FROM jwt_claims
);

-- INSERT Policy
create policy "leads_insert_policy"
on public.leads
for insert
with check (
  WITH jwt_claims AS (
    SELECT 
      (current_setting('request.jwt.claims', true)::jsonb ->> 'tenant_id')::uuid as tenant_id,
      (current_setting('request.jwt.claims', true)::jsonb ->> 'role') as role
  )
  SELECT tenant_id = leads.tenant_id AND role IN ('admin', 'counselor')
  FROM jwt_claims
);
