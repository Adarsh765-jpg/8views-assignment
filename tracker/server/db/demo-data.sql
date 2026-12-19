-- Demo data: two small, made-up agencies with believable work.
--   Brightline Studio (agency 1): a web and brand studio.
--   Harbor PR (agency 2): a PR and content agency.
-- All names are fictional.
--
-- Due dates are relative to the day you run `npm run db:setup`
-- (CURRENT_DATE - 2 = "two days ago"), so the demo always has a realistic mix:
-- a few tasks a little late, some due today or tomorrow, most coming up, some done.
-- Dependencies follow the app's rules: a task that is started or done only
-- waits for tasks that are done.

INSERT INTO clients (agency_id, name, status) VALUES
  (1, 'Crumb & Co Bakery', 'active'),
  (1, 'Riverside Dental Clinic', 'active'),
  (1, 'Lotus Flow Yoga', 'active'),
  (1, 'Ember Coffee Roasters', 'active'),
  (1, 'Northfield Community Library', 'active'),
  (1, 'Hartley & Sons Joinery', 'paused'),
  (2, 'Tidewater Hotel', 'active'),
  (2, 'Greenway Cycling Festival', 'active'),
  (2, 'Marlow Wine Bar', 'paused');

-- (client, task, due in N days (negative = in the past), status)
INSERT INTO tasks (client_id, title, due_date, status)
SELECT clients.id, task.title, CURRENT_DATE + task.due_in_days, task.status::text
  FROM (VALUES
    -- Website redesign, mid-way: design is running 2 days late.
    ('Crumb & Co Bakery', 'Discovery workshop', -24, 'done'),
    ('Crumb & Co Bakery', 'Sitemap and wireframes', -12, 'done'),
    ('Crumb & Co Bakery', 'Visual design for home and menu pages', -2, 'in_progress'),
    ('Crumb & Co Bakery', 'Write menu copy', 4, 'todo'),
    ('Crumb & Co Bakery', 'Build the pages', 9, 'todo'),
    ('Crumb & Co Bakery', 'Launch and redirect old links', 16, 'todo'),

    -- Online booking site: waiting on the client, so two tasks are late.
    ('Riverside Dental Clinic', 'Kickoff call', -30, 'done'),
    ('Riverside Dental Clinic', 'Booking flow prototype', -9, 'todo'),
    ('Riverside Dental Clinic', 'Collect dentist photos and bios', -4, 'todo'),
    ('Riverside Dental Clinic', 'Connect the booking system', 12, 'todo'),
    ('Riverside Dental Clinic', 'Accessibility review', 20, 'todo'),

    -- Rebrand: the refinement round is due today.
    ('Lotus Flow Yoga', 'Brand questionnaire', -15, 'done'),
    ('Lotus Flow Yoga', 'Three logo directions', -6, 'done'),
    ('Lotus Flow Yoga', 'Logo refinement round', 0, 'in_progress'),
    ('Lotus Flow Yoga', 'Colour palette and typefaces', 3, 'todo'),
    ('Lotus Flow Yoga', 'Brand guidelines PDF', 14, 'todo'),

    -- Online shop: setup slipped by a day.
    ('Ember Coffee Roasters', 'Product photography', -20, 'done'),
    ('Ember Coffee Roasters', 'Set up the shop and payments', -1, 'in_progress'),
    ('Ember Coffee Roasters', 'Write descriptions for 12 coffees', 1, 'todo'),
    ('Ember Coffee Roasters', 'Shipping rates and tax settings', 5, 'todo'),
    ('Ember Coffee Roasters', 'Launch email to subscribers', 10, 'todo'),

    -- Small monthly retainer.
    ('Northfield Community Library', 'Monthly newsletter', -18, 'done'),
    ('Northfield Community Library', 'Update the events page', 2, 'todo'),
    ('Northfield Community Library', 'Annual report infographic', 30, 'todo'),

    -- Paused by the client; its late task still shows on the dashboard.
    ('Hartley & Sons Joinery', 'Portfolio photo shoot', -7, 'todo'),
    ('Hartley & Sons Joinery', 'Case study pages', 21, 'todo'),

    ('Tidewater Hotel', 'Draft spring reopening press release', -3, 'done'),
    ('Tidewater Hotel', 'Client approval of the press release', 1, 'todo'),
    ('Tidewater Hotel', 'Send to the travel media list', 3, 'todo'),
    ('Greenway Cycling Festival', 'Media accreditation form', -2, 'todo'),
    ('Greenway Cycling Festival', 'Sponsor announcement post', 8, 'in_progress'),
    ('Greenway Cycling Festival', 'Race-day photo plan', 25, 'todo'),
    ('Marlow Wine Bar', 'Opening night invitations', -10, 'done'),
    ('Marlow Wine Bar', 'Review roundup for the website', 15, 'todo')
  ) AS task (client_name, title, due_in_days, status)
  JOIN clients ON clients.name = task.client_name;

