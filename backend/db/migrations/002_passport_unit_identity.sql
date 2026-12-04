ALTER TABLE passports
  ADD COLUMN model_id text,
  ADD COLUMN serial_number text,
  ADD COLUMN serial_scope text;

UPDATE passports
SET model_id = 'CT-LMT-36-R1',
    serial_number = COALESCE(registry_payload -> 'battery' ->> 'serialNumber', 'CT-DEMO-0001'),
    serial_scope = 'celltrace demo manufacturer:ct-lmt-36'
WHERE battery_id = 'CT-BAT-001';

CREATE UNIQUE INDEX passports_serial_identity_idx
  ON passports (serial_scope, upper(serial_number))
  WHERE serial_scope IS NOT NULL AND serial_number IS NOT NULL;
