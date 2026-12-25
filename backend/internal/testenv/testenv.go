// Package testenv runs SAM for integration tests: built from the source of
// the version go.mod names, on a database of its own, set up with `sam
// bootstrap` and with this service onboarded as its tenant. Test code only.
package testenv

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/dagrouper-school/sam/client"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/samaccess"
	"github.com/dagrouper-school/analysis-dashboard/backend/internal/testutil"
)

// Module and Command are SAM's module and its command, which go.mod lists
// as a tool so its version is pinned with the rest.
const (
	Module  = "github.com/dagrouper-school/sam"
	Command = Module + "/cmd/sam"
)

// Timeouts for SAM's commands and for it to answer once started.
const (
	commandTimeout = 2 * time.Minute
	startTimeout   = 30 * time.Second
	stopTimeout    = 10 * time.Second
)

// SAM is a running SAM with this service onboarded.
type SAM struct {
	// URL is where SAM answers, such as http://127.0.0.1:41234.
	URL string
	// OperatorKey is the deployment operator's key.
	OperatorKey string
	// Tenant is what onboarding printed, and TenantFile the file holding it,
	// as this service reads it.
	Tenant     samaccess.Tenant
	TenantFile string

	t    testing.TB
	bin  string
	env  []string
	log  syncBuffer
	proc *process
}

// process is a running `sam serve`.
type process struct {
	cmd *exec.Cmd
	// exited closes when the process has exited, with its status in err.
	exited chan struct{}
	err    error
}

// Options are how this service is onboarded: the issuer, key set and
// audience of the user tokens it signs.
type Options struct {
	Issuer    string
	KeySetURL string
	Audience  string
}

// TenantName is the name this service is onboarded under.
const TenantName = "dgs"

// Start runs SAM until t ends. Its database is a new one on the server
// DGS_TEST_DATABASE_URL names, which must have PostGIS and TimescaleDB. Like every
// database test it is skipped under -short.
func Start(t testing.TB, o Options) *SAM {
	t.Helper()
	dsn := testutil.EmptyDB(t)
	bin := binary(t)
	env := append(os.Environ(), "SAM_DATABASE_URL="+dsn, "SAM_LOG_FORMAT=text", "SAM_LOG_LEVEL=warn")

	var boot struct {
		OperatorKey struct {
			Secret string `json:"key"`
		} `json:"operator_key"`
	}
	if err := json.Unmarshal(run(t, bin, env, "bootstrap", "-json"), &boot); err != nil {
		t.Fatalf("sam bootstrap: %v", err)
	}
	s := &SAM{OperatorKey: boot.OperatorKey.Secret, TenantFile: filepath.Join(t.TempDir(), "tenant.json"), t: t, bin: bin}
	tenant := run(t, bin, env, "tenant", "create", "-name", TenantName, "-registry",
		"-issuer", o.Issuer, "-jwks", o.KeySetURL, "-audience", o.Audience, "-json")
	if err := os.WriteFile(s.TenantFile, tenant, 0o600); err != nil {
		t.Fatal(err)
	}
	var err error
	if s.Tenant, err = samaccess.LoadTenant(s.TenantFile); err != nil {
		t.Fatalf("sam tenant create: %v", err)
	}

	addr := freeAddr(t)
	s.URL = "http://" + addr
	s.env = append(env, "SAM_LISTEN="+addr)
	s.Start()
	t.Cleanup(func() {
		s.Stop()
		if t.Failed() {
			t.Logf("sam serve:\n%s", s.log.String())
		}
	})
	return s
}

// Service is a client acting as this service.
func (s *SAM) Service() *client.Client {
	return client.New(s.URL, client.WithKey(s.Tenant.Key.Secret))
}

// Config is how this service reaches this SAM, onboarded with o.
func (s *SAM) Config(o Options) samaccess.Config {
	return samaccess.Config{URL: s.URL, TenantFile: s.TenantFile, Issuer: o.Issuer, Audience: o.Audience}
}

// AnotherTenant onboards a second tenant, name, with registry entries of
// its own under its namespace, the same as its name, and is a client
// acting as that tenant's service.
func (s *SAM) AnotherTenant(name string) *client.Client {
	s.t.Helper()
	out := run(s.t, s.bin, s.env, "tenant", "create", "-name", name, "-registry",
		"-issuer", "https://"+name+".test", "-jwks", "https://"+name+".test/jwks.json", "-audience", "sam", "-json")
	var t samaccess.Tenant
	if err := json.Unmarshal(out, &t); err != nil {
		s.t.Fatalf("sam tenant create -name %s: %v", name, err)
	}
	return client.New(s.URL, client.WithKey(t.Key.Secret))
}

