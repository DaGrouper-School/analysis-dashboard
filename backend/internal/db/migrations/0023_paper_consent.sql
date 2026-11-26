-- A paper consent sheet counts in one classroom: the record names it, who
-- checked the sheet, and the day written on it
-- (docs/design/classrooms-and-permissions.md#guardian-consent).
ALTER TABLE consent_records
    ADD COLUMN classroom_id uuid REFERENCES classrooms ON DELETE CASCADE,
    ADD COLUMN recorded_by  uuid REFERENCES users ON DELETE SET NULL,
    ADD COLUMN signed_on    date,
    -- Insertion order, so of two decisions recorded at one moment the later
    -- one is the newest.
    ADD COLUMN seq          bigserial,
    ADD CONSTRAINT consent_records_paper CHECK (method <> 'paper' OR (classroom_id IS NOT NULL AND signed_on IS NOT NULL));

CREATE INDEX consent_records_classroom ON consent_records (classroom_id, user_id, decided_at DESC) WHERE classroom_id IS NOT NULL;
