package apitest_test

import (
	"context"
	"encoding/json"
	"strconv"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/apitest"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/badges"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/publicsite"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/settings"
)

// TestBadges: a person's profile lists the badges they earned and the ones
// still to earn that apply to them, in registry order; a badge earned in
// another classroom stays theirs. Their public page shows only what they
// earned.
func TestBadges(t *testing.T) {
	t.Parallel()
	e := apitest.New(t)
	ctx := context.Background()
	now := time.Now()
	if _, err := settings.SeedSettings(ctx, e.Pool, now); err != nil {
		t.Fatal(err)
	}
	if _, err := classrooms.SeedLists(ctx, e.Pool, now); err != nil {
		t.Fatal(err)
	}
	call := func(p *profile, path string, out any) int {
		t.Helper()
		client := e.NewClient()
		if p != nil {
			client = p.client
		}
		res, got := e.DoWith(t, client, "GET", "/api"+path, "")
		if res.StatusCode == 200 {
			if err := json.Unmarshal([]byte(got), out); err != nil {
				t.Fatalf("%s: %s", path, got)
			}
		}
		return res.StatusCode
	}
	a := admin(t, e)
	head := signedIn(t, e, apitest.Person{Sub: "g-hana", Email: "hana@trinity.example", Name: "Hana Bekele"})
	if _, err := accounts.SetMinor(ctx, e.Pool, now, uuid.MustParse(head.id), false); err != nil {
		t.Fatal(err)
	}
	if status, _, no := head.call("PUT", "/api/me/public-profile", map[string]any{"show": true}); status != 200 {
		t.Fatalf("a public profile: %d %+v", status, no)
	}
	classroom := func(name, headEmail string) uuid.UUID {
		t.Helper()
		var c classrooms.Summary
		body, _ := json.Marshal(map[string]any{"name": name, "institutionName": name, "headEmail": headEmail})
		res, got := e.DoWith(t, a.client, "POST", "/api/classrooms", string(body))
		if res.StatusCode != 200 || json.Unmarshal([]byte(got), &c) != nil {
			t.Fatalf("%s: %d %s", name, res.StatusCode, got)
		}
		return uuid.MustParse(c.ID)
	}
	trinity := classroom("Trinity Weather", "hana@trinity.example")
	if status, _, no := head.call("POST", "/api/invitations/by-token/"+tokenFor(t, e, "hana@trinity.example")+"/accept", nil); status != 200 {
		t.Fatalf("the head joins: %d %+v", status, no)
	}
	bay := classroom("Bay Street", "marcus@bay.example")

	for _, d := range []badges.Definition{
		{ID: "science", Name: "Science foundations", Description: "Passed the Science theme.", Icon: "flask", Color: "#2f7ff0", Kind: badges.Required},
		{ID: "ocean", Name: "Ocean measurements", Description: "Bay Street's ocean module.", Icon: "waves", Color: "#00bdff", Kind: badges.Classroom, ClassroomID: &bay},
		{ID: "soil", Name: "Highland soils", Description: "Trinity's soil module.", Icon: "soil", Color: "#a0612a", Kind: badges.Classroom, ClassroomID: &trinity, RequiredByClassroom: true},
		{ID: "measurements", Name: "Measurements", Description: "Passed the Measurements theme.", Icon: "gauge", Color: "#3cc04b", Kind: badges.Required},
		{ID: "mentor", Name: "Mentor", Description: "Ran 10 competence checks.", Icon: "users", Color: "#7a5af5", Kind: badges.Achievement},
	} {
		if err := badges.Define(ctx, e.Pool, d); err != nil {
			t.Fatal(err)
		}
	}
	if err := badges.Define(ctx, e.Pool, badges.Definition{ID: "odd", Kind: badges.Required, ClassroomID: &bay}); err != badges.ErrInvalid {
		t.Errorf("a platform badge naming a classroom: %v", err)
	}
	earned := now.Add(-24 * time.Hour).UTC().Truncate(time.Second)
	for _, id := range []string{"science", "ocean"} {
		if err := badges.Award(ctx, e.Pool, uuid.MustParse(head.id), id, earned); err != nil {
			t.Fatal(err)
		}
	}
	// Awarded again: it keeps its first time.
	if err := badges.Award(ctx, e.Pool, uuid.MustParse(head.id), "science", now); err != nil {
		t.Fatal(err)
	}

	var mine []badges.ProfileBadge
	if status := call(head, "/me/badges", &mine); status != 200 || len(mine) != 5 {
		t.Fatalf("their badges: %d %+v", status, mine)
	}
	for i, want := range []struct {
		id        string
		earned    bool
		classroom string
	}{{"science", true, ""}, {"ocean", true, "Bay Street"}, {"soil", false, "Trinity Weather"}, {"measurements", false, ""}, {"mentor", false, ""}} {
		b := mine[i]
		if b.ID != want.id || (b.EarnedAt != nil) != want.earned || (b.ClassroomName == nil) != (want.classroom == "") ||
			(b.ClassroomName != nil && *b.ClassroomName != want.classroom) {
			t.Errorf("badge %d: %+v, want %+v", i, b, want)
		}
	}
	if !mine[0].EarnedAt.Equal(earned) || !mine[2].RequiredByClassroom {
		t.Errorf("earned at %v; soil required %v", mine[0].EarnedAt, mine[2].RequiredByClassroom)
	}
	if status := call(nil, "/me/badges", &mine); status != 401 {
		t.Errorf("signed out: %d", status)
	}

	var page publicsite.ContributorPage
	if status := call(nil, "/public/contributors/"+strconv.FormatInt(head.pid, 10), &page); status != 200 ||
		len(page.Badges) != 2 || page.Badges[0].ID != "science" || page.Badges[1].ID != "ocean" {
		t.Errorf("their public page's badges: %d %+v", status, page.Badges)
	}
}
