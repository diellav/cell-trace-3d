CREATE TABLE passports (
  battery_id text PRIMARY KEY,
  profile_tar_id text NOT NULL,
  passport_tar_id text UNIQUE,
  registry_version integer,
  registry_checksum text,
  registration_status text NOT NULL DEFAULT 'registering'
    CHECK (registration_status IN ('registering', 'registered', 'uncertain', 'sync_failed')),
  registry_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (registry_version IS NULL OR registry_version > 0)
);

CREATE TABLE passport_versions (
  battery_id text NOT NULL REFERENCES passports(battery_id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  checksum text NOT NULL,
  payload jsonb NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (battery_id, version)
);

CREATE TABLE components (
  battery_id text NOT NULL REFERENCES passports(battery_id) ON DELETE CASCADE,
  component_id text NOT NULL,
  component_type text NOT NULL,
  status text NOT NULL,
  position integer,
  cell_count integer,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (battery_id, component_id)
);

CREATE TABLE inspections (
  battery_id text NOT NULL REFERENCES passports(battery_id) ON DELETE CASCADE,
  inspection_id text NOT NULL,
  component_id text NOT NULL,
  inspection_date date NOT NULL,
  state_of_health_percent numeric(5,2),
  measured_pack_voltage_v numeric(8,3),
  cycle_count integer,
  result text NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY (battery_id, inspection_id),
  FOREIGN KEY (battery_id, component_id) REFERENCES components(battery_id, component_id)
);

CREATE TABLE defects (
  battery_id text NOT NULL REFERENCES passports(battery_id) ON DELETE CASCADE,
  defect_id text NOT NULL,
  inspection_id text NOT NULL,
  component_id text NOT NULL,
  description text NOT NULL,
  status text NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY (battery_id, defect_id),
  FOREIGN KEY (battery_id, inspection_id) REFERENCES inspections(battery_id, inspection_id),
  FOREIGN KEY (battery_id, component_id) REFERENCES components(battery_id, component_id)
);

CREATE TABLE repairs (
  battery_id text NOT NULL REFERENCES passports(battery_id) ON DELETE CASCADE,
  repair_id text NOT NULL,
  defect_id text NOT NULL,
  component_id text NOT NULL,
  repair_date date NOT NULL,
  service_center text NOT NULL,
  description text NOT NULL,
  registry_version integer NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY (battery_id, repair_id),
  FOREIGN KEY (battery_id, defect_id) REFERENCES defects(battery_id, defect_id),
  FOREIGN KEY (battery_id, component_id) REFERENCES components(battery_id, component_id)
);

CREATE INDEX inspections_battery_date_idx ON inspections (battery_id, inspection_date DESC);
CREATE INDEX defects_battery_component_idx ON defects (battery_id, component_id);
CREATE INDEX repairs_battery_date_idx ON repairs (battery_id, repair_date DESC);
