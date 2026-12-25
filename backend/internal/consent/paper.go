package consent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/dagrouper-school/sam/client"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/db"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/samaccess"
)

// Paper consent: a head or facilitator prints a minor's consent sheet,
// collects it signed and records it. A sheet counts in its classroom only:
// SAM holds it as the person who checked it, scoped to the classroom's
// space, and a guardian's later decision by link is asserted in that
// classroom too, so the decision made last holds there.

// linkFirst is whether the guardian's newest decision by link, link, was
// made before sheet was signed, so the sheet counts over it. A sheet
// recorded before the link decision was signed before it too. One recorded
// after it counts when it was signed on a later day; signed on the same
// day, nobody knows which came first, and a withdrawal counts over
// consent. Days are UTC, as when a sheet is checked.
const linkFirst = `((sheet.decided_at, sheet.seq) > (link.decided_at, link.seq)
	AND (sheet.signed_on > (link.decided_at AT TIME ZONE 'UTC')::date
		OR sheet.signed_on = (link.decided_at AT TIME ZONE 'UTC')::date AND link.decision = 'given'))`

// counts selects the record that counts for minor $1 in classroom $2: of
// their guardian's newest decision by link and the sheet signed last among
// those recorded in the classroom, the one made last. Of sheets signed on
// one day, the one recorded last is taken.
const counts = `WITH link AS (
		SELECT * FROM consent_records WHERE user_id = $1 AND method = 'link' ORDER BY decided_at DESC, seq DESC LIMIT 1
	), sheet AS (
		SELECT * FROM consent_records WHERE user_id = $1 AND method = 'paper' AND classroom_id = $2
		ORDER BY signed_on DESC, decided_at DESC, seq DESC LIMIT 1
	), counts AS (
		SELECT * FROM sheet WHERE NOT EXISTS (SELECT 1 FROM link WHERE NOT ` + linkFirst + `)
		UNION ALL
		SELECT * FROM link WHERE NOT EXISTS (SELECT 1 FROM sheet WHERE ` + linkFirst + `)
	) `

// The outbox kinds of a minor's consent in one classroom: a paper sheet,
// sent as the person who checked it, and a later link decision, sent as
// this service.
const (
	PaperKind     = "paper_consent"
	ClassroomKind = "classroom_consent"
)

func classroomEntity(classroom, user uuid.UUID) string {
	return "consent:" + classroom.String() + ":" + user.String()
}

// classroomConsent is the desired state of a minor's consent in one
// classroom.
type classroomConsent struct {
	Decision accounts.Consent `json:"decision"`
}

// PaperInput is the front end's PaperConsentInput, with the consent text's
// version printed on the sheet; the current one when left out.
type PaperInput struct {
	Give         bool   `json:"give"`
	GuardianName string `json:"guardianName"`
	SignedOn     string `json:"signedOn"`
	Version      *int   `json:"version,omitempty"`
}

// CheckPaper reports what is wrong with a sheet recorded today, by field.
func CheckPaper(in PaperInput, today time.Time) map[string]string {
	f := map[string]string{}
	if len([]rune(strings.TrimSpace(in.GuardianName))) < 2 {
		f["guardianName"] = "Enter the guardian's name as it is on the sheet."
	}
	day, err := time.Parse(time.DateOnly, strings.TrimSpace(in.SignedOn))
	switch {
	case err != nil:
		f["signedOn"] = "Enter the day on the sheet."
	case day.After(today):
		f["signedOn"] = "The day on the sheet cannot be in the future."
	}
	if in.Version != nil && *in.Version < 1 {
		f["version"] = "Enter the version printed on the sheet."
	}
	return f
}

// ErrNotPublished is a sheet naming a consent text version never
// published.
var ErrNotPublished = errors.New("no consent text of that version was published")

