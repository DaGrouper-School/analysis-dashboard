package main

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/dagrouper-school/analysis-dashboard/backend/internal/db"
)

// history is what earlier runs made, by key: a classroom's ID, a device's,
// or done for a step that only happens.
type history struct {
	q   db.Querier
	now func() time.Time
}

// get is what was recorded under key, or "" for nothing yet.
func (h history) get(ctx context.Context, key string) (string, error) {
	var v string
	err := h.q.QueryRow(ctx, `SELECT value FROM seed_history WHERE key = $1`, key).Scan(&v)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return v, err
}

// put records value under key.
func (h history) put(ctx context.Context, key, value string) error {
	_, err := h.q.Exec(ctx, `INSERT INTO seed_history (key, value, made_at) VALUES ($1, $2, $3)
		ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, key, value, h.now())
	return err
}

// once runs make unless key was recorded, then records what it returns.
func (h history) once(ctx context.Context, key string, make func() (string, error)) (string, error) {
	if v, err := h.get(ctx, key); err != nil || v != "" {
		return v, err
	}
	v, err := make()
	if err != nil {
		return "", err
	}
	return v, h.put(ctx, key, v)
}

// demoAccount lists a demo person for demo sign-in.
func demoAccount(ctx context.Context, q db.Querier, p Person) error {
	_, err := q.Exec(ctx, `INSERT INTO demo_accounts (subject, name, email, type) VALUES ($1, $2, $3, $4)
		ON CONFLICT (subject) DO NOTHING`, p.Sub, p.Name, p.Email, p.Type)
	return err
}
