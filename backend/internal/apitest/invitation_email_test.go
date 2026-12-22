package apitest_test

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/apitest"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/classrooms"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/settings"
)

// TestInvitationsNeedAVerifiedEmail: writing an invited address in a
// profile, which verifies nothing, neither lists its invitations nor
// accepts one by ID; the link sent to the address still works, and so does
// the invitation's ID for the person whose verified email it is.
func TestInvitationsNeedAVerifiedEmail(t *testing.T) {
	t.Parallel()
	e := apitest.New(t)
	ctx, now := context.Background(), time.Now()
	if _, err := settings.SeedSettings(ctx, e.Pool, now); err != nil {
		t.Fatal(err)
	}
	if _, err := classrooms.SeedLists(ctx, e.Pool, now); err != nil {
		t.Fatal(err)
	}
	a := admin(t, e)
	invite := func(name, email string) string {
		t.Helper()
		body, _ := json.Marshal(map[string]string{"name": name, "institutionName": "Trinity School", "headEmail": email})
		if res, got := e.DoWith(t, a.client, "POST", "/api/classrooms", string(body)); res.StatusCode != 200 {
			t.Fatalf("a classroom: %d %s", res.StatusCode, got)
		}
		var id string
		if err := e.Pool.QueryRow(ctx, `SELECT id FROM invitations WHERE email = $1 AND status = 'pending'`, email).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	mine := func(p *profile) (list []classrooms.Preview) {
		t.Helper()
		res, got := e.DoWith(t, p.client, "GET", "/api/me/invitations", "")
		if err := json.Unmarshal([]byte(got), &list); err != nil || res.StatusCode != 200 {
			t.Fatalf("their invitations: %d %s", res.StatusCode, got)
		}
		return list
	}

	id := invite("Trinity Weather", "hana@trinity.example")
	other := signedIn(t, e, apitest.Person{Sub: "g-kofi", Email: "kofi@example.org", Name: "Kofi Mensah"})
	if status, _, no := other.call("PATCH", "/api/me/profile", map[string]string{"fullName": "Kofi Mensah", "email": "hana@trinity.example"}); status != 200 {
		t.Fatalf("writing the address: %d %+v", status, no)
	}
	if list := mine(other); len(list) != 0 {
		t.Errorf("invitations listed for an address not verified: %+v", list)
	}
	if res, got := e.DoWith(t, other.client, "POST", "/api/me/invitations/"+id+"/accept", ""); res.StatusCode != 404 {
		t.Fatalf("accepted by ID with an address not verified: %d %s", res.StatusCode, got)
	}
	// The link reached the address, so whoever holds it may use it.
	if res, got := e.DoWith(t, other.client, "POST", "/api/invitations/by-token/"+tokenFor(t, e, "hana@trinity.example")+"/accept", ""); res.StatusCode != 200 {
		t.Errorf("accepted by the link: %d %s", res.StatusCode, got)
	}

	id = invite("Trinity Rain", "sara@trinity.example")
	sara := signedIn(t, e, apitest.Person{Sub: "g-sara", Email: "sara@trinity.example", Name: "Sara Tadesse"})
	if list := mine(sara); len(list) != 1 || list[0].ID != id {
		t.Errorf("the invitations of a verified address: %+v", list)
	}
	if res, got := e.DoWith(t, sara.client, "POST", "/api/me/invitations/"+id+"/accept", ""); res.StatusCode != 200 {
		t.Errorf("accepted by ID with a verified address: %d %s", res.StatusCode, got)
	}
}
