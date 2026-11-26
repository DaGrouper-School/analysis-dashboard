package consent

import (
	"errors"
	"net/http"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/httpx"
)

// The classroom's side of guardian consent: its minors and their consent,
// the printable sheet, and recording a signed one. For the head and
// facilitators only.

const (
	msgNoClassroom  = "Classroom not found."
	msgNoMinor      = "No member under 18 with that name."
	msgSeeConsent   = "Only the institution head and facilitators can see guardian consent."
	msgRecord       = "Only the institution head and facilitators can record guardian consent."
	msgPrint        = "Only the institution head and facilitators can print consent sheets."
	msgNotPublished = "That version of the consent text was never published. Enter the version printed on the sheet."
)

// consentManager is the classroom in the path, for someone who may manage
// its consent; refused with message otherwise.
func (m *Module) consentManager(r *http.Request, message string) (classrooms.Classroom, error) {
	u, _ := accounts.CurrentUser(r.Context())
	id, err := uuid.Parse(r.PathValue("classroomId"))
	if err != nil {
		return classrooms.Classroom{}, httpx.NotFound(msgNoClassroom)
	}
	c, _, can, err := classrooms.Visible(r.Context(), m.db, id, u)
	if errors.Is(err, classrooms.ErrNoClassroom) {
		return c, httpx.NotFound(msgNoClassroom)
	}
	if err != nil {
		return c, err
	}
	if !can.ManageConsent {
		return c, httpx.Forbidden(message)
	}
	return c, nil
}

// minors are the classroom's members under 18, by name.
func (m *Module) minors(r *http.Request, c classrooms.Classroom) ([]accounts.User, error) {
	members, err := classrooms.Members(r.Context(), m.db, c.ID)
	if err != nil {
		return nil, err
	}
	var out []accounts.User
	for _, mem := range members {
		u, err := accounts.Get(r.Context(), m.db, mem.UserID)
		if err != nil {
			return nil, err
		}
		if u.Minor != nil && *u.Minor {
			out = append(out, u)
		}
	}
	slices.SortFunc(out, func(a, b accounts.User) int { return strings.Compare(a.FullName, b.FullName) })
	return out, nil
}

func (m *Module) listConsent(w http.ResponseWriter, r *http.Request) error {
	c, err := m.consentManager(r, msgSeeConsent)
	if err != nil {
		return err
	}
	minors, err := m.minors(r, c)
	if err != nil {
		return err
	}
	out := []MemberConsent{}
	for _, u := range minors {
		mc, err := InClassroom(r.Context(), m.db, u, c.ID)
		if err != nil {
			return err
		}
		out = append(out, mc)
	}
	httpx.WriteJSON(w, http.StatusOK, out)
	return nil
}

func (m *Module) recordPaper(w http.ResponseWriter, r *http.Request) error {
	c, err := m.consentManager(r, msgRecord)
	if err != nil {
		return err
	}
	var in PaperInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	if err := httpx.CheckFields(CheckPaper(in, m.now().UTC())); err != nil {
		return err
	}
	minors, err := m.minors(r, c)
	if err != nil {
		return err
	}
	i := slices.IndexFunc(minors, func(u accounts.User) bool { return u.ID.String() == r.PathValue("userId") })
	if i < 0 {
		return httpx.NotFound(msgNoMinor)
	}
	by, _ := accounts.CurrentUser(r.Context())
	err = RecordPaper(r.Context(), m.db, m.now(), c, minors[i].ID, by.ID, in)
	if errors.Is(err, ErrNotPublished) {
		return httpx.FieldError(httpx.CodeInvalidInput, "version", msgNotPublished)
	}
	if err != nil {
		return err
	}
	out, err := InClassroom(r.Context(), m.db, minors[i], c.ID)
	if err != nil {
		return err
	}
	httpx.WriteJSON(w, http.StatusOK, out)
	return nil
}

// Minor is a minor a sheet can be printed for.
type Minor struct {
	UserID   uuid.UUID `json:"userId"`
	FullName string    `json:"fullName"`
}

// Sheet is the front end's ConsentSheet, with the consent text's version,
// which is printed on it and named when it is recorded (the contract's
// addendum).
type Sheet struct {
	ClassroomName   string                    `json:"classroomName"`
	InstitutionName string                    `json:"institutionName"`
	Version         int                       `json:"version"`
	Content         classrooms.ConsentContent `json:"content"`
	Minors          []Minor                   `json:"minors"`
}

func (m *Module) sheet(w http.ResponseWriter, r *http.Request) error {
	c, err := m.consentManager(r, msgPrint)
	if err != nil {
		return err
	}
	decimals, err := Decimals(r.Context(), m.db)
	if err != nil {
		return err
	}
	version, text, err := classrooms.CurrentConsent(r.Context(), m.db, r.URL.Query().Get("language"),
		classrooms.ConsentDetails{Classroom: c.Name, Institution: c.InstitutionName, Decimals: decimals})
	if err != nil {
		return err
	}
	minors, err := m.minors(r, c)
	if err != nil {
		return err
	}
	out := Sheet{ClassroomName: c.Name, InstitutionName: c.InstitutionName, Version: version, Content: text, Minors: []Minor{}}
	for _, u := range minors {
		out.Minors = append(out.Minors, Minor{UserID: u.ID, FullName: u.FullName})
	}
	httpx.WriteJSON(w, http.StatusOK, out)
	return nil
}
