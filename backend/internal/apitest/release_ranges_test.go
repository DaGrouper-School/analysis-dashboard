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
// 1,000 space-hours one publish marks, is published in ranges, and every
// record through the cutoff reaches visitors.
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
	deliver(t, e, "")
	stored, _ := classrooms.Get(ctx, e.Pool, uuid.MustParse(c.ID))
	space := *stored.SpaceID

	// A reading in each of 1,001 hours, all well before SAM's compression
	// window, sent 500 at a time, the most SAM takes at once.
	const hours = 1001
	oldest := now.Add(-6 * 24 * time.Hour).Add(-hours * time.Hour).UTC().Truncate(time.Hour)
	for start := 0; start < hours; start += 500 {
		var readings []map[string]any
		for i := start; i < min(start+500, hours); i++ {
			readings = append(readings, map[string]any{"observedAt": oldest.Add(time.Duration(i) * time.Hour).Format(time.RFC3339),
				"values": map[string]any{"air_temperature": 18.5}})
		}
		call(head, "POST", "/devices/"+station.ID.String()+"/readings", map[string]any{"credit": false, "readings": readings}, nil)
	}

	through := now.UTC().Truncate(time.Second)
	call(head, "POST", "/classrooms/"+c.ID+"/release", map[string]any{"through": through.Format(time.RFC3339)}, nil)
	deliver(t, e, "release:")
	var state string
	if err := e.Pool.QueryRow(ctx, `SELECT state FROM sam_outbox WHERE entity = $1 ORDER BY version DESC LIMIT 1`, "release:"+c.ID).Scan(&state); err != nil ||
		state != "done" {
		t.Fatalf("the release: %q %v", state, err)
	}

	left, err := e.SAM.Service().Observations(ctx, client.ObservationQuery{SpaceID: space, Publication: "unpublished", To: &through}, client.PageQuery{Limit: 1})
	if err != nil || len(left.Items) != 0 {
		t.Fatalf("unpublished through the cutoff: %+v %v", left.Items, err)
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
