package labs

import (
	"math"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/settings"
)

func TestCheckReading(t *testing.T) {
	t.Parallel()
	good := ReadingInput{ObservedAt: "2026-11-26T09:00:00Z", Values: map[string]any{"air_temperature": 21.5}, Location: &Point{Lat: 9.03, Lng: 38.74}}
	if f := CheckReading(good); len(f) != 0 {
		t.Errorf("good: %v", f)
	}
	f := CheckReading(ReadingInput{ObservedAt: "yesterday", Location: &Point{Lat: 91, Lng: math.NaN()}})
	if f["observedAt"] != "Enter when it was measured." || f["values"] != "A reading needs at least one value." ||
		f["location"] != "Enter a valid latitude and longitude, or leave both blank." {
		t.Errorf("bad: %v", f)
	}
}

func TestCheckFuture(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 11, 26, 9, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		ahead  time.Duration
		action string
		want   string
	}{
		{time.Minute, settings.FutureRefuse, ""},
		{10 * time.Minute, settings.FutureFlag, ""},
		{10 * time.Minute, settings.FutureRefuse, "It is dated in the future."},
		{25 * time.Hour, settings.FutureFlag, "It is dated more than a day ahead."},
		{-48 * time.Hour, settings.FutureRefuse, ""},
	} {
		if got := CheckFuture(now.Add(c.ahead), now, c.action); got != c.want {
			t.Errorf("%v ahead, %s: %q", c.ahead, c.action, got)
		}
	}
}

func TestContributionBlock(t *testing.T) {
	t.Parallel()
	yes, no := true, false
	given, pending, withdrawn := accounts.ConsentGiven, accounts.ConsentPending, accounts.ConsentWithdrawn
	for _, c := range []struct {
		u    accounts.User
		in   *accounts.Consent
		want string
	}{
		{accounts.User{Minor: &no}, nil, ""},
		{accounts.User{}, nil, ""},
		{accounts.User{Minor: &yes}, &given, ""},
		{accounts.User{Minor: &yes}, &pending, msgNoConsent},
		{accounts.User{Minor: &yes}, nil, msgNoConsent},
		{accounts.User{Minor: &yes}, &withdrawn, msgWithdrawn},
		// The classroom's consent decides, whatever the account holds.
		{accounts.User{Minor: &yes, Consent: &given}, &withdrawn, msgWithdrawn},
	} {
		if got := ContributionBlock(c.u, c.in); got != c.want {
			t.Errorf("%+v in %v: %q", c.u, c.in, got)
		}
	}
}

func TestRoundAndSeq(t *testing.T) {
	t.Parallel()
	if p := Round(Point{Lat: 9.03456, Lng: -38.74521}, 2); p.Lat != 9.03 || p.Lng != -38.75 {
		t.Errorf("rounded: %+v", p)
	}
	at := time.Date(2026, 11, 26, 9, 0, 0, 123e6, time.UTC)
	if Seq(at) != at.UnixMilli() || Seq(at) != Seq(at.In(time.FixedZone("EAT", 3*3600))) {
		t.Error("a reading's sequence number is its time in milliseconds")
	}
}

func TestEntryID(t *testing.T) {
	t.Parallel()
	u, lab := uuid.New(), uuid.New()
	at := time.Date(2026, 11, 26, 9, 0, 0, 0, time.UTC)
	a := EntryID(u, "rain_gauge_reading", lab, nil, at)
	if a != EntryID(u, "rain_gauge_reading", lab, nil, at.In(time.FixedZone("EAT", 3*3600))) {
		t.Error("the same entry has another ID")
	}
	d := uuid.New()
	if a == EntryID(u, "rain_gauge_reading", lab, &d, at) || a == EntryID(uuid.New(), "rain_gauge_reading", lab, nil, at) || a == EntryID(u, "rain_gauge_reading", lab, nil, at.Add(time.Second)) {
		t.Error("another entry has the same ID")
	}
}

// TestBatches: an upload goes to SAM oldest first, at most SAMBatch a
// request, every reading once.
func TestBatches(t *testing.T) {
	t.Parallel()
	start := time.Date(2026, 11, 26, 0, 0, 0, 0, time.UTC)
	list := make([]prepared, 250)
	for i := range list {
		// Newest first, as a device sending its backlog might.
		list[i].answer.ObservedAt = start.Add(time.Duration(len(list)-i) * time.Minute)
	}
	got := batches(list, SAMBatch)
	if len(got) != 3 || len(got[0]) != 100 || len(got[1]) != 100 || len(got[2]) != 50 {
		t.Fatalf("sizes: %d batches", len(got))
	}
	seen := map[int]bool{}
	var last time.Time
	for _, b := range got {
		for _, i := range b {
			at := list[i].answer.ObservedAt
			if seen[i] || at.Before(last) {
				t.Fatalf("reading %d sent twice or out of order", i)
			}
			seen[i], last = true, at
		}
	}
	if len(seen) != len(list) {
		t.Errorf("%d of %d sent", len(seen), len(list))
	}
	if b := batches(list[:1], SAMBatch); len(b) != 1 || len(b[0]) != 1 {
		t.Errorf("one reading: %v", b)
	}
}
