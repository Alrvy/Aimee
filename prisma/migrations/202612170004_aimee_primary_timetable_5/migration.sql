-- Handwritten 5e année timetable supplied for 2026-2027.
-- Thursday's 'Dictée de contrôle' occupies the first two half-hours.
-- The source explicitly contains courses at 09:45-10:00, not a recess.
-- Interpret the midday Pause row as applying to the five weekdays.
-- Monday Histoire and Tuesday Informatique are legible despite overwriting.
-- Empty cells remain empty. Preserve all existing scheduled courses.
WITH source_slots(level, day, starts, ends, subject, kind) AS (VALUES
  (5, 1, 480, 510, 'EPS', 'course'),
  (5, 1, 510, 540, 'ECM', 'course'),
  (5, 1, 540, 585, 'Numération', 'course'),
  (5, 1, 585, 600, 'Devoir de numération', 'course'),
  (5, 1, 600, 660, 'Anglais', 'course'),
  (5, 1, 660, 720, 'Orthographe grammaticale', 'course'),
  (5, 1, 720, 870, 'Pause', 'break'),
  (5, 1, 870, 930, 'Histoire', 'course'),
  (5, 1, 930, 960, 'Lecture', 'course'),
  (5, 2, 480, 510, 'Mesure', 'course'),
  (5, 2, 510, 540, 'Devoir', 'course'),
  (5, 2, 540, 585, 'Grammaire', 'course'),
  (5, 2, 585, 600, 'Dictée préparée', 'course'),
  (5, 2, 600, 660, 'Lecture', 'course'),
  (5, 2, 720, 870, 'Pause', 'break'),
  (5, 2, 870, 930, 'Informatique', 'course'),
  (5, 2, 930, 960, 'Géographie', 'course'),
  (5, 3, 480, 510, 'Écriture', 'course'),
  (5, 3, 510, 540, 'Opération', 'course'),
  (5, 3, 540, 585, 'Devoir d’opération', 'course'),
  (5, 3, 585, 600, 'Dessin', 'course'),
  (5, 3, 600, 660, 'Anglais', 'course'),
  (5, 3, 660, 720, 'ECM', 'course'),
  (5, 3, 720, 870, 'Pause', 'break'),
  (5, 4, 480, 540, 'Dictée de contrôle', 'course'),
  (5, 4, 540, 585, 'Conjugaison', 'course'),
  (5, 4, 585, 600, 'Vocabulaire', 'course'),
  (5, 4, 600, 660, 'Géométrie', 'course'),
  (5, 4, 720, 870, 'Pause', 'break'),
  (5, 5, 480, 510, 'Rédaction', 'course'),
  (5, 5, 510, 540, 'Problème', 'course'),
  (5, 5, 540, 585, 'Devoir de problème', 'course'),
  (5, 5, 600, 660, 'Orthographe d’usage', 'course'),
  (5, 5, 720, 870, 'Pause', 'break'),
  (5, 5, 870, 930, 'Sciences', 'course'),
  (5, 5, 930, 960, 'Récitation', 'course')
), candidates AS (
  SELECT c.id,
    CASE
      WHEN regexp_replace(lower(translate(c.name, 'éèêÉÈÊ', 'eeeEEE')), '[^a-z0-9]', '', 'g') IN ('5eannee','5emeannee','5annee') THEN 5
    END AS level
  FROM "Classroom" c
  JOIN "AcademicYear" y ON y.id = c."yearId"
  JOIN "Organization" o ON o.id = y."orgId"
  JOIN "GradeLevel" g ON g.id = c."levelId"
  WHERE regexp_replace(y.name, '[^0-9]', '', 'g') = '20262027'
    AND lower(translate(o.name, 'éèêÉÈÊ', 'eeeEEE')) ~ '\maimee\M'
    AND g.cycle = 'Primaire'
), targets AS (
  SELECT id, level FROM candidates WHERE level IS NOT NULL
)
INSERT INTO "ClassScheduleSlot" ("id", "classId", "subject", "kind", "day", "start", "end")
SELECT 'aimee-slot-' || md5(t.id || ':' || s.day::text || ':' || s.starts::text),
  t.id, s.subject, s.kind, s.day, s.starts, s.ends
FROM targets t JOIN source_slots s ON s.level = t.level
WHERE NOT EXISTS (
  SELECT 1 FROM "Timetable" existing
  JOIN "TeachingAssignment" a ON a.id = existing."assignmentId"
  WHERE a."classId" = t.id AND existing.day = s.day
    AND existing.start < s.ends AND existing."end" > s.starts
)
AND NOT EXISTS (
  SELECT 1 FROM "ClassScheduleSlot" existing
  WHERE existing."classId" = t.id AND existing.day = s.day
    AND existing.start < s.ends AND existing."end" > s.starts
)
ON CONFLICT ("classId", "day", "start") DO NOTHING;
