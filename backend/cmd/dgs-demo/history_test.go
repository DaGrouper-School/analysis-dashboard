package main

import (
	"maps"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
)

func TestStationTimes(t *testing.T) {
	t.Parallel()
	newest := time.Date(2026, 11, 26, 10, 40, 0, 0, time.UTC)
	got := StationTimes(newest, 2)
	if !slices.IsSortedFunc(got, func(a, b time.Time) int { return a.Compare(b) }) {
		t.Fatal("not oldest first")
	}
	if last := got[len(got)-1]; !last.Equal(newest.Truncate(time.Hour)) {
		t.Errorf("the newest: %v", last)
	}
	hourly := 0
	for _, x := range got {
		if x.After(newest.Add(-24 * time.Hour)) {
			hourly++
		}
	}
	// Two days back: 06, 12 and 18 on the 24th, 06 on the 25th, then every hour.
	if hourly != 24 || len(got) != 24+4 {
		t.Errorf("%d readings, %d in the last day", len(got), hourly)
	}
	seen := map[time.Time]bool{}
	for _, x := range got {
		if seen[x] {
			t.Fatalf("%v twice", x)
		}
		seen[x] = true
	}
}

func TestValuesAreFixedAndInRange(t *testing.T) {
	t.Parallel()
	newest := time.Date(2026, 11, 26, 10, 0, 0, 0, time.UTC)
	c := Classrooms[0].Climate
	for _, at := range StationTimes(newest, 91) {
		v := StationValues("s", c, at, newest)
		if !maps.Equal(v, StationValues("s", c, at, newest)) {
			t.Fatal("values differ between runs")
		}
		rh, wind, dir := v["relative_humidity"].(float64), v["wind_avg"].(float64), v["wind_direction"].(float64)
		if rh < 0 || rh > 100 || wind < 0 || dir < 0 || dir >= 360 {
			t.Fatalf("out of range at %v: %v", at, v)
		}
	}
	wet := 0
	gauge := GaugeDays("g", newest, 91)
	for _, at := range gauge {
		if r := GaugeRain("g", c, at); r < 0 || r > 500 {
			t.Fatalf("rain %v", r)
		} else if r > 0 {
			wet++
		}
	}
	if wet == 0 || wet == len(gauge) || len(gauge) < 80 || len(gauge) > 92 {
		t.Errorf("%d gauge days, %d wet", len(gauge), wet)
	}
}

func TestSeedIsConsistent(t *testing.T) {
	t.Parallel()
	subs := map[string]bool{}
	phones := map[string]bool{}
	for _, p := range People {
		subs[p.Sub] = true
		if p.New {
			continue
		}
		if accounts.NormalizePhone(p.Phone) != p.Phone || phones[p.Phone] {
			t.Errorf("%s: phone %q is not a number of its own in E.164 form", p.Sub, p.Phone)
		}
		phones[p.Phone] = true
		if a := p.Home; a.Street == "" || a.City == "" || a.State == "" || a.Zip == "" || a.Country == "" {
			t.Errorf("%s: an address without every part: %+v", p.Sub, a)
		}
	}
	for _, c := range Classrooms {
		if !subs[c.Head] {
			t.Errorf("%s: no head %s", c.Key, c.Head)
		}
		for _, m := range c.Members {
			if !subs[m.Sub] {
				t.Errorf("%s: no member %s", c.Key, m.Sub)
			}
		}
		for _, sh := range c.Sheets {
			if !subs[sh.Minor] || !subs[sh.By] {
				t.Errorf("%s: a sheet for %s by %s", c.Key, sh.Minor, sh.By)
			}
		}
		for _, l := range c.Labs {
			for _, d := range l.Devices {
				if d.Reader != "" && !subs[d.Reader] {
					t.Errorf("%s: no reader %s", d.Key, d.Reader)
				}
			}
		}
	}
	keys := map[string]bool{}
	for _, c := range Classrooms {
		keys[c.Key] = true
	}
	ids := map[string]bool{}
	for _, b := range Badges {
		if ids[b.ID] || (b.Kind == "classroom") != keys[b.Classroom] || (b.RequiredByClassroom && b.Kind != "classroom") {
			t.Errorf("badge %s: named twice, or its classroom %q does not fit its kind %s", b.ID, b.Classroom, b.Kind)
		}
		ids[b.ID] = true
	}
	for sub, earned := range Earned {
		if !subs[sub] {
			t.Errorf("badges for no one: %s", sub)
		}
		for badge := range earned {
			if !ids[badge] {
				t.Errorf("%s earned no badge %s", sub, badge)
			}
		}
	}
}

func TestRefusesOutsideDevelopment(t *testing.T) {
	for _, env := range []string{"staging", "production", ""} {
		t.Setenv("DGS_ENV", env)
		t.Setenv("DGS_DATABASE_URL", "postgres://nowhere.invalid/dgs")
		if err := run(t.Context()); err == nil || !strings.Contains(err.Error(), "development or test") {
			t.Errorf("DGS_ENV=%q: %v", env, err)
		}
	}
}
