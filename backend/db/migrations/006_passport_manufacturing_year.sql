ALTER TABLE passports ADD COLUMN manufacturing_year integer;

UPDATE passports
SET manufacturing_year = CASE
  WHEN registry_payload #>> '{battery,manufacturingYear}' ~ '^\d{4}$'
    THEN (registry_payload #>> '{battery,manufacturingYear}')::integer
  WHEN registry_payload #>> '{battery,manufacturingDate}' ~ '^\d{4}-'
    THEN substring(registry_payload #>> '{battery,manufacturingDate}' FROM 1 FOR 4)::integer
  ELSE NULL
END;

ALTER TABLE passports ADD CONSTRAINT passports_manufacturing_year_valid
  CHECK (manufacturing_year IS NULL OR manufacturing_year BETWEEN 1990 AND 2200);