-- (client, task, waits for task) - always within the same client.
INSERT INTO task_dependencies (task_id, depends_on_task_id)
SELECT waiting.id, prerequisite.id
  FROM (VALUES
    ('Crumb & Co Bakery', 'Sitemap and wireframes', 'Discovery workshop'),
    ('Crumb & Co Bakery', 'Visual design for home and menu pages', 'Sitemap and wireframes'),
    ('Crumb & Co Bakery', 'Build the pages', 'Visual design for home and menu pages'),
    ('Crumb & Co Bakery', 'Launch and redirect old links', 'Build the pages'),
    ('Crumb & Co Bakery', 'Launch and redirect old links', 'Write menu copy'),
    ('Riverside Dental Clinic', 'Connect the booking system', 'Booking flow prototype'),
    ('Riverside Dental Clinic', 'Accessibility review', 'Connect the booking system'),
    ('Lotus Flow Yoga', 'Logo refinement round', 'Three logo directions'),
    ('Lotus Flow Yoga', 'Colour palette and typefaces', 'Logo refinement round'),
    ('Lotus Flow Yoga', 'Brand guidelines PDF', 'Colour palette and typefaces'),
    ('Ember Coffee Roasters', 'Shipping rates and tax settings', 'Set up the shop and payments'),
    ('Ember Coffee Roasters', 'Launch email to subscribers', 'Shipping rates and tax settings'),
    ('Ember Coffee Roasters', 'Launch email to subscribers', 'Write descriptions for 12 coffees'),
    ('Hartley & Sons Joinery', 'Case study pages', 'Portfolio photo shoot'),
    ('Tidewater Hotel', 'Client approval of the press release', 'Draft spring reopening press release'),
    ('Tidewater Hotel', 'Send to the travel media list', 'Client approval of the press release')
  ) AS link (client_name, task_title, waits_for_title)
  JOIN clients ON clients.name = link.client_name
  JOIN tasks AS waiting ON waiting.client_id = clients.id AND waiting.title = link.task_title
  JOIN tasks AS prerequisite ON prerequisite.client_id = clients.id AND prerequisite.title = link.waits_for_title;

-- More Brightline clients, so the client list has a second page ("Load more"
-- appears after 20). Their work is on track: finished, or due in the future,
-- so the dashboard keeps showing the same few late tasks from above.
INSERT INTO clients (agency_id, name, status) VALUES
  (1, 'Alder & Pine Architects', 'active'),
  (1, 'Bluebell Florist', 'active'),
  (1, 'Cobalt Cycles', 'active'),
  (1, 'Driftwood Surf School', 'paused'),
  (1, 'Fern Street Dental Lab', 'active'),
  (1, 'Golden Hour Photography', 'active'),
  (1, 'Harbourview Physio', 'active'),
  (1, 'Juniper Kids Club', 'active'),
  (1, 'Kestrel Accounting', 'active'),
  (1, 'Larkspur Tea House', 'active'),
  (1, 'Maple Leaf Movers', 'paused'),
  (1, 'Mosaic Language School', 'active'),
  (1, 'Nightingale Care Home', 'active'),
  (1, 'Oakridge Veterinary Clinic', 'active'),
  (1, 'Pebble & Fox Toys', 'active'),
  (1, 'Quarry Lane Brewery', 'active'),
  (1, 'Saffron Kitchen', 'active'),
  (1, 'Seaside Lettings', 'paused'),
  (1, 'Thistle Bookshop', 'active'),
  (1, 'Upland Outdoor Gear', 'active'),
  (1, 'Velvet Thread Tailors', 'active'),
  (1, 'Willow Wellness Spa', 'paused'),
  (1, 'Yellow Door Theatre', 'active'),
  (1, 'Zest Juice Bar', 'active');

