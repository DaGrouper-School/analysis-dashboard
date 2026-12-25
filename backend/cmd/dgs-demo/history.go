package main

import (
	"hash/fnv"
	"math"
	"strconv"
	"time"
)

// History is drawn from each station's climate: smooth through the day
// and the season, with a little noise that is the same on every run for
// the same device and moment, so a run that stops part way sends the same
// values again.

// pastHours are the hours (UTC) of a past day's readings.
var pastHours = []int{6, 12, 18}

// noise is a number from 0 to 1, fixed for key and moment.
func noise(key string, at time.Time, salt string) float64 {
	h := fnv.New64a()
	_, _ = h.Write([]byte(key + "|" + salt + "|" + strconv.FormatInt(at.Unix(), 10)))
	return float64(h.Sum64()%1_000_000) / 1_000_000
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }

// StationTimes are when a station read, oldest first: three readings a
// day over the days before newest, and every hour of the last day.
func StationTimes(newest time.Time, days int) []time.Time {
	newest = newest.UTC().Truncate(time.Hour)
	lastDay := newest.Add(-24 * time.Hour)
	var out []time.Time
	start := time.Date(newest.Year(), newest.Month(), newest.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, -days)
	for d := start; d.Before(lastDay); d = d.AddDate(0, 0, 1) {
		for _, h := range pastHours {
			if t := d.Add(time.Duration(h) * time.Hour); !t.After(lastDay) {
				out = append(out, t)
			}
		}
	}
	for t := lastDay.Add(time.Hour); !t.After(newest); t = t.Add(time.Hour) {
		out = append(out, t)
	}
	return out
}

// StationValues are what a station sent at t: warmest mid-afternoon, a
// little cooler and damper further back in the season.
func StationValues(key string, c Climate, t time.Time, newest time.Time) map[string]any {
	season := newest.Sub(t).Hours() / 24 / 91 // 0 now, 1 a season ago
	local := float64(t.Hour()) + 3            // near enough for the shape of a day
	day := math.Cos((local - 15) / 24 * 2 * math.Pi)
	n := func(salt string) float64 { return noise(key, t, salt)*2 - 1 }
	temp := c.Temperature - 1.5*season + c.DaySwing*day + 0.8*n("t")
	return map[string]any{
		"air_temperature":   round1(temp),
		"relative_humidity": round1(math.Max(5, math.Min(100, c.Humidity+6*season-10*day+4*n("h")))),
		"wind_avg":          round1(math.Max(0, c.Wind+1.5*day+n("w"))),
		"wind_direction":    math.Round(math.Mod(90+40*n("d")+360, 360)),
		"station_pressure":  round1(c.Pressure + 2*n("p")),
		"pm2_5":             round1(math.Max(1, c.Particles+6*n("pm"))),
	}
}

// GaugeDays are the days a gauge was read, oldest first, at 07:00 UTC:
// every day before newest's, but for a few missed ones.
func GaugeDays(key string, newest time.Time, days int) []time.Time {
	today := time.Date(newest.Year(), newest.Month(), newest.Day(), 7, 0, 0, 0, time.UTC)
	var out []time.Time
	for d := days; d >= 0; d-- {
		t := today.AddDate(0, 0, -d)
		if t.After(newest) {
			continue
		}
		if d > 2 && noise(key, t, "missed") < 0.06 {
			continue
		}
		out = append(out, t)
	}
	return out
}

// GaugeRain is the rain a gauge held on the day read at t: none on most
// dry days.
func GaugeRain(key string, c Climate, t time.Time) float64 {
	if noise(key, t, "wet") >= c.WetChance {
		return 0
	}
	return round1(0.5 + c.Rain*math.Pow(noise(key, t, "amount"), 2))
}
