-- CrackNCode Academy: Dynamic Certificate Builder & Templates

CREATE TABLE IF NOT EXISTS certificate_templates (
  id           text PRIMARY KEY,
  name         text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  preset       text NOT NULL DEFAULT 'MODERN' CHECK (preset IN ('MODERN', 'MINIMAL', 'PREMIUM', 'CLASSIC')),
  size_preset  text NOT NULL DEFAULT 'A4_LANDSCAPE' CHECK (size_preset IN ('A4_LANDSCAPE', 'A4_PORTRAIT', 'CUSTOM')),
  width_pt     integer NOT NULL DEFAULT 842 CHECK (width_pt BETWEEN 300 AND 2400),
  height_pt    integer NOT NULL DEFAULT 595 CHECK (height_pt BETWEEN 300 AND 2400),
  design       jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_default   boolean NOT NULL DEFAULT false,
  created_by   text REFERENCES users (id) ON DELETE SET NULL,
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  updated_at   timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS certificate_templates_default_idx ON certificate_templates (is_default, updated_at DESC);

ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS certificate_template_id text REFERENCES certificate_templates (id) ON DELETE SET NULL;

ALTER TABLE certificates
  ADD COLUMN IF NOT EXISTS template_id text REFERENCES certificate_templates (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS template_snapshot jsonb;