INSERT INTO tasks (client_id, title, due_date, status)
SELECT clients.id, task.title, CURRENT_DATE + task.due_in_days, task.status::text
  FROM (VALUES
    ('Alder & Pine Architects', 'Project gallery update', -8, 'done'),
    ('Alder & Pine Architects', 'Award entry write-up', 11, 'todo'),
    ('Bluebell Florist', 'Valentine''s Day landing page', 18, 'in_progress'),
    ('Cobalt Cycles', 'Bike service booking form', -5, 'done'),
    ('Cobalt Cycles', 'Spring sale banners', 24, 'todo'),
    ('Driftwood Surf School', 'Summer timetable page', 40, 'todo'),
    ('Fern Street Dental Lab', 'Brochure redesign', 6, 'in_progress'),
    ('Golden Hour Photography', 'Portfolio site refresh', -11, 'done'),
    ('Golden Hour Photography', 'Wedding packages page', 9, 'todo'),
    ('Harbourview Physio', 'Exercise video thumbnails', 5, 'in_progress'),
    ('Harbourview Physio', 'Google reviews widget', 13, 'todo'),
    ('Juniper Kids Club', 'Holiday camp sign-up page', 7, 'todo'),
    ('Kestrel Accounting', 'Tax deadline reminder email', 3, 'in_progress'),
    ('Larkspur Tea House', 'Menu board design', -3, 'done'),
    ('Larkspur Tea House', 'Loyalty card print files', 15, 'todo'),
    ('Maple Leaf Movers', 'Quote calculator page', 35, 'todo'),
    ('Mosaic Language School', 'Course catalogue PDF', 10, 'in_progress'),
    ('Nightingale Care Home', 'Visiting hours page', -14, 'done'),
    ('Nightingale Care Home', 'Staff photo session', 19, 'todo'),
    ('Oakridge Veterinary Clinic', 'Pet health plan page', 8, 'todo'),
    ('Pebble & Fox Toys', 'Christmas gift guide', 2, 'in_progress'),
    ('Pebble & Fox Toys', 'January sale email', 16, 'todo'),
    ('Quarry Lane Brewery', 'Beer label for winter ale', -6, 'done'),
    ('Quarry Lane Brewery', 'Taproom events calendar', 12, 'todo'),
    ('Saffron Kitchen', 'Online ordering setup', 4, 'in_progress'),
    ('Seaside Lettings', 'Property listing template', 28, 'todo'),
    ('Thistle Bookshop', 'Author event poster', 6, 'todo'),
    ('Upland Outdoor Gear', 'Product filter for the shop', 14, 'in_progress'),
    ('Upland Outdoor Gear', 'Size guide pages', 22, 'todo'),
    ('Velvet Thread Tailors', 'Appointment booking page', -9, 'done'),
    ('Willow Wellness Spa', 'Gift voucher design', 30, 'todo'),
    ('Yellow Door Theatre', 'Spring season brochure', 17, 'in_progress'),
    ('Yellow Door Theatre', 'Ticket page refresh', 26, 'todo'),
    ('Zest Juice Bar', 'Instagram launch posts', 1, 'todo')
  ) AS task (client_name, title, due_in_days, status)
  JOIN clients ON clients.name = task.client_name;
