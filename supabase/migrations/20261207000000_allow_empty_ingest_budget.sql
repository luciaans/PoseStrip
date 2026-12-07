alter table booth_private.ingest_budget
  drop constraint ingest_budget_hits_check,
  add constraint ingest_budget_hits_check check (hits between 0 and 240);
