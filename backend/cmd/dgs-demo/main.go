// Command dgs-demo fills a development or test stack with made-up demo
// data: people, classrooms, labs and devices, a season of history sent to
// SAM through the backend as the people who recorded it, and releases.
// It drives the running backend's API in demo mode, as each person, so
// everything goes through the checks real use does. Running it again makes
// nothing twice and undoes nothing: what it made is kept in seed_history.
// The service's packages never import it.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/accounts"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/badges"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/settings"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, nil)))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		slog.Error("dgs-demo failed", "err", err)
		os.Exit(1)
	}
}

// run reads its settings from the environment: DGS_ENV (development or
// test only), DGS_DATABASE_URL and DGS_DEMO_API, the backend's API in demo
// mode.
func run(ctx context.Context) error {
	if env := os.Getenv("DGS_ENV"); env != "development" && env != "test" {
		return fmt.Errorf("dgs-demo runs only with DGS_ENV development or test, not %q: demo data never reaches a real deployment", env)
	}
	dbURL := os.Getenv("DGS_DATABASE_URL")
	if dbURL == "" {
		return errors.New("DGS_DATABASE_URL must be set: the backend's database")
	}
	api := strings.TrimRight(envOr("DGS_DEMO_API", "http://localhost:8090/api"), "/")
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	s := &seeder{db: pool, api: api, hist: history{q: pool, now: time.Now}, people: map[string]*session{}, emails: map[string]string{}, ids: map[string]uuid.UUID{}}
	return s.seed(ctx)
}

func envOr(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}

// seeder makes the demo data.
type seeder struct {
	db     *pgxpool.Pool
	api    string
	hist   history
	people map[string]*session
	// emails are each person's email as their account has it now, which
	// they may have changed since the seed made it.
	emails map[string]string
	// ids are each person's account ID.
	ids map[string]uuid.UUID
	// newest is the newest reading's time: fixed at the first run, so a
	// later run sends the same history.
	newest time.Time
}

func (s *seeder) seed(ctx context.Context) error {
	anchor, err := s.hist.once(ctx, "anchor", func() (string, error) {
		return time.Now().UTC().Truncate(time.Hour).Format(time.RFC3339), nil
	})
	if err != nil {
		return err
	}
	if s.newest, err = time.Parse(time.RFC3339, anchor); err != nil {
		return err
	}
	if err := s.signInEveryone(ctx); err != nil {
		return err
	}
	for _, c := range Classrooms {
		if err := s.classroom(ctx, c); err != nil {
			return fmt.Errorf("classroom %s: %w", c.Key, err)
		}
	}
	if err := s.badges(ctx); err != nil {
		return err
	}
	slog.InfoContext(ctx, "the demo data is in", "people", len(People), "classrooms", len(Classrooms))
	return nil
}

// badges defines the demo badges, in order, and awards the ones each
// person earned. Both keep what is there, so a later run changes nothing.
func (s *seeder) badges(ctx context.Context) error {
	for _, b := range Badges {
		d := badges.Definition{ID: b.ID, Name: b.Name, Description: b.Description, Icon: b.Icon, Color: b.Color, Kind: badges.Kind(b.Kind),
			RequiredByClassroom: b.RequiredByClassroom}
		if b.Classroom != "" {
			id, err := s.hist.get(ctx, "classroom:"+b.Classroom)
			if err != nil {
				return err
			}
			classroom, err := uuid.Parse(id)
			if err != nil {
				return fmt.Errorf("badge %s: classroom %s: %w", b.ID, b.Classroom, err)
			}
			d.ClassroomID = &classroom
		}
		if err := badges.Define(ctx, s.db, d); err != nil {
			return fmt.Errorf("badge %s: %w", b.ID, err)
		}
	}
	for sub, earned := range Earned {
		for badge, daysAgo := range earned {
			if err := badges.Award(ctx, s.db, s.ids[sub], badge, s.newest.AddDate(0, 0, -daysAgo)); err != nil {
				return fmt.Errorf("%s's badge %s: %w", sub, badge, err)
			}
		}
	}
	return nil
}

