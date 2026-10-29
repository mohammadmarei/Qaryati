-- Removes the synthetic load-test data added by seed-large.sql (and records the write test added to it).
-- Names, population, events and landmarks are deleted by the ON DELETE CASCADE foreign keys; review
-- entries have no foreign key, so the ones left without a record are deleted afterwards.
DELETE FROM village WHERE id > 100000 AND record_status = 'perf-seed';

DELETE v FROM verification v
  LEFT JOIN population_records p ON p.id = v.entity_id
 WHERE v.entity_type = 'population-record' AND p.id IS NULL;
DELETE v FROM verification v
  LEFT JOIN historical_events e ON e.id = v.entity_id
 WHERE v.entity_type = 'historical-event' AND e.id IS NULL;
DELETE v FROM verification v
  LEFT JOIN landmarks l ON l.id = v.entity_id
 WHERE v.entity_type = 'landmark' AND l.id IS NULL;

SELECT COUNT(*) AS villages_left FROM village;
