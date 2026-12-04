CREATE TABLE battery_models (
  id text PRIMARY KEY,
  model_key text NOT NULL,
  revision_key text NOT NULL,
  data jsonb NOT NULL,
  UNIQUE (model_key, revision_key)
);
