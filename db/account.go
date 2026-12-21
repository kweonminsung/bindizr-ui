package db

import "context"

// SaveAccount stores the name and any replacement password together.
// An empty password hash keeps the existing password.
func SaveAccount(ctx context.Context, username, passwordHash string) error {
	_, err := DB.ExecContext(ctx, `
        WITH account_settings(key, value) AS (
            VALUES ('username', ?), ('password', NULLIF(?, ''))
        )
        INSERT OR REPLACE INTO settings (key, value)
        SELECT key, value FROM account_settings WHERE value IS NOT NULL
    `, username, passwordHash)
	return err
}

// DeleteAccount removes both credentials in one statement.
func DeleteAccount(ctx context.Context) error {
	_, err := DB.ExecContext(ctx, "DELETE FROM settings WHERE key IN ('username', 'password')")
	return err
}
