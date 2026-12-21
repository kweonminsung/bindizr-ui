package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAccountPreservesCredentialsWhenPasswordWriteFails(t *testing.T) {
	for _, request := range []struct{ method, body string }{
		{http.MethodPost, `{"isEnabled":true,"username":"next","password":"new-password"}`},
		{http.MethodPatch, `{"newUsername":"next","newPassword":"new-password"}`},
	} {
		t.Run(request.method, func(t *testing.T) {
			database := useSettingsDatabase(t)
			if _, err := database.Exec(`INSERT INTO settings VALUES ('username','original'),('password','original-hash')`); err != nil {
				t.Fatal(err)
			}
			if _, err := database.Exec(`CREATE TRIGGER reject_password BEFORE INSERT ON settings WHEN NEW.key = 'password' BEGIN SELECT RAISE(ABORT, 'password write blocked'); END`); err != nil {
				t.Fatal(err)
			}
			response := httptest.NewRecorder()
			AccountHandler(response, httptest.NewRequest(request.method, "/api/account", strings.NewReader(request.body)))
			if response.Code != http.StatusInternalServerError {
				t.Fatalf("account write returned %d: %s", response.Code, response.Body)
			}
			for key, expected := range map[string]string{"username": "original", "password": "original-hash"} {
				var actual string
				if err := database.QueryRow("SELECT value FROM settings WHERE key = ?", key).Scan(&actual); err != nil {
					t.Fatal(err)
				}
				if actual != expected {
					t.Fatalf("%s changed after rejected account write", key)
				}
			}
		})
	}
}

func TestAccountPreservesCredentialsWhenDisableFails(t *testing.T) {
	database := useSettingsDatabase(t)
	if _, err := database.Exec(`INSERT INTO settings VALUES ('username','original'),('password','original-hash')`); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec(`CREATE TRIGGER reject_password_delete BEFORE DELETE ON settings WHEN OLD.key = 'password' BEGIN SELECT RAISE(ABORT, 'password delete blocked'); END`); err != nil {
		t.Fatal(err)
	}
	response := httptest.NewRecorder()
	AccountHandler(response, httptest.NewRequest(http.MethodPost, "/api/account", strings.NewReader(`{"isEnabled":false}`)))
	if response.Code != http.StatusInternalServerError {
		t.Fatalf("account disable returned %d: %s", response.Code, response.Body)
	}
	var count int
	if err := database.QueryRow("SELECT COUNT(*) FROM settings WHERE key IN ('username','password')").Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 2 {
		t.Fatalf("account disable kept %d credential settings", count)
	}
}

func TestAccountPreservesUsernameWhenPasswordHashingFails(t *testing.T) {
	database := useSettingsDatabase(t)
	if _, err := database.Exec(`INSERT INTO settings VALUES ('username','original'),('password','original-hash')`); err != nil {
		t.Fatal(err)
	}
	body := `{"newUsername":"next","newPassword":"` + strings.Repeat("p", 73) + `"}`
	response := httptest.NewRecorder()
	AccountHandler(response, httptest.NewRequest(http.MethodPatch, "/api/account", strings.NewReader(body)))
	if response.Code != http.StatusInternalServerError {
		t.Fatalf("account update returned %d: %s", response.Code, response.Body)
	}
	var username string
	if err := database.QueryRow("SELECT value FROM settings WHERE key = 'username'").Scan(&username); err != nil {
		t.Fatal(err)
	}
	if username != "original" {
		t.Fatal("username changed before password hashing failed")
	}
}
