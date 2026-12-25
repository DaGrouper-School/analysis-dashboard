package apitest_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/dagrouper-school/sam/client"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/apitest"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/labs"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/samaccess"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/settings"
)

// cutUpload fails one of the requests that carry readings to SAM, once per
// call of cut.
type cutUpload struct {
	mu sync.Mutex
	// left counts the requests down to the one that fails; 0 for none.
	left int
	// arrives has that request reach SAM and loses only its answer.
	arrives bool
}

func (c *cutUpload) cut(request int, arrives bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.left, c.arrives = request, arrives
}

func (c *cutUpload) RoundTrip(r *http.Request) (*http.Response, error) {
	if r.Method != http.MethodPost || !strings.HasSuffix(r.URL.Path, "/readings") {
		return http.DefaultTransport.RoundTrip(r)
	}
	c.mu.Lock()
	fails, arrives := c.left == 1, c.arrives
	c.left = max(c.left-1, 0)
	c.mu.Unlock()
	if !fails {
		return http.DefaultTransport.RoundTrip(r)
	}
	if arrives {
		res, err := http.DefaultTransport.RoundTrip(r)
		if err != nil {
			return nil, err
		}
		_ = res.Body.Close()
	}
	return nil, errors.New("connection reset")
}

// TestAnUploadCutOffIsCompletedBySendingItAgain: an upload of three
// requests whose second never reaches SAM fails and keeps the first;
// sent again, with the second one's answer lost, it fails and SAM keeps
// both; sent once more it completes, and every reading is stored once.
func TestAnUploadCutOffIsCompletedBySendingItAgain(t *testing.T) {
	t.Parallel()
	line := &cutUpload{}
	e := apitest.NewWith(t, apitest.Options{SAMTransport: line})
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
		if res.StatusCode < 400 && out != nil {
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
	if status := call(head, "POST", "/labs/"+lab.ID.String()+"/devices", map[string]any{"name": "Roof station", "type": "sen0658", "identifier": "roof-01"}, &station); status != 200 {
		t.Fatalf("a device: %d", status)
	}
	deliver(t, e, "")
	stored, err := labs.Get(ctx, e.Pool, lab.ID)
	if err != nil {
		t.Fatal(err)
	}

	as, err := e.Access.User(samaccess.Person{ParticipantID: head.pid, Registered: true})
	if err != nil {
		t.Fatal(err)
	}
	// held is how many values SAM holds and how many records of what it
	// took this service keeps.
	held := func() (values, relayed int) {
		t.Helper()
		page := client.PageQuery{Limit: 200}
		for {
			got, err := as.Observations(ctx, client.ObservationQuery{SpaceID: *stored.SpaceID}, page)
			if err != nil {
				t.Fatal(err)
			}
			values += len(got.Items)
			if page.Cursor = got.NextCursor; page.Cursor == "" {
				break
			}
		}
		if err := e.Pool.QueryRow(ctx, `SELECT count(*) FROM relayed_records`).Scan(&relayed); err != nil {
			t.Fatal(err)
		}
		return values, relayed
	}

	const size = 2*labs.SAMBatch + 50
	at := now.Add(-time.Hour).UTC().Truncate(time.Second)
	readings := make([]map[string]any, size)
	for i := range readings {
		readings[i] = map[string]any{"observedAt": at.Add(-time.Duration(i) * time.Minute).Format(time.RFC3339),
			"values": map[string]any{"air_temperature": 18.5}, "location": nil}
	}
	path, upload := "/devices/"+station.ID.String()+"/readings", map[string]any{"readings": readings, "credit": false}

	line.cut(2, false)
	if status := call(head, "POST", path, upload, nil); status != http.StatusInternalServerError {
		t.Fatalf("the second request never reached SAM: %d", status)
	}
	if values, relayed := held(); values != labs.SAMBatch || relayed != labs.SAMBatch {
		t.Fatalf("after the first request: %d values in SAM, %d relayed records", values, relayed)
	}

	line.cut(2, true)
	if status := call(head, "POST", path, upload, nil); status != http.StatusInternalServerError {
		t.Fatalf("the second request's answer was lost: %d", status)
	}
	if values, relayed := held(); values != 2*labs.SAMBatch || relayed != labs.SAMBatch {
		t.Fatalf("after the lost answer: %d values in SAM, %d relayed records", values, relayed)
	}

	var sent []labs.Reading
	if status := call(head, "POST", path, upload, &sent); status != http.StatusOK || len(sent) != size {
		t.Fatalf("sent again: %d, %d readings", status, len(sent))
	}
	ids := map[uuid.UUID]bool{}
	for _, r := range sent {
		ids[r.ID] = true
	}
	if values, relayed := held(); len(ids) != size || values != size || relayed != size {
		t.Errorf("%d readings sent: %d IDs, %d values in SAM, %d relayed records", size, len(ids), values, relayed)
	}
}