// signInEveryone lists every demo person, signs each in, and records what
// the platform knows of them: adult or minor, admins and public profiles
// as the seed says.
func (s *seeder) signInEveryone(ctx context.Context) error {
	for _, p := range People {
		if err := demoAccount(ctx, s.db, p); err != nil {
			return err
		}
		sess, err := signIn(ctx, s.api, p)
		if err != nil {
			return fmt.Errorf("signing in %s: %w (is the backend running with DGS_DEMO=true?)", p.Sub, err)
		}
		s.people[p.Sub] = sess
		var me struct {
			ID    string  `json:"id"`
			Email *string `json:"email"`
		}
		if err := sess.call(ctx, "GET", "/auth/me", nil, &me); err != nil {
			return err
		}
		s.emails[p.Sub] = p.Email
		if me.Email != nil && *me.Email != "" {
			s.emails[p.Sub] = *me.Email
		}
		id, err := uuid.Parse(me.ID)
		if err != nil {
			return fmt.Errorf("%s's account ID: %w", p.Sub, err)
		}
		s.ids[p.Sub] = id
		if err := s.facts(ctx, p, id, sess); err != nil {
			return err
		}
	}
	return nil
}

// facts records what the platform knows of p: adult or minor, onboarded
// unless new, and, as the seed says, platform admin and a public profile.
func (s *seeder) facts(ctx context.Context, p Person, id uuid.UUID, sess *session) error {
	age := "adult:"
	if p.Minor {
		age = "minor:"
	}
	if _, err := s.hist.once(ctx, age+p.Sub, func() (string, error) {
		_, err := accounts.SetMinor(ctx, s.db, time.Now(), id, p.Minor)
		return "done", err
	}); err != nil {
		return err
	}
	if p.Admin {
		if _, err := s.hist.once(ctx, "admin:"+p.Sub, func() (string, error) {
			_, _, err := accounts.SetAdmin(ctx, s.db, time.Now(), settings.Operator, id.String(), true)
			return "done", err
		}); err != nil {
			return err
		}
	}
	if !p.New {
		if _, err := s.hist.once(ctx, "onboarded:"+p.Sub, func() (string, error) {
			return "done", onboard(ctx, p, sess)
		}); err != nil {
			return err
		}
	}
	if p.PublicProfile {
		if _, err := s.hist.once(ctx, "public:"+p.Sub, func() (string, error) {
			return "done", sess.call(ctx, "PUT", "/me/public-profile", map[string]bool{"show": true}, nil)
		}); err != nil {
			return err
		}
	}
	return nil
}

// onboard finishes p's onboarding as they would: their phone verified with
// the code demo mode returns, and their address.
func onboard(ctx context.Context, p Person, sess *session) error {
	var challenge struct {
		RequestID string `json:"requestId"`
		DevCode   string `json:"devCode"`
	}
	if err := sess.call(ctx, "POST", "/me/phone/start", map[string]string{"phone": p.Phone}, &challenge); err != nil {
		return err
	}
	if challenge.DevCode == "" {
		return fmt.Errorf("no code for %s's phone (is the backend running with DGS_DEMO=true?)", p.Sub)
	}
	if err := sess.call(ctx, "POST", "/me/phone/verify", map[string]string{"requestId": challenge.RequestID, "code": challenge.DevCode}, nil); err != nil {
		return err
	}
	a := p.Home
	address := map[string]string{"street": a.Street, "city": a.City, "state": a.State, "zip": a.Zip, "country": a.Country}
	if err := sess.call(ctx, "PUT", "/me/address", address, nil); err != nil {
		return err
	}
	return sess.call(ctx, "POST", "/me/onboarding/complete", nil, nil)
}

func (s *seeder) admin() *session {
	for _, p := range People {
		if p.Admin {
			return s.people[p.Sub]
		}
	}
	return nil
}