// RecordPaper records a minor's signed sheet in classroom c, checked by
// by: the decision, the guardian, the day on the sheet, the text version
// printed on it and the rounding the current text promises; and queues it
// for SAM, scoped to the classroom, when it counts there. One signed
// before a decision that counts over it is kept and changes nothing.
func RecordPaper(ctx context.Context, q db.Querier, now time.Time, c classrooms.Classroom, minor, by uuid.UUID, in PaperInput) error {
	version := 0
	if in.Version != nil {
		if _, _, err := classrooms.ConsentText(ctx, q, *in.Version); errors.Is(err, classrooms.ErrNoConsentText) {
			return ErrNotPublished
		} else if err != nil {
			return err
		}
		version = *in.Version
	} else {
		var err error
		if version, err = classrooms.CurrentConsentVersion(ctx, q); err != nil {
			return err
		}
	}
	decimals, err := Decimals(ctx, q)
	if err != nil {
		return err
	}
	decision := accounts.ConsentWithdrawn
	if in.Give {
		decision = accounts.ConsentGiven
	}
	return pgx.BeginFunc(ctx, q, func(tx pgx.Tx) error {
		id := uuid.New()
		if _, err := tx.Exec(ctx, `INSERT INTO consent_records (id, user_id, method, decision, guardian_name, text_version, coordinate_decimals,
			decided_at, classroom_id, recorded_by, signed_on) VALUES ($1, $2, 'paper', $3, $4, $5, $6, $7, $8, $9, $10)`,
			id, minor, decision, strings.TrimSpace(in.GuardianName), version, decimals, now, c.ID, by, strings.TrimSpace(in.SignedOn)); err != nil {
			return err
		}
		var holds uuid.UUID
		if err := tx.QueryRow(ctx, counts+`SELECT id FROM counts`, minor, c.ID).Scan(&holds); err != nil || holds != id {
			return err
		}
		_, err := samaccess.Enqueue(ctx, tx, now, samaccess.Change{Entity: classroomEntity(c.ID, minor), Kind: PaperKind, Actor: &by,
			Payload: classroomConsent{Decision: decision}, TakesAccessAway: decision == accounts.ConsentWithdrawn})
		return err
	})
}

// followLink queues a guardian's decision by link in each classroom where
// a paper sheet was recorded for the minor, so it holds there over the
// sheet. It runs in the link decision's transaction.
func followLink(ctx context.Context, tx db.Querier, now time.Time, minor uuid.UUID, decision accounts.Consent) error {
	rows, err := tx.Query(ctx, `SELECT DISTINCT classroom_id FROM consent_records WHERE user_id = $1 AND method = 'paper'`, minor)
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	if err != nil {
		return err
	}
	for _, c := range ids {
		if _, err := samaccess.Enqueue(ctx, tx, now, samaccess.Change{Entity: classroomEntity(c, minor), Kind: ClassroomKind,
			Payload: classroomConsent{Decision: decision}, TakesAccessAway: decision == accounts.ConsentWithdrawn}); err != nil {
			return err
		}
	}
	return nil
}

// overruledAt is when the newest sheet that overrules a guardian's
// decision by link was recorded: one that counts in its classroom over
// their every decision by link, saying otherwise. It is nil when the
// decision holds in every classroom.
func overruledAt(ctx context.Context, q db.Querier, minor uuid.UUID, decision accounts.Consent) (*time.Time, error) {
	var at *time.Time
	err := q.QueryRow(ctx, `
		SELECT max(sheet.decided_at) FROM (
			SELECT DISTINCT ON (classroom_id) decision, signed_on, decided_at, seq FROM consent_records
			WHERE user_id = $1 AND method = 'paper' ORDER BY classroom_id, signed_on DESC, decided_at DESC, seq DESC
		) sheet
		WHERE sheet.decision <> $2 AND NOT EXISTS (
			SELECT 1 FROM (SELECT * FROM consent_records WHERE user_id = $1 AND method = 'link' ORDER BY decided_at DESC, seq DESC LIMIT 1) link
			WHERE NOT `+linkFirst+`)`,
		minor, decision).Scan(&at)
	return at, err
}

// Effective is a minor's consent in a classroom: the one made last of their
// guardian's decisions by link and the sheets recorded in that classroom,
// or, with none, what the account holds.
func Effective(ctx context.Context, q db.Querier, u accounts.User, classroom uuid.UUID) (*accounts.Consent, error) {
	var d accounts.Consent
	err := q.QueryRow(ctx, counts+`SELECT decision FROM counts`, u.ID, classroom).Scan(&d)
	if errors.Is(err, pgx.ErrNoRows) {
		return u.Consent, nil
	}
	return &d, err
}

