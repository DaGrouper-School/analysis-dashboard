-- What the demo data tool (cmd/dgs-demo) has made, by key, so running it
-- again makes nothing twice and undoes nothing. It stays empty outside
-- development and test.
CREATE TABLE seed_history (
    key      text PRIMARY KEY,
    value    text NOT NULL,
    made_at  timestamptz NOT NULL
);