// classroom makes c, has its head and members join, configures it, makes
// its labs and devices, sends its history, and releases it.
func (s *seeder) classroom(ctx context.Context, c Classroom) error {
	admin := s.admin()
	id, err := s.hist.once(ctx, "classroom:"+c.Key, func() (string, error) {
		var out struct {
			ID string `json:"id"`
		}
		err := patient(ctx, "creating "+c.Key, func() error {
			return admin.call(ctx, "POST", "/classrooms", map[string]string{"name": c.Name, "institutionName": c.Institution,
				"headEmail": s.emails[c.Head]}, &out)
		})
		return out.ID, err
	})
	if err != nil {
		return err
	}
	if err := s.join(ctx, c, id, admin, c.Head, "institution_head"); err != nil {
		return err
	}
	head := s.people[c.Head]
	for _, m := range c.Members {
		if err := s.join(ctx, c, id, head, m.Sub, m.Role); err != nil {
			return err
		}
	}
	if err := s.sheets(ctx, c, id); err != nil {
		return err
	}
	if _, err := s.hist.once(ctx, "configure:"+c.Key, func() (string, error) {
		return "done", admin.call(ctx, "PATCH", "/admin/classrooms/"+id, c.Config, nil)
	}); err != nil {
		return err
	}
	for _, l := range c.Labs {
		if err := s.lab(ctx, c, id, l); err != nil {
			return fmt.Errorf("lab %s: %w", l.Key, err)
		}
	}
	if c.ReleaseDaysAgo == nil {
		return nil
	}
	_, err = s.hist.once(ctx, "release:"+c.Key, func() (string, error) {
		day := time.Date(s.newest.Year(), s.newest.Month(), s.newest.Day(), 0, 0, 0, 0, time.UTC)
		through := day.AddDate(0, 0, 1-*c.ReleaseDaysAgo).Add(-time.Second)
		return "done", patient(ctx, "releasing "+c.Key, func() error {
			return head.call(ctx, "POST", "/classrooms/"+id+"/release", map[string]string{"through": through.Format(time.RFC3339)}, nil)
		})
	})
	return err
}

// sheets records the classroom's minors' signed paper consent sheets,
// dated a week before the newest reading.
func (s *seeder) sheets(ctx context.Context, c Classroom, id string) error {
	for _, sh := range c.Sheets {
		if _, err := s.hist.once(ctx, "sheet:"+c.Key+":"+sh.Minor, func() (string, error) {
			signed := s.newest.AddDate(0, 0, -7).Format(time.DateOnly)
			return "done", s.people[sh.By].call(ctx, "PUT", "/classrooms/"+id+"/consent/"+s.ids[sh.Minor].String(),
				map[string]any{"give": true, "guardianName": sh.Guardian, "signedOn": signed}, nil)
		}); err != nil {
			return err
		}
	}
	return nil
}

// join has by invite sub to classroom id as role, and sub accept it as
// the invitee, by its ID.
func (s *seeder) join(ctx context.Context, c Classroom, id string, by *session, sub, role string) error {
	_, err := s.hist.once(ctx, "join:"+c.Key+":"+sub, func() (string, error) {
		var sent []struct {
			ID    string `json:"id"`
			Email string `json:"email"`
		}
		email := s.emails[sub]
		err := by.call(ctx, "POST", "/classrooms/"+id+"/invitations", map[string]any{"emails": []string{email}, "role": role}, &sent)
		var refused *apiError
		if errors.As(err, &refused) && refused.Code == "conflict" {
			// Already in the classroom: a run that stopped after they joined.
			return "done", nil
		}
		if err != nil {
			return "", err
		}
		for _, inv := range sent {
			if strings.EqualFold(inv.Email, email) {
				return "done", s.people[sub].call(ctx, "POST", "/me/invitations/"+inv.ID+"/accept", nil, nil)
			}
		}
		return "", fmt.Errorf("no invitation for %s to %s", sub, c.Key)
	})
	return err
}

