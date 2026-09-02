UPDATE "Ticket" SET "number" = 'TMP-' || "id";

WITH portal AS (
  SELECT t.id, row_number() OVER (ORDER BY t."createdAt" ASC, t.id ASC) AS n
  FROM "Ticket" t
  JOIN "EmailMailbox" m ON m.id = t."mailboxId"
  WHERE lower(m.address) IN (
    'orderdatadesh@gmail.com',
    'cs.datadesh@gmail.com',
    'orderdata@pixofix.test'
  )
)
UPDATE "Ticket" AS t
SET
  "number" = 'D-' || portal.n::text,
  "workstream" = 'ORDER_DESK'
FROM portal
WHERE t.id = portal.id;

WITH support AS (
  SELECT t.id, row_number() OVER (ORDER BY t."createdAt" ASC, t.id ASC) AS n
  FROM "Ticket" t
  JOIN "EmailMailbox" m ON m.id = t."mailboxId"
  WHERE lower(m.address) NOT IN (
    'orderdatadesh@gmail.com',
    'cs.datadesh@gmail.com',
    'orderdata@pixofix.test'
  )
)
UPDATE "Ticket" AS t
SET
  "number" = 'S-' || support.n::text,
  "workstream" = 'CLIENT_SUPPORT'
FROM support
WHERE t.id = support.id;

SELECT setval('ticket_number_support_seq', 1, false)
WHERE NOT EXISTS (SELECT 1 FROM "Ticket" WHERE "number" LIKE 'S-%');

SELECT setval(
  'ticket_number_support_seq',
  (SELECT MAX(CAST(substring("number" FROM 3) AS INTEGER)) FROM "Ticket" WHERE "number" LIKE 'S-%'),
  true
)
WHERE EXISTS (SELECT 1 FROM "Ticket" WHERE "number" LIKE 'S-%');

SELECT setval('ticket_number_datadesh_seq', 1, false)
WHERE NOT EXISTS (SELECT 1 FROM "Ticket" WHERE "number" LIKE 'D-%');

SELECT setval(
  'ticket_number_datadesh_seq',
  (SELECT MAX(CAST(substring("number" FROM 3) AS INTEGER)) FROM "Ticket" WHERE "number" LIKE 'D-%'),
  true
)
WHERE EXISTS (SELECT 1 FROM "Ticket" WHERE "number" LIKE 'D-%');
