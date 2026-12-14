CREATE TABLE IF NOT EXISTS tasks (
 id serial PRIMARY KEY, spec jsonb NOT NULL, sha text NOT NULL,
 status text NOT NULL DEFAULT 'ready', version int NOT NULL DEFAULT 0,
 question jsonb, progress jsonb, answers jsonb NOT NULL DEFAULT '[]',
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS jobs (
 id serial PRIMARY KEY, task_id int REFERENCES tasks NOT NULL,
 profile text NOT NULL, stage text NOT NULL, priority int NOT NULL,
 status text NOT NULL DEFAULT 'ready', available_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS queue ON jobs(profile,priority DESC,available_at,id) WHERE status='ready';
CREATE TABLE IF NOT EXISTS runs (
 id serial PRIMARY KEY, job_id int REFERENCES jobs NOT NULL, worker_id text NOT NULL,
 profile text NOT NULL, attempt int NOT NULL, token text UNIQUE NOT NULL, lease text UNIQUE NOT NULL,
 expires_at timestamptz NOT NULL, active boolean NOT NULL DEFAULT true,
 last_progress timestamptz, started timestamptz NOT NULL DEFAULT now(),
 UNIQUE(job_id,attempt)
);
CREATE UNIQUE INDEX IF NOT EXISTS active_job ON runs(job_id) WHERE active;
CREATE UNIQUE INDEX IF NOT EXISTS active_slot ON runs(profile) WHERE active;
CREATE TABLE IF NOT EXISTS events (
 id bigserial PRIMARY KEY, task_id int REFERENCES tasks NOT NULL, run_id int REFERENCES runs,
 message text NOT NULL, created timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS operation_keys (
 scope text, key text, payload jsonb NOT NULL, result jsonb NOT NULL, PRIMARY KEY(scope,key)
);
CREATE TABLE IF NOT EXISTS results (
 run_id int PRIMARY KEY REFERENCES runs, task_id int REFERENCES tasks NOT NULL,
 summary text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