// lab makes l in classroom id, with its devices, history and sightings.
func (s *seeder) lab(ctx context.Context, c Classroom, classroom string, l Lab) error {
	head := s.people[c.Head]
	labID, err := s.hist.once(ctx, "lab:"+l.Key, func() (string, error) {
		var out struct {
			ID string `json:"id"`
		}
		err := patient(ctx, "making "+l.Key, func() error {
			return head.call(ctx, "POST", "/classrooms/"+classroom+"/labs", map[string]any{"name": l.Name, "placeName": l.PlaceName,
				"country": l.Country, "location": map[string]float64{"lat": l.Lat, "lng": l.Lng},
				"siteProfile": map[string]any{"setting": l.Setting, "description": l.Description, "researchQuestions": l.Questions}}, &out)
		})
		return out.ID, err
	})
	if err != nil {
		return err
	}
	for _, d := range l.Devices {
		deviceID, err := s.hist.once(ctx, "device:"+d.Key, func() (string, error) {
			var out struct {
				ID string `json:"id"`
			}
			err := patient(ctx, "registering "+d.Key, func() error {
				return head.call(ctx, "POST", "/labs/"+labID+"/devices", map[string]string{"name": d.Name, "type": d.Type, "identifier": d.Identifier}, &out)
			})
			return out.ID, err
		})
		if err != nil {
			return err
		}
		if d.Reader != "" {
			err = s.gauge(ctx, c, labID, deviceID, d)
		} else {
			err = s.station(ctx, c, deviceID, d)
		}
		if err != nil {
			return fmt.Errorf("device %s: %w", d.Key, err)
		}
	}
	for i, sg := range l.Sightings {
		if _, err := s.hist.once(ctx, fmt.Sprintf("sighting:%s:%d", l.Key, i), func() (string, error) {
			at := s.newest.AddDate(0, 0, -sg.DaysAgo).Add(-2 * time.Hour)
			return "done", patient(ctx, "a sighting in "+l.Key, func() error {
				return s.people[sg.By].call(ctx, "POST", "/labs/"+labID+"/observations", map[string]any{"credit": sg.Credit, "templateId": "species_sighting",
					"labId": labID, "deviceId": nil, "observedAt": at.Format(time.RFC3339),
					"values": map[string]any{"species_name": sg.Species, "species_count": sg.Count}, "location": nil}, nil)
			})
		}); err != nil {
			return err
		}
	}
	return nil
}

// batch is how many readings one upload sends.
const batch = 100

// station sends a station's history as its classroom's head, a batch at a
// time, each batch once.
func (s *seeder) station(ctx context.Context, c Classroom, deviceID string, d Device) error {
	times := StationTimes(s.newest, c.Days)
	head := s.people[c.Head]
	for start := 0; start < len(times); start += batch {
		part := times[start:min(start+batch, len(times))]
		if _, err := s.hist.once(ctx, fmt.Sprintf("readings:%s:%d", d.Key, start/batch), func() (string, error) {
			readings := make([]map[string]any, 0, len(part))
			for _, at := range part {
				readings = append(readings, map[string]any{"observedAt": at.Format(time.RFC3339), "values": StationValues(d.Key, c.Climate, at, s.newest), "location": nil})
			}
			return "done", patient(ctx, "sending "+d.Key, func() error {
				return head.call(ctx, "POST", "/devices/"+deviceID+"/readings", map[string]any{"credit": false, "readings": readings}, nil)
			})
		}); err != nil {
			return err
		}
	}
	slog.InfoContext(ctx, "station history in", "device", d.Key, "readings", len(times))
	return nil
}

// gauge sends a manual gauge's daily readings, by its reader, who takes
// credit for them.
func (s *seeder) gauge(ctx context.Context, c Classroom, labID, deviceID string, d Device) error {
	reader := s.people[d.Reader]
	days := GaugeDays(d.Key, s.newest, c.Days)
	for _, at := range days {
		if _, err := s.hist.once(ctx, "gauge:"+d.Key+":"+at.Format("2006-01-02"), func() (string, error) {
			return "done", patient(ctx, "reading "+d.Key, func() error {
				return reader.call(ctx, "POST", "/labs/"+labID+"/observations", map[string]any{"credit": true, "templateId": "rain_gauge_reading",
					"labId": labID, "deviceId": deviceID, "observedAt": at.Format(time.RFC3339),
					"values": map[string]any{"rain_gauge_daily_accumulation": GaugeRain(d.Key, c.Climate, at)}, "location": nil}, nil)
			})
		}); err != nil {
			return err
		}
	}
	slog.InfoContext(ctx, "gauge history in", "device", d.Key, "days", len(days))
	return nil
}
