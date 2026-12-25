// Package badges keeps the badges a person earns in Learn: their
// definitions, set up as content, and who earned which and when. A badge
// belongs to the person, not a classroom, so it stays when they join
// another. How Learn awards them is not decided; until then they come only
// from the demo data.
package badges

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/google/uuid"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/db"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/httpx"
)

// Kind is where a badge comes from: a platform module everyone must pass
// to become a community scientist, one classroom's own module, or a
// milestone.
type Kind string

// The kinds of badge.
const (
	Required    Kind = "required"
	Classroom   Kind = "classroom"
	Achievement Kind = "achievement"
)

// Definition is the front end's BadgeDefinition.
type Definition struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Description string     `json:"description"`
	Icon        string     `json:"icon"`
	Color       string     `json:"color"`
	Kind        Kind       `json:"kind"`
	ClassroomID *uuid.UUID `json:"classroomId"`
	// RequiredByClassroom is a classroom badge its classroom requires of
	// every contributor.
	RequiredByClassroom bool `json:"requiredByClassroom"`
}

// ProfileBadge is the front end's ProfileBadge: a badge as a person's
// profile shows it.
type ProfileBadge struct {
	Definition
	// EarnedAt is null while still to earn.
	EarnedAt      *time.Time `json:"earnedAt"`
	ClassroomName *string    `json:"classroomName"`
}

// ErrInvalid is a definition the table refuses.
var ErrInvalid = errors.New("a classroom badge names its classroom, and no other badge does")

// Define adds a badge at the end of the registry order, or updates the
// one with its ID in place.
func Define(ctx context.Context, q db.Querier, d Definition) error {
	if (d.Kind == Classroom) != (d.ClassroomID != nil) || (d.RequiredByClassroom && d.Kind != Classroom) {
		return ErrInvalid
	}
	_, err := q.Exec(ctx, `
		INSERT INTO badges (id, position, name, description, icon, color, kind, classroom_id, required_by_classroom)
		VALUES ($1, (SELECT coalesce(max(position), 0) + 1 FROM badges), $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, icon = EXCLUDED.icon,
			color = EXCLUDED.color, kind = EXCLUDED.kind, classroom_id = EXCLUDED.classroom_id,
			required_by_classroom = EXCLUDED.required_by_classroom`,
		d.ID, d.Name, d.Description, d.Icon, d.Color, d.Kind, d.ClassroomID, d.RequiredByClassroom)
	return err
}

// Award records that user earned badge at at; earned once, it keeps its
// first time.
func Award(ctx context.Context, q db.Querier, user uuid.UUID, badge string, at time.Time) error {
	_, err := q.Exec(ctx, `INSERT INTO earned_badges (user_id, badge_id, earned_at) VALUES ($1, $2, $3)
		ON CONFLICT (user_id, badge_id) DO NOTHING`, user, badge, at)
	return err
}

// Of is user's badges in registry order: the ones they earned and, unless
// earnedOnly, the ones still to earn that apply to them, which are the
// required badges and the badges of the classrooms in mine.
func Of(ctx context.Context, q db.Querier, user uuid.UUID, mine []uuid.UUID, earnedOnly bool) ([]ProfileBadge, error) {
	if mine == nil {
		mine = []uuid.UUID{}
	}
	rows, err := q.Query(ctx, `
		SELECT b.id, b.name, b.description, b.icon, b.color, b.kind, b.classroom_id, b.required_by_classroom, e.earned_at
		FROM badges b LEFT JOIN earned_badges e ON e.badge_id = b.id AND e.user_id = $1
		WHERE e.user_id IS NOT NULL OR (NOT $3 AND (b.kind <> 'classroom' OR b.classroom_id = ANY($2)))
		ORDER BY b.position, b.id`, user, mine, earnedOnly)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ProfileBadge{}
	for rows.Next() {
		var b ProfileBadge
		if err := rows.Scan(&b.ID, &b.Name, &b.Description, &b.Icon, &b.Color, &b.Kind, &b.ClassroomID, &b.RequiredByClassroom, &b.EarnedAt); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, named(ctx, q, out)
}

// named gives each classroom badge its classroom's name.
func named(ctx context.Context, q db.Querier, list []ProfileBadge) error {
	names := map[uuid.UUID]string{}
	for i, b := range list {
		if b.ClassroomID == nil {
			continue
		}
		name, ok := names[*b.ClassroomID]
		if !ok {
			c, err := classrooms.Get(ctx, q, *b.ClassroomID)
			if err != nil {
				return err
			}
			name, names[*b.ClassroomID] = c.Name, c.Name
		}
		list[i].ClassroomName = &name
	}
	return nil
}

// Module serves the signed-in person's badges.
type Module struct {
	db       db.Querier
	sessions *accounts.Sessions
}

// New builds the module.
func New(q db.Querier, sessions *accounts.Sessions) *Module {
	return &Module{db: q, sessions: sessions}
}

// Routes serves profile.badges.
func (m *Module) Routes(mux *http.ServeMux, prefix string) {
	mux.Handle("GET "+prefix+"/me/badges", m.sessions.RequireUser(httpx.Handler(m.mine)))
}

func (m *Module) mine(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u, _ := accounts.CurrentUser(ctx)
	listed, err := classrooms.List(ctx, m.db, u.ID, false)
	if err != nil {
		return err
	}
	mine := make([]uuid.UUID, len(listed))
	for i, c := range listed {
		mine[i] = c.ID
	}
	out, err := Of(ctx, m.db, u.ID, mine, false)
	if err != nil {
		return err
	}
	httpx.WriteJSON(w, http.StatusOK, out)
	return nil
}
