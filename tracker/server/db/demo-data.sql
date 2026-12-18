-- A few clients and tasks for each demo agency, so the app is not empty after setup.
-- Agency 1 = Agency A, agency 2 = Agency B (created by scripts/setup-db.ts).

INSERT INTO clients (agency_id, name, status) VALUES
  (1, 'Acme Pvt Ltd', 'active'),
  (1, 'Blue Ocean Media', 'active'),
  (1, 'Green Leaf Foods', 'paused'),
  (2, 'Northwind Traders', 'active'),
  (2, 'Silver Star Studio', 'active');

INSERT INTO tasks (client_id, title, due_date, status) VALUES
  (1, 'Kickoff call', '2026-01-10', 'done'),
  (1, 'Send proposal', '2026-02-01', 'in_progress'),
  (1, 'Sign contract', '2026-03-01', 'todo'),
  (2, 'Brand audit', '2026-01-20', 'todo'),
  (3, 'Menu photoshoot', '2026-04-15', 'todo'),
  (4, 'Quarterly report', '2026-02-28', 'todo'),
  (5, 'Website refresh', '2026-05-01', 'in_progress');
