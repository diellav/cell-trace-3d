ALTER TABLE inspections ALTER COLUMN component_id DROP NOT NULL;
ALTER TABLE defects ALTER COLUMN component_id DROP NOT NULL;
ALTER TABLE repairs ALTER COLUMN component_id DROP NOT NULL;

ALTER TABLE inspections ADD COLUMN location_type text NOT NULL DEFAULT 'component';
ALTER TABLE inspections ADD COLUMN location_label text;
ALTER TABLE inspections ADD COLUMN evidence jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE defects ADD COLUMN location_type text NOT NULL DEFAULT 'component';
ALTER TABLE defects ADD COLUMN location_label text;
ALTER TABLE defects ADD COLUMN evidence jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE defects ADD COLUMN correction_reason text;
ALTER TABLE defects ADD COLUMN corrected_by text;
ALTER TABLE defects ADD COLUMN corrected_at timestamptz;
ALTER TABLE repairs ADD COLUMN location_type text NOT NULL DEFAULT 'component';
ALTER TABLE repairs ADD COLUMN location_label text;
ALTER TABLE repairs ADD COLUMN evidence jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE inspections ADD CONSTRAINT inspections_location_valid CHECK (
  location_type IN ('component', 'area', 'pack', 'unknown') AND
  ((location_type = 'component' AND component_id IS NOT NULL) OR
   (location_type <> 'component' AND component_id IS NULL)) AND
  (location_type <> 'area' OR location_label IS NOT NULL)
);
ALTER TABLE defects ADD CONSTRAINT defects_location_valid CHECK (
  location_type IN ('component', 'area', 'pack', 'unknown') AND
  ((location_type = 'component' AND component_id IS NOT NULL) OR
   (location_type <> 'component' AND component_id IS NULL)) AND
  (location_type <> 'area' OR location_label IS NOT NULL)
);
ALTER TABLE repairs ADD CONSTRAINT repairs_location_valid CHECK (
  location_type IN ('component', 'area', 'pack', 'unknown') AND
  ((location_type = 'component' AND component_id IS NOT NULL) OR
   (location_type <> 'component' AND component_id IS NULL)) AND
  (location_type <> 'area' OR location_label IS NOT NULL)
);
