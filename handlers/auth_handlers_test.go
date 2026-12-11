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
