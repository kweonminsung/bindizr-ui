package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAuthStatusReportsIsEnabledAfterAccountChanges(t *testing.T) {
	useSettingsDatabase(t)
	for _, step := range []struct {
		body    string
		enabled bool
	}{
		{`{"isEnabled":true,"username":"operator","password":"test-password"}`, true},
		{`{"isEnabled":false}`, false},
	} {
		write := httptest.NewRecorder()
		AccountHandler(write, httptest.NewRequest(http.MethodPost, "/api/account", strings.NewReader(step.body)))
		if write.Code != http.StatusOK {
			t.Fatalf("account update returned %d: %s", write.Code, write.Body)
		}
		read := httptest.NewRecorder()
		AuthStatusHandler(read, httptest.NewRequest(http.MethodGet, "/api/auth/status", nil))
		var status map[string]bool
		if err := json.Unmarshal(read.Body.Bytes(), &status); err != nil {
			t.Fatal(err)
		}
		if enabled, ok := status["isEnabled"]; read.Code != http.StatusOK || !ok || enabled != step.enabled {
			t.Fatalf("auth status returned %d: %v", read.Code, status)
		}
	}
}

func TestAuthMeReturnsCurrentUsernameAfterAccountRename(t *testing.T) {
	useSettingsDatabase(t)
	create := httptest.NewRecorder()
	AccountHandler(create, httptest.NewRequest(http.MethodPost, "/api/account", strings.NewReader(`{"isEnabled":true,"username":"operator","password":"test-password"}`)))
	if create.Code != http.StatusOK {
		t.Fatalf("account creation returned %d: %s", create.Code, create.Body)
	}
	login := httptest.NewRecorder()
	LoginHandler(login, httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"username":"operator","password":"test-password"}`)))
	if login.Code != http.StatusOK {
		t.Fatalf("login returned %d: %s", login.Code, login.Body)
	}
	var session struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal(login.Body.Bytes(), &session); err != nil {
		t.Fatal(err)
	}
	if session.Token == "" {
		t.Fatal("login omitted the session token")
	}
	update := httptest.NewRecorder()
	AccountHandler(update, httptest.NewRequest(http.MethodPatch, "/api/account", strings.NewReader(`{"newUsername":"renamed"}`)))
	if update.Code != http.StatusOK {
		t.Fatalf("account update returned %d: %s", update.Code, update.Body)
	}
	request := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	request.Header.Set("Authorization", "Bearer "+session.Token)
	read := httptest.NewRecorder()
	AuthMeHandler(read, request)
	var user UserResponse
	if err := json.Unmarshal(read.Body.Bytes(), &user); err != nil {
		t.Fatal(err)
	}
	if read.Code != http.StatusOK || user.Username != "renamed" {
		t.Fatalf("current user returned %d: %s", read.Code, read.Body)
	}
}
