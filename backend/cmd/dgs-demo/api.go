package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/cookiejar"
	"time"
)

// session is one person signed in to the backend in demo mode, with a
// browser's cookies of their own.
type session struct {
	api    string
	client *http.Client
	who    string
}

// apiError is an answer the backend refused.
type apiError struct {
	Status  int
	Code    string `json:"code"`
	Message string `json:"message"`
}

func (e *apiError) Error() string { return fmt.Sprintf("%d %s: %s", e.Status, e.Code, e.Message) }

// signIn signs p in, in demo mode.
func signIn(ctx context.Context, api string, p Person) (*session, error) {
	jar, _ := cookiejar.New(nil)
	s := &session{api: api, client: &http.Client{Jar: jar, Timeout: time.Minute}, who: p.Name}
	return s, s.call(ctx, http.MethodPost, "/auth/google", map[string]string{"idToken": p.Sub}, nil)
}

// call sends body as JSON and decodes the answer into out.
func (s *session) call(ctx context.Context, method, path string, body, out any) error {
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, s.api+path, rd)
	if err != nil {
		return err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := s.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(res.Body)
	if err != nil {
		return err
	}
	if res.StatusCode >= 400 {
		e := &apiError{Status: res.StatusCode}
		_ = json.Unmarshal(raw, e)
		return fmt.Errorf("%s %s as %s: %w", method, path, s.who, e)
	}
	if out != nil && len(raw) > 0 {
		return json.Unmarshal(raw, out)
	}
	return nil
}

// waiting is an answer that clears once the outbox brings SAM up to date:
// something not set up in SAM yet (409), a member SAM does not hold yet
// (403), or a classroom whose new member is not seen yet (404).
func waiting(err error) bool {
	var e *apiError
	if !errors.As(err, &e) {
		return false
	}
	return e.Status == http.StatusConflict || e.Status == http.StatusForbidden || e.Status == http.StatusNotFound
}

// patient retries call while the backend waits for SAM, up to patience.
func patient(ctx context.Context, what string, call func() error) error {
	const patience = 3 * time.Minute
	deadline := time.Now().Add(patience)
	wait := time.Second
	for {
		err := call()
		if err == nil || !waiting(err) || time.Now().After(deadline) {
			return err
		}
		slog.InfoContext(ctx, "waiting for SAM", "step", what, "answer", err)
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(wait):
		}
		wait = min(wait*2, 10*time.Second)
	}
}