// MemberConsent is the front end's MemberConsent: a minor of a classroom
// and their consent there.
type MemberConsent struct {
	UserID         uuid.UUID        `json:"userId"`
	FullName       string           `json:"fullName"`
	Status         accounts.Consent `json:"status"`
	Method         *string          `json:"method"`
	GuardianName   *string          `json:"guardianName"`
	SignedOn       *string          `json:"signedOn"`
	DecidedAt      *time.Time       `json:"decidedAt"`
	RecordedByName *string          `json:"recordedByName"`
}

// InClassroom is minor's consent in classroom, from the decision that
// counts there: by link or on a sheet recorded in it.
func InClassroom(ctx context.Context, q db.Querier, minor accounts.User, classroom uuid.UUID) (MemberConsent, error) {
	out := MemberConsent{UserID: minor.ID, FullName: minor.FullName, Status: accounts.ConsentPending}
	if minor.Consent != nil {
		out.Status = *minor.Consent
	}
	var method, guardian string
	var signed *time.Time
	var at time.Time
	var by *uuid.UUID
	err := q.QueryRow(ctx, counts+`SELECT method, decision, guardian_name, signed_on, decided_at, recorded_by FROM counts`, minor.ID, classroom).Scan(&method, &out.Status, &guardian, &signed, &at, &by)
	if errors.Is(err, pgx.ErrNoRows) {
		if l, err := LiveLink(ctx, q, minor.ID); err == nil {
			link, name := "link", l.GuardianName
			out.Method, out.GuardianName = &link, &name
		} else if !errors.Is(err, ErrNoLink) {
			return out, err
		}
		return out, nil
	}
	if err != nil {
		return out, err
	}
	out.Method, out.GuardianName, out.DecidedAt = &method, &guardian, &at
	if by != nil {
		if u, err := accounts.Get(ctx, q, *by); err == nil {
			out.RecordedByName = &u.FullName
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return out, err
		}
	}
	if signed != nil {
		day := signed.Format(time.DateOnly)
		out.SignedOn = &day
	}
	return out, nil
}

// OutboxKinds are a minor's consent in one classroom: a paper sheet, sent
// as the person who checked it, and a link decision that follows it, sent
// as this service.
func (m *Module) OutboxKinds() []samaccess.Kind {
	return []samaccess.Kind{
		{Name: PaperKind, ByPerson: true, Apply: m.applyClassroomConsent},
		{Name: ClassroomKind, Apply: m.applyClassroomConsent},
	}
}

// applyClassroomConsent asserts a minor's consent in one classroom, scoped
// to its space, once SAM holds the space, the minor, and, for a sheet, the
// rights of the person who checked it.
func (m *Module) applyClassroomConsent(ctx context.Context, a samaccess.Attempt) error {
	var want classroomConsent
	if err := json.Unmarshal(a.Payload, &want); err != nil {
		return samaccess.Hold(err)
	}
	ids := strings.Split(strings.TrimPrefix(a.Entity, "consent:"), ":")
	if len(ids) != 2 {
		return samaccess.Hold(fmt.Errorf("the consent change's entity %q", a.Entity))
	}
	classroom, err1 := uuid.Parse(ids[0])
	minor, err2 := uuid.Parse(ids[1])
	if err := errors.Join(err1, err2); err != nil {
		return samaccess.Hold(err)
	}
	c, err := classrooms.Get(ctx, m.db, classroom)
	if errors.Is(err, classrooms.ErrNoClassroom) {
		return samaccess.Hold(err)
	}
	if err != nil {
		return err
	}
	u, err := accounts.Get(ctx, m.db, minor)
	if err != nil {
		return err
	}
	if c.SpaceID == nil || u.Principal == nil {
		return samaccess.ErrNotYet
	}
	if a.Actor != nil {
		in, err := classrooms.InSAM(ctx, m.db, c.ID, *a.Actor)
		if err != nil || !in {
			return errors.Join(samaccess.ErrNotYet, err)
		}
	}
	_, err = a.SAM.Assert(a.WithKey(ctx, fmt.Sprintf("consent:%d", a.Version)), *u.Principal,
		client.AssertionInput{Name: "consent", Value: string(want.Decision), ScopeSpaceID: c.SpaceID})
	return err
}
