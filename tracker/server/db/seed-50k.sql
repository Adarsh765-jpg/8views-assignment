-- Adds 50,000 clients (about 5% archived, 20% paused) and 3 tasks per client
-- (150,000 tasks) to agency 1 (Brightline Studio, alice@brightline.test), for performance testing.
-- Run after `npm run db:setup` with `npm run db:seed`.

SELECT setseed(0.42); -- same "random" data on every run

INSERT INTO clients (agency_id, name, status, archived_at)
SELECT
  1,
  -- e.g. "Blue Ocean Media 1234": two words, an industry and a number
  (ARRAY['Acme','Blue','Green','Silver','Bright','North','Prime','Urban','Swift','Golden',
         'Red','Clear','Peak','River','Stone','Sky','Royal','Smart','True','Wild'])[1 + floor(random() * 20)::int]
  || ' ' ||
  (ARRAY['Ocean','Leaf','Star','Bridge','Path','Wave','Field','Point','Line','Gate'])[1 + floor(random() * 10)::int]
  || ' ' ||
  (ARRAY['Media','Foods','Labs','Studio','Partners','Logistics','Pvt Ltd','Consulting','Retail','Health'])[1 + floor(random() * 10)::int]
  || ' ' || n,
  CASE WHEN random() < 0.2 THEN 'paused' ELSE 'active' END,
  CASE WHEN random() < 0.05 THEN now() ELSE NULL END
FROM generate_series(1, 50000) AS n;

INSERT INTO tasks (client_id, title, due_date, status)
SELECT
  clients.id,
  'Task ' || task_number || ' for client ' || clients.id,
  DATE '2026-01-01' + floor(random() * 365)::int,
  (ARRAY['todo', 'in_progress', 'done'])[1 + floor(random() * 3)::int]
FROM clients
CROSS JOIN generate_series(1, 3) AS task_number
WHERE clients.agency_id = 1;

-- Refresh the planner's statistics so it plans with the real table sizes.
ANALYZE clients;
ANALYZE tasks;
