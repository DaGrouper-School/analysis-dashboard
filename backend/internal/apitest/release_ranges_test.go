package apitest_test

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/dagrouper-school/sam/client"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/apitest"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/labs"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/settings"
)

// TestReleaseInRanges: a release reaching more older values than SAM
// publishes at once, here a reading in each of 1,001 hours, more than the
// 1,000 space-hours one publish marks, is published in ranges, one an
// attempt, so that consent withdrawn meanwhile reaches SAM before the
// rest; and every record through the cutoff reaches visitors.
func TestReleaseInRanges(t *testing.T) {
	t.Parallel()
	e := apitest.New(t)
	e.RunBackground()
	ctx := context.Background()
	now := time.Now()
	if _, err := settings.SeedSettings(ctx, e.Pool, now); err != nil {
		t.Fatal(err)
	}
	if _, err := classrooms.SeedLists(ctx, e.Pool, now); err != nil {
		t.Fatal(err)
	}
	call := func(p *profile, method, path string, body, out any) int {
		t.Helper()
		raw := ""
		if body != nil {
			b, _ := json.Marshal(body)
			raw = string(b)
		}
		res, got := e.DoWith(t, p.client, method, "/api"+path, raw)
		if res.StatusCode >= 400 {
			t.Fatalf("%s %s: %d %s", method, path, res.StatusCode, got)
		}
		if out != nil {
			if err := json.Unmarshal([]byte(got), out); err != nil {
				t.Fatalf("%s %s: %s", method, path, got)
			}
		}
		return res.StatusCode
	}
	a := admin(t, e)
	head := signedIn(t, e, apitest.Person{Sub: "g-selam", Email: "selam@bole.example", Name: "Selam Tesfaye"})
	if _, err := accounts.SetMinor(ctx, e.Pool, now, uuid.MustParse(head.id), false); err != nil {
		t.Fatal(err)
	}
	var c classrooms.Summary
	call(a, "POST", "/classrooms", map[string]any{"name": "Bole Weather", "institutionName": "Bole School", "headEmail": "selam@bole.example"}, &c)
	call(head, "POST", "/invitations/by-token/"+tokenFor(t, e, "selam@bole.example")+"/accept", nil, nil)
	var lab labs.Lab
	call(head, "POST", "/classrooms/"+c.ID+"/labs", map[string]any{"name": "Bole roof", "placeName": "Bole School", "country": "Ethiopia",
		"location": map[string]any{"lat": 8.99, "lng": 38.79}, "siteProfile": map[string]any{"setting": "urban", "description": "The school roof.",
			"researchQuestions": []string{"How warm does the roof get?"}}}, &lab)
	var station labs.DeviceView
	call(head, "POST", "/labs/"+lab.ID.String()+"/devices", map[string]any{"name": "Roof station", "type": "sen0658", "identifier": "roof-01"}, &station)
	child := signedIn(t, e, apitest.Person{Sub: "g-liya", Email: "liya@bole.example", Name: "Liya Haile"})
	minor := uuid.MustParse(child.id)
	if _, err := accounts.SetMinor(ctx, e.Pool, now, minor, true); err != nil {
		t.Fatal(err)
	}
	if _, err := accounts.SetConsent(ctx, e.Pool, now, minor, accounts.ConsentGiven); err != nil {
		t.Fatal(err)
	}
	deliver(t, e, "")
	stored, _ := classrooms.Get(ctx, e.Pool, uuid.MustParse(c.ID))
	space := *stored.SpaceID

	// A reading in each of 1,001 hours, all well before SAM's compression
	// window, sent 100 at a time, the most SAM takes at once.
	const hours = 1001
	oldest := now.Add(-6 * 24 * time.Hour).Add(-hours * time.Hour).UTC().Truncate(time.Hour)
	for start := 0; start < hours; start += 100 {
		var readings []map[string]any
		for i := start; i < min(start+100, hours); i++ {
			readings = append(readings, map[string]any{"observedAt": oldest.Add(time.Duration(i) * time.Hour).Format(time.RFC3339),
				"values": map[string]any{"air_temperature": 18.5}})
		}
		call(head, "POST", "/devices/"+station.ID.String()+"/readings", map[string]any{"credit": false, "readings": readings}, nil)
	}

	through := now.UTC().Truncate(time.Second)
	call(head, "POST", "/classrooms/"+c.ID+"/release", map[string]any{"through": through.Format(time.RFC3339)}, nil)
	// Read as the head: this service's own key reads no unpublished values.
	person, err := e.App.Actors().Person(ctx, uuid.MustParse(head.id))
	if err != nil {
		t.Fatal(err)
	}
	asHead, err := e.Access.User(person)
	if err != nil {
		t.Fatal(err)
	}
	unpublished := func() []client.ObservationRecord {
		t.Helper()
		page, err := asHead.Observations(ctx, client.ObservationQuery{SpaceID: space, Publication: "unpublished", To: &through,
			Sort: "observed_at", Order: "asc"}, client.PageQuery{Limit: 1})
		if err != nil {
			t.Fatal(err)
		}
		return page.Items
	}

	if rest := unpublished(); len(rest) != 1 || !rest[0].ObservedAt.Equal(oldest) {
		t.Fatalf("the oldest unpublished before the release: %+v", rest)
	}

	// One attempt publishes one range, the oldest, and leaves the release due.
	w := e.Worker()
	pass(t, w)
	if s, attempts := state(t, e, "release:"+c.ID); s != "pending" || attempts != 0 {
		t.Fatalf("after the first range: %s, %d failed attempts", s, attempts)
	}
	if rest := unpublished(); len(rest) != 1 || !rest[0].ObservedAt.After(oldest) {
		t.Fatalf("the oldest unpublished after the first range: %+v", rest)
	}

	// Consent withdrawn now does not wait for the rest.
	if _, err := accounts.SetConsent(ctx, e.Pool, e.Clock.Now(), minor, accounts.ConsentWithdrawn); err != nil {
		t.Fatal(err)
	}
	pass(t, w)
	if s, _ := state(t, e, "user:"+minor.String()); s != "done" {
		t.Fatalf("consent withdrawn during the release: %s", s)
	}

	deliver(t, e, "release:")
	if s, _ := state(t, e, "release:"+c.ID); s != "done" {
		t.Fatalf("the release: %q", s)
	}
	if rest := unpublished(); len(rest) != 0 {
		t.Fatalf("unpublished through the cutoff: %+v", rest)
	}
	first, err := e.Access.Anonymous().Observations(ctx, client.ObservationQuery{SpaceID: space, Sort: "observed_at", Order: "asc"}, client.PageQuery{Limit: 1})
	if err != nil || len(first.Items) != 1 || !first.Items[0].ObservedAt.Equal(oldest) {
		t.Fatalf("the oldest record visitors see: %+v %v", first.Items, err)
	}
	last, err := e.Access.Anonymous().Observations(ctx, client.ObservationQuery{SpaceID: space, Sort: "observed_at", Order: "desc"}, client.PageQuery{Limit: 1})
	if err != nil || len(last.Items) != 1 || !last.Items[0].ObservedAt.Equal(oldest.Add((hours-1)*time.Hour)) {
		t.Fatalf("the newest record visitors see: %+v %v", last.Items, err)
	}
}