// Operator is a client acting as the deployment's operator.
func (s *SAM) Operator() *client.Client {
	return client.New(s.URL, client.WithKey(s.OperatorKey))
}

// run runs one of SAM's commands to completion and returns what it
// printed.
func run(t testing.TB, bin string, env []string, args ...string) []byte {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), commandTimeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, bin, args...)
	cmd.Env = env
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		t.Fatalf("sam %s: %v\n%s", strings.Join(args, " "), err, stderr.String())
	}
	return stdout.Bytes()
}

// Start runs `sam serve` on SAM's address and waits until it answers. Start
// calls it; a test calls it again after Stop, to bring SAM back.
func (s *SAM) Start() {
	s.t.Helper()
	if s.proc != nil {
		s.t.Fatal("SAM is already running")
	}
	cmd := exec.Command(s.bin, "serve")
	cmd.Env = s.env
	cmd.Stdout, cmd.Stderr = &s.log, &s.log
	if err := cmd.Start(); err != nil {
		s.t.Fatal(err)
	}
	p := &process{cmd: cmd, exited: make(chan struct{})}
	go func() { p.err = cmd.Wait(); close(p.exited) }()
	s.proc = p
	if err := waitHealthy(s.URL, p.exited, &p.err); err != nil {
		s.t.Fatalf("sam serve: %v\n%s", err, s.log.String())
	}
}

// Stop stops `sam serve`, as an outage would: calls fail until Start.
func (s *SAM) Stop() {
	p := s.proc
	if p == nil {
		return
	}
	s.proc = nil
	// The exit status of a stopped SAM says nothing a test needs.
	_ = p.cmd.Process.Signal(os.Interrupt)
	select {
	case <-p.exited:
	case <-time.After(stopTimeout):
		_ = p.cmd.Process.Kill()
		<-p.exited
	}
}

// waitHealthy waits until SAM answers at url, or exits, reporting why.
// waitErr is read only once exited has closed.
func waitHealthy(url string, exited <-chan struct{}, waitErr *error) error {
	sam := client.New(url)
	deadline := time.Now().Add(startTimeout)
	for {
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		err := sam.Health(ctx)
		cancel()
		if err == nil {
			return nil
		}
		select {
		case <-exited:
			return fmt.Errorf("exited before answering: %w", errors.Join(*waitErr, err))
		default:
		}
		if time.Now().After(deadline) {
			return fmt.Errorf("did not answer within %s: %w", startTimeout, err)
		}
		time.Sleep(100 * time.Millisecond)
	}
}

// freeAddr is a loopback address with a port nothing listens on.
func freeAddr(t testing.TB) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	if err := ln.Close(); err != nil {
		t.Fatal(err)
	}
	return addr
}

var (
	buildOnce sync.Once
	built     string
	buildErr  error
)

// binary builds SAM's command once per test process, into a directory
// named after the module's version so later runs reuse it.
func binary(t testing.TB) string {
	t.Helper()
	buildOnce.Do(func() { built, buildErr = build() })
	if buildErr != nil {
		t.Fatalf("building SAM: %v", buildErr)
	}
	return built
}

func build() (string, error) {
	version, err := goOutput("list", "-m", "-f", "{{.Version}}", Module)
	if err != nil {
		return "", err
	}
	if version == "" {
		// A replace directive points at a local checkout: build afresh.
		version = fmt.Sprintf("local-%d", os.Getpid())
	}
	dir := filepath.Join(os.TempDir(), "dgs-testenv", version)
	bin := filepath.Join(dir, "sam")
	if _, err := os.Stat(bin); err == nil && !strings.HasPrefix(version, "local-") {
		return bin, nil
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	// Build beside the binary and rename, so a parallel package never runs
	// a half-written file.
	tmp := fmt.Sprintf("%s.%d", bin, os.Getpid())
	if _, err := goOutput("build", "-o", tmp, Command); err != nil {
		return "", err
	}
	return bin, os.Rename(tmp, bin)
}

func goOutput(args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), commandTimeout)
	defer cancel()
	var stdout, stderr bytes.Buffer
	cmd := exec.CommandContext(ctx, "go", args...)
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		return "", fmt.Errorf("go %s: %w\n%s", strings.Join(args, " "), err, stderr.String())
	}
	return strings.TrimSpace(stdout.String()), nil
}

// syncBuffer is a buffer a running command and the test can share.
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}
