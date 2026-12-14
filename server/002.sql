ALTER TABLE tasks ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS external_id text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS branch text;
CREATE UNIQUE INDEX IF NOT EXISTS source_task ON tasks(source,external_id);
CREATE UNIQUE INDEX IF NOT EXISTS source_branch ON tasks(branch);
