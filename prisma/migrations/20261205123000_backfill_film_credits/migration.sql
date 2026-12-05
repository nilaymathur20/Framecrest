INSERT INTO "FilmPerson" ("id", "filmId", "name", "role", "sortOrder")
SELECT md5(f.id || '|' || c.role || '|' || trim(c.name)), f.id, trim(c.name), c.role::"PersonRole", c.rank
FROM "Film" f CROSS JOIN LATERAL (
    SELECT f.director, 'DIRECTOR', 0
    UNION ALL SELECT f.writer, 'WRITER', 1
    UNION ALL SELECT member, 'CAST', ordinality + 1 FROM unnest(f."cast") WITH ORDINALITY AS credits(member, ordinality)
) AS c(name, role, rank)
WHERE trim(c.name) <> ''
ORDER BY c.rank
ON CONFLICT ("filmId", "name", "role") DO NOTHING;
