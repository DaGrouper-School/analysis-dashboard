-- Badges a person earns in Learn, and who earned which
-- (docs/design/accounts-and-sign-in.md#badges). A badge belongs to the
-- person, so it stays when they join another classroom.
CREATE TABLE badges (
    id                    text PRIMARY KEY,
    -- The registry order profiles list badges in.
    position              integer NOT NULL,
    name                  text NOT NULL,
    description           text NOT NULL,
    icon                  text NOT NULL,
    color                 text NOT NULL,
    kind                  text NOT NULL CHECK (kind IN ('required', 'classroom', 'achievement')),
    -- The classroom whose module awards a classroom badge.
    classroom_id          uuid REFERENCES classrooms ON DELETE CASCADE,
    required_by_classroom boolean NOT NULL DEFAULT false,
    CONSTRAINT badges_classroom CHECK ((kind = 'classroom') = (classroom_id IS NOT NULL)),
    CONSTRAINT badges_required_by_classroom CHECK (kind = 'classroom' OR NOT required_by_classroom)
);

CREATE TABLE earned_badges (
    user_id   uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    badge_id  text NOT NULL REFERENCES badges ON DELETE CASCADE,
    earned_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, badge_id)
);
