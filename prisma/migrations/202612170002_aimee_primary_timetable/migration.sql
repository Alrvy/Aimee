-- Official paper timetable supplied for 1re and 2e année; confirmed for 2026-2027.
-- No teacher or room is identified on the originals. Keep class slots separate
-- until a real assignment is selected. Never replace an existing assigned lesson.
CREATE TABLE "ClassScheduleSlot" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'course',
  "day" INTEGER NOT NULL,
  "start" INTEGER NOT NULL,
  "end" INTEGER NOT NULL,
  CONSTRAINT "ClassScheduleSlot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClassScheduleSlot_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClassScheduleSlot_valid" CHECK ("day" BETWEEN 1 AND 7 AND "start" >= 0 AND "end" <= 1440 AND "start" < "end" AND "kind" IN ('course', 'break', 'free'))
);
CREATE UNIQUE INDEX "ClassScheduleSlot_classId_day_start_key" ON "ClassScheduleSlot"("classId", "day", "start");

WITH source_slots(level, day, starts, ends, subject, kind) AS (VALUES
  (1, 1, 480, 510, 'Copie / écriture', 'course'),
  (1, 1, 510, 540, 'Langage', 'course'),
  (1, 1, 540, 570, 'Mathématique', 'course'),
  (1, 1, 570, 585, 'Lecture', 'course'),
  (1, 1, 585, 600, 'Récréation', 'break'),
  (1, 1, 600, 630, 'Lecture', 'course'),
  (1, 1, 630, 660, 'Langage', 'course'),
  (1, 1, 660, 690, 'Orthographe', 'course'),
  (1, 1, 690, 720, 'Expression orale', 'course'),
  (1, 1, 720, 870, 'Pause', 'break'),
  (1, 1, 870, 930, 'Informatique', 'course'),
  (1, 1, 930, 960, 'Écriture', 'course'),
  (1, 1, 960, 990, 'Chant', 'course'),
  (1, 2, 480, 540, 'EPS', 'course'),
  (1, 2, 540, 570, 'Lecture', 'course'),
  (1, 2, 570, 585, 'Écriture', 'course'),
  (1, 2, 585, 600, 'Récréation', 'break'),
  (1, 2, 600, 630, 'Lecture', 'course'),
  (1, 2, 630, 660, 'Langage', 'course'),
  (1, 2, 660, 690, 'Dessin', 'course'),
  (1, 2, 690, 720, 'Opération', 'course'),
  (1, 2, 720, 870, 'Pause', 'break'),
  (1, 2, 870, 900, 'Écriture', 'course'),
  (1, 2, 900, 930, 'Langage', 'course'),
  (1, 2, 930, 960, 'Récitation', 'course'),
  (1, 2, 960, 990, 'Chant', 'course'),
  (1, 3, 480, 510, 'Écriture / copie', 'course'),
  (1, 3, 510, 540, 'Langage', 'course'),
  (1, 3, 540, 585, 'Anglais', 'course'),
  (1, 3, 585, 600, 'Récréation', 'break'),
  (1, 3, 600, 630, 'Lecture', 'course'),
  (1, 3, 630, 660, 'Orthographe', 'course'),
  (1, 3, 660, 690, 'Mathématique', 'course'),
  (1, 3, 690, 720, 'Chant', 'course'),
  (1, 3, 720, 870, 'Pause', 'break'),
  (1, 4, 480, 510, 'ECM', 'course'),
  (1, 4, 510, 540, 'Langage', 'course'),
  (1, 4, 540, 570, 'Mathématique', 'course'),
  (1, 4, 570, 585, 'Lecture', 'course'),
  (1, 4, 585, 600, 'Récréation', 'break'),
  (1, 4, 600, 630, 'Langage', 'course'),
  (1, 4, 630, 660, 'Orthographe', 'course'),
  (1, 4, 660, 690, 'Élocution', 'course'),
  (1, 4, 690, 720, 'Dessin', 'course'),
  (1, 4, 720, 870, 'Pause', 'break'),
  (1, 5, 480, 510, 'Écriture', 'course'),
  (1, 5, 510, 540, 'Mathématique', 'course'),
  (1, 5, 540, 585, 'Anglais', 'course'),
  (1, 5, 585, 600, 'Récréation', 'break'),
  (1, 5, 600, 630, 'Langage', 'course'),
  (1, 5, 630, 660, 'Lecture', 'course'),
  (1, 5, 660, 690, 'Orthographe', 'course'),
  (1, 5, 690, 720, 'Mathématique', 'course'),
  (1, 5, 720, 870, 'Pause', 'break'),
  (1, 5, 870, 930, 'Informatique', 'course'),
  (1, 5, 930, 960, 'Écriture', 'course'),
  (1, 5, 960, 990, 'Distribution exo', 'course'),
  (2, 1, 480, 495, 'Copie / écriture', 'course'),
  (2, 1, 495, 520, 'Langage', 'course'),
  (2, 1, 520, 555, 'Mathématique', 'course'),
  (2, 1, 555, 585, 'Lecture', 'course'),
  (2, 1, 585, 600, 'Récréation', 'break'),
  (2, 1, 600, 630, 'Lecture', 'course'),
  (2, 1, 630, 660, 'Langage', 'course'),
  (2, 1, 660, 720, 'Anglais', 'course'),
  (2, 1, 900, 930, 'Math exo', 'course'),
  (2, 1, 930, 960, 'Écriture', 'course'),
  (2, 1, 960, 990, 'Technologie / Informatique', 'course'),
  (2, 2, 480, 520, 'EPS', 'course'),
  (2, 2, 520, 555, 'Lecture', 'course'),
  (2, 2, 585, 600, 'Récréation', 'break'),
  (2, 2, 600, 630, 'Lecture', 'course'),
  (2, 2, 630, 660, 'Langage', 'course'),
  (2, 2, 660, 690, 'Lecture', 'course'),
  (2, 2, 690, 700, 'Dessin', 'course'),
  (2, 2, 700, 720, 'Opération', 'course'),
  (2, 2, 900, 930, 'Informatique', 'course'),
  (2, 2, 930, 960, 'Langage', 'course'),
  (2, 2, 960, 990, 'Récitation Chant', 'course'),
  (2, 3, 480, 495, 'Écriture / copie', 'course'),
  (2, 3, 495, 520, 'Langage', 'course'),
  (2, 3, 520, 555, 'Mathématique', 'course'),
  (2, 3, 555, 585, 'Lecture', 'course'),
  (2, 3, 585, 600, 'Récréation', 'break'),
  (2, 3, 600, 630, 'Lecture', 'course'),
  (2, 3, 630, 660, 'Lecture', 'course'),
  (2, 3, 660, 720, 'Anglais', 'course'),
  (2, 3, 900, 990, 'Libre', 'free'),
  (2, 4, 480, 495, 'ECM', 'course'),
  (2, 4, 495, 520, 'Langage', 'course'),
  (2, 4, 520, 555, 'Mathématiques', 'course'),
  (2, 4, 555, 585, 'Lecture', 'course'),
  (2, 4, 585, 600, 'Récréation', 'break'),
  (2, 4, 600, 630, 'Anglais', 'course'),
  (2, 4, 630, 660, 'Langage', 'course'),
  (2, 4, 660, 690, 'Orthographe', 'course'),
  (2, 4, 690, 700, 'Élocution', 'course'),
  (2, 4, 700, 720, 'Dessin', 'course'),
  (2, 4, 900, 990, 'Libre', 'free'),
  (2, 5, 480, 495, 'Écriture', 'course'),
  (2, 5, 495, 520, 'Mathématique', 'course'),
  (2, 5, 520, 555, 'Mathématique', 'course'),
  (2, 5, 555, 585, 'Lecture', 'course'),
  (2, 5, 585, 600, 'Récréation', 'break'),
  (2, 5, 600, 630, 'Langage', 'course'),
  (2, 5, 630, 660, 'Lecture', 'course'),
  (2, 5, 660, 690, 'Orthographe', 'course'),
  (2, 5, 690, 700, 'Mathématique', 'course'),
  (2, 5, 700, 720, 'Écriture', 'course'),
  (2, 5, 900, 930, 'Informatique', 'course'),
  (2, 5, 930, 960, 'Langage / écriture', 'course'),
  (2, 5, 960, 990, 'Distribution exo', 'course')
), candidates AS (
  SELECT c.id,
    CASE
      WHEN regexp_replace(lower(translate(c.name, 'éèêÉÈÊ', 'eeeEEE')), '[^a-z0-9]', '', 'g') IN ('1reannee','1ereannee','1eannee','1annee') THEN 1
      WHEN regexp_replace(lower(translate(c.name, 'éèêÉÈÊ', 'eeeEEE')), '[^a-z0-9]', '', 'g') IN ('2eannee','2emeannee','2annee') THEN 2
    END AS level
  FROM "Classroom" c
  JOIN "AcademicYear" y ON y.id = c."yearId"
  JOIN "Organization" o ON o.id = y."orgId"
  JOIN "GradeLevel" g ON g.id = c."levelId"
  WHERE regexp_replace(y.name, '[^0-9]', '', 'g') = '20262027'
    AND lower(translate(o.name, 'éèêÉÈÊ', 'eeeEEE')) ~ '\maimee\M'
    AND g.cycle = 'Primaire'
), targets AS (
  SELECT id, level FROM candidates
  WHERE level IS NOT NULL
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
ON CONFLICT ("classId", "day", "start") DO NOTHING;
