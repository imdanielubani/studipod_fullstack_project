-- Profession groups become the categories candidates choose first on onboarding step 3
-- (Medical, Tech, Art, Law, Business & finance, then Engineering and Education).
-- Each change only applies while the row still has its seeded value, so edits made in the
-- admin catalogue are kept.

UPDATE "catalogue_profession_groups" SET "name" = 'Medical', "updated_at" = CURRENT_TIMESTAMP
WHERE "id" = 'health' AND "name" = 'Health';

INSERT INTO "catalogue_profession_groups" ("id", "name", "sort_order", "updated_at") VALUES
  ('art', 'Art', 2, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

UPDATE "catalogue_profession_groups" AS g SET "sort_order" = v.sort_order, "updated_at" = CURRENT_TIMESTAMP
FROM (VALUES
  ('health', 0, 0),
  ('tech', 1, 1),
  ('law', 3, 3),
  ('business-and-finance', 4, 2),
  ('engineering', 5, 4),
  ('education', 6, 5)
) AS v (id, sort_order, seeded_order)
WHERE g."id" = v.id AND g."sort_order" = v.seeded_order;

-- The professions each category opens with, in the design's order.
UPDATE "catalogue_professions" SET "popular" = true, "updated_at" = CURRENT_TIMESTAMP
WHERE "id" IN ('dentist', 'physiotherapist', 'paramedic') AND "popular" = false;

INSERT INTO "catalogue_professions" ("id", "name", "group_id", "popular", "sort_order", "updated_at") VALUES
  ('radiographer', 'Radiographer', 'health', true, 18, CURRENT_TIMESTAMP),
  ('product-designer', 'Product designer (UX/UI)', 'tech', true, 19, CURRENT_TIMESTAMP),
  ('product-manager', 'Product manager', 'tech', true, 20, CURRENT_TIMESTAMP),
  ('cyber-security-analyst', 'Cyber security analyst', 'tech', true, 21, CURRENT_TIMESTAMP),
  ('it-support-specialist', 'IT support specialist', 'tech', true, 22, CURRENT_TIMESTAMP),
  ('devops-engineer', 'DevOps or cloud engineer', 'tech', true, 23, CURRENT_TIMESTAMP),
  ('graphic-designer', 'Graphic designer', 'art', true, 24, CURRENT_TIMESTAMP),
  ('illustrator', 'Illustrator or fine artist', 'art', true, 25, CURRENT_TIMESTAMP),
  ('photographer', 'Photographer', 'art', true, 26, CURRENT_TIMESTAMP),
  ('musician', 'Musician', 'art', true, 27, CURRENT_TIMESTAMP),
  ('actor', 'Actor or performer', 'art', true, 28, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
