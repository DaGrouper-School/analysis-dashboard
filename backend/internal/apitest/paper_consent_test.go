package apitest_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/apitest"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/consent"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/labs"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/settings"
)

// TestPaperConsent: a classroom's head and facilitators see its minors'
// consent, print the sheet with its consent text version, and record a
// signed one, naming who checked it; it counts in that classroom only, in
// this service and in SAM, where it is held as the facilitator, scoped to
// the classroom; a guardian's later decision by link holds there over the
// sheet, a second withdrawal included, and over a sheet signed before it
// and recorded after; a sheet dated in the future or naming an unpublished
// version is refused; anyone else is refused.
func TestPaperConsent(t *testing.T) {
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
	if _, err := classrooms.SeedConsent(ctx, e.Pool, now); err != nil {
		t.Fatal(err)
	}
	call := func(p *profile, method, path string, body, out any) (int, refusal) {
		t.Helper()
		raw := ""
		if body != nil {
			b, _ := json.Marshal(body)
			raw = string(b)
		}
		client := e.NewClient()
		if p != nil {
			client = p.client
		}
		res, got := e.DoWith(t, client, method, "/api"+path, raw)
		var no refusal
		if res.StatusCode >= 400 {
			_ = json.Unmarshal([]byte(got), &no)
		} else if out != nil {
			if err := json.Unmarshal([]byte(got), out); err != nil {
				t.Fatalf("%s %s: %s", method, path, got)
			}
		}
		return res.StatusCode, no
	}
	linkFor := func(address string) string {
		t.Helper()
		sent := e.Email.Sent()
		for i := len(sent) - 1; i >= 0; i-- {
			if _, after, ok := strings.Cut(sent[i].Text, apitest.FrontEnd+"/consent/"); ok && sent[i].To == address {
				token, _, _ := strings.Cut(after, "\n")
				return token
			}
		}
		t.Fatalf("no consent link emailed to %s", address)
		return ""
	}

	// Two classrooms with the same head, a facilitator in the first, and a
	// community scientist under 18 in both.
	a := admin(t, e)
	head := signedIn(t, e, apitest.Person{Sub: "g-hana", Email: "hana@trinity.example", Name: "Hana Bekele"})
	facilitator := signedIn(t, e, apitest.Person{Sub: "g-abel", Email: "abel@trinity.example", Name: "Abel Mengistu"})
	minor := signedIn(t, e, apitest.Person{Sub: "g-sara", Email: "sara@trinity.example", Name: "Sara Tadesse"})
	for _, p := range []*profile{head, facilitator} {
		if _, err := accounts.SetMinor(ctx, e.Pool, now, uuid.MustParse(p.id), false); err != nil {
			t.Fatal(err)
		}
	}
	type setup struct {
		id  string
		lab labs.Lab
	}
	classroom := func(name string) setup {
		t.Helper()
		var c classrooms.Summary
		call(a, "POST", "/classrooms", map[string]any{"name": name, "institutionName": "Trinity School", "headEmail": "hana@trinity.example"}, &c)
		call(head, "POST", "/invitations/by-token/"+tokenFor(t, e, "hana@trinity.example")+"/accept", nil, nil)
		call(head, "POST", "/classrooms/"+c.ID+"/invitations", map[string]any{"emails": []string{"sara@trinity.example"}, "role": "community_scientist"}, nil)
		if status, _ := call(minor, "POST", "/invitations/by-token/"+tokenFor(t, e, "sara@trinity.example")+"/accept", nil, nil); status != 200 {
			t.Fatalf("the minor joins %s: %d", name, status)
		}
		s := setup{id: c.ID}
		if status, no := call(head, "POST", "/classrooms/"+c.ID+"/labs", map[string]any{"name": name + " garden", "placeName": "Trinity School", "country": "Ethiopia",
			"location": map[string]any{"lat": 9.03, "lng": 38.74}, "siteProfile": map[string]any{"setting": "urban", "description": "A garden behind the school.",
				"researchQuestions": []string{"How much rain falls?"}}}, &s.lab); status != 201 && status != 200 {
			t.Fatalf("the lab of %s: %d %+v", name, status, no)
		}
		return s
	}
	first, second := classroom("Trinity Weather"), classroom("Trinity Rain")
	call(head, "POST", "/classrooms/"+first.id+"/invitations", map[string]any{"emails": []string{"abel@trinity.example"}, "role": "facilitator"}, nil)
	call(facilitator, "POST", "/invitations/by-token/"+tokenFor(t, e, "abel@trinity.example")+"/accept", nil, nil)
	// The minor asks a guardian by link: a minor whose consent is pending.
	if status, no := call(minor, "POST", "/me/guardian-consent", map[string]any{"guardianName": "Almaz Tadesse", "guardianContact": "almaz@home.example"}, nil); status != 200 {
		t.Fatalf("asking a guardian: %d %+v", status, no)
	}
	deliver(t, e, "")

	sighting := func(s setup) (int, refusal) {
		t.Helper()
		return call(minor, "POST", "/labs/"+s.lab.ID.String()+"/observations", map[string]any{"credit": false, "templateId": "species_sighting",
			"labId": s.lab.ID, "deviceId": nil, "observedAt": time.Now().Add(-time.Hour).UTC().Format(time.RFC3339),
			"values": map[string]any{"species_name": "Ibis", "species_count": 2}, "location": nil}, nil)
	}
	if status, no := sighting(first); status != 403 {
		t.Fatalf("a minor without consent: %d %+v (lab %+v)", status, no, first.lab)
	}

	var list []consent.MemberConsent
	if status, no := call(facilitator, "GET", "/classrooms/"+first.id+"/consent", nil, &list); status != 200 || len(list) != 1 ||
		list[0].FullName != "Sara Tadesse" || list[0].Status != "pending" || list[0].Method == nil || *list[0].Method != "link" {
		t.Fatalf("the facilitator's list: %d %+v %+v", status, list, no)
	}
	var sheet consent.Sheet
	if status, _ := call(facilitator, "GET", "/classrooms/"+first.id+"/consent-sheet", nil, &sheet); status != 200 || sheet.Version < 1 ||
		len(sheet.Minors) != 1 || sheet.ClassroomName != "Trinity Weather" || strings.Contains(sheet.Content.Intro, "{classroom}") {
		t.Fatalf("the sheet: %d %+v", status, sheet)
	}

	path := "/classrooms/" + first.id + "/consent/" + list[0].UserID.String()
	today := time.Now().UTC().Format(time.DateOnly)
	for name, c := range map[string]struct {
		body  map[string]any
		field string
	}{
		"a day in the future": {map[string]any{"give": true, "guardianName": "Almaz Tadesse", "signedOn": time.Now().AddDate(0, 0, 2).Format(time.DateOnly)}, "signedOn"},
		"no guardian":         {map[string]any{"give": true, "guardianName": " ", "signedOn": today}, "guardianName"},
		"an unpublished text": {map[string]any{"give": true, "guardianName": "Almaz Tadesse", "signedOn": today, "version": 99}, "version"},
	} {
		if status, no := call(facilitator, "PUT", path, c.body, nil); status != 400 || no.Fields[c.field] == "" {
			t.Errorf("%s: %d %+v", name, status, no)
		}
	}
	if status, _ := call(minor, "GET", "/classrooms/"+first.id+"/consent", nil, nil); status != 403 {
		t.Errorf("the minor reading the list: %d", status)
	}
	if status, _ := call(facilitator, "GET", "/classrooms/"+second.id+"/consent", nil, nil); status != 404 {
		t.Errorf("a facilitator of another classroom: %d", status)
	}

	var recorded consent.MemberConsent
	if status, no := call(facilitator, "PUT", path, map[string]any{"give": true, "guardianName": " Almaz Tadesse ", "signedOn": today, "version": sheet.Version}, &recorded); status != 200 ||
		recorded.Status != "given" || recorded.Method == nil || *recorded.Method != "paper" || recorded.RecordedByName == nil || *recorded.RecordedByName != "Abel Mengistu" ||
		recorded.SignedOn == nil || *recorded.SignedOn != today || recorded.GuardianName == nil || *recorded.GuardianName != "Almaz Tadesse" {
		t.Fatalf("recording the sheet: %d %+v %+v", status, recorded, no)
	}
	var version int
	if err := e.Pool.QueryRow(ctx, `SELECT text_version FROM consent_records WHERE method = 'paper'`).Scan(&version); err != nil || version != sheet.Version {
		t.Errorf("the version kept: %d, %v", version, err)
	}
	deliver(t, e, "consent:")

	// SAM holds the consent in the first classroom only: the minor records
	// there, which SAM accepts, and not in the second.
	if status, no := sighting(first); status != 200 {
		t.Errorf("the minor in the classroom of the sheet: %d %+v", status, no)
	}
	if status, _ := sighting(second); status != 403 {
		t.Errorf("the minor in another classroom: %d", status)
	}
	var theirs []consent.MemberConsent
	if call(head, "GET", "/classrooms/"+second.id+"/consent", nil, &theirs); len(theirs) != 1 || theirs[0].Status != "pending" {
		t.Errorf("the other classroom's list: %+v", theirs)
	}

	// The guardian withdraws by link later: it holds in the first
	// classroom over the sheet.
	var req struct {
		Version int `json:"version"`
	}
	token := linkFor("almaz@home.example")
	call(nil, "GET", "/consent/"+token, nil, &req)
	if status, no := call(nil, "POST", "/consent/"+token, map[string]any{"give": false, "version": req.Version}, nil); status != 200 {
		t.Fatalf("withdrawing by link: %d %+v", status, no)
	}
	deliver(t, e, "consent:")
	if status, _ := sighting(first); status != 403 {
		t.Errorf("the minor after the guardian withdrew: %d", status)
	}
	if call(facilitator, "GET", "/classrooms/"+first.id+"/consent", nil, &list); len(list) != 1 || list[0].Status != "withdrawn" || *list[0].Method != "link" {
		t.Errorf("the list after the guardian withdrew: %+v", list)
	}

	// A sheet signed before that and recorded after it changes nothing, here
	// or in SAM.
	yesterday := time.Now().UTC().AddDate(0, 0, -1).Format(time.DateOnly)
	for _, day := range []string{yesterday, today} {
		if status, no := call(facilitator, "PUT", path, map[string]any{"give": true, "guardianName": "Almaz Tadesse", "signedOn": day}, &recorded); status != 200 ||
			recorded.Status != "withdrawn" || *recorded.Method != "link" {
			t.Errorf("a sheet signed %s, after the guardian withdrew: %d %+v %+v", day, status, recorded, no)
		}
	}
	deliver(t, e, "consent:")
	if status, _ := sighting(first); status != 403 {
		t.Errorf("the minor after a sheet from before the withdrawal: %d", status)
	}

	// A sheet signed on a later day gives consent in its classroom again; the
	// guardian sees it given, and withdrawing by the same link ends it.
	if _, err := e.Pool.Exec(ctx, `UPDATE consent_records SET decided_at = decided_at - interval '1 day'`); err != nil {
		t.Fatal(err)
	}
	if status, no := call(facilitator, "PUT", path, map[string]any{"give": true, "guardianName": "Almaz Tadesse", "signedOn": today}, nil); status != 200 {
		t.Fatalf("a sheet signed after the link: %d %+v", status, no)
	}
	deliver(t, e, "consent:")
	if status, no := sighting(first); status != 200 {
		t.Errorf("the minor after the second sheet: %d %+v", status, no)
	}
	var page struct {
		Status    accounts.Consent `json:"status"`
		DecidedAt *time.Time       `json:"decidedAt"`
		Version   int              `json:"version"`
	}
	if call(nil, "GET", "/consent/"+token, nil, &page); page.Status != "given" || page.DecidedAt == nil {
		t.Errorf("the guardian's page after the second sheet: %+v", page)
	}
	records := func() (n int) {
		t.Helper()
		if err := e.Pool.QueryRow(ctx, `SELECT count(*) FROM consent_records`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	before := records()
	for range 2 { // the second changes nothing and records nothing
		if status, no := call(nil, "POST", "/consent/"+token, map[string]any{"give": false, "version": page.Version}, &page); status != 200 || page.Status != "withdrawn" {
			t.Fatalf("withdrawing by link again: %d %+v %+v", status, page, no)
		}
	}
	if n := records() - before; n != 1 {
		t.Errorf("withdrawing twice recorded %d decisions", n)
	}
	deliver(t, e, "consent:")
	if status, _ := sighting(first); status != 403 {
		t.Errorf("the minor after the guardian withdrew again: %d", status)
	}
	if call(facilitator, "GET", "/classrooms/"+first.id+"/consent", nil, &list); len(list) != 1 || list[0].Status != "withdrawn" {
		t.Errorf("the list after the guardian withdrew again: %+v", list)
	}
}
