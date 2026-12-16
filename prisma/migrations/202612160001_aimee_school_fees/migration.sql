-- Groupe Scolaire Aimée, fiche de renseignements 2026–2027.
WITH rates(cycle, october, january, march) AS (
  VALUES ('Maternelle', 100000, 50000, 50000),
         ('Primaire', 127500, 63750, 63750),
         ('Collège', 150000, 75000, 75000)
),
instalments(month, due) AS (
  VALUES ('Octobre', TIMESTAMP '2026-10-01'),
         ('Janvier', TIMESTAMP '2027-01-01'),
         ('Mars', TIMESTAMP '2027-03-01')
),
fee_types(category, label) AS (
  VALUES ('scolarite', 'Scolarité'), ('cantine', 'Cantine')
)
INSERT INTO "FeeSchedule" (id, "updatedAt", "levelId", "yearId", title, amount, due, category, validated)
SELECT gen_random_uuid()::text, now(), g.id, y.id,
       'Barème Aimée · ' || f.label || ' · ' || i.month,
       CASE
         WHEN f.category = 'cantine' THEN 45000
         WHEN i.month = 'Octobre' THEN r.october
         WHEN i.month = 'Janvier' THEN r.january
         ELSE r.march
       END,
       i.due, f.category,
       NOT EXISTS (
         SELECT 1 FROM "FeeSchedule" existing
         WHERE existing."levelId" = g.id AND existing."yearId" = y.id AND existing.validated
           AND (existing.category = f.category
             OR (f.category = 'scolarite' AND existing.category = 'inscription'))
       )
FROM "AcademicYear" y
JOIN "Organization" o ON o.id = y."orgId"
CROSS JOIN "GradeLevel" g
JOIN rates r ON r.cycle = g.cycle
CROSS JOIN instalments i
CROSS JOIN fee_types f
WHERE regexp_replace(y.name, '[^0-9]', '', 'g') = '20262027'
  AND lower(translate(o.name, 'éèêÉÈÊ', 'eeeEEE')) ~ '\maimee\M'
ON CONFLICT ("levelId", "yearId", title) DO NOTHING;
