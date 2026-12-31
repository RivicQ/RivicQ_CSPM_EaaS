package authn

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestInviteUserAcceptAndLogin(t *testing.T) {
	svc, _, _ := newTestService(t, nil)
	ctx := context.Background()

	u, token, err := svc.InviteUser(ctx, "tenant-1", "Bob", "bob@example.com", RoleAnalyst)
	if err != nil {
		t.Fatalf("InviteUser: %v", err)
	}
	if u.TenantID != "tenant-1" || u.Role != RoleAnalyst || u.EmailVerified {
		t.Fatalf("unexpected invited user: %+v", u)
	}
	if token == "" {
		t.Fatal("expected an invitation token")
	}
	if _, err := svc.Login(ctx, "bob@example.com", "An0ther-Str0ng!Pass", "", "", ""); err == nil {
		t.Fatal("invited user must not sign in before accepting the invitation")
	}

	accepted, err := svc.AcceptInvite(ctx, token, "An0ther-Str0ng!Pass")
	if err != nil {
		t.Fatalf("AcceptInvite: %v", err)
	}
	if !accepted.EmailVerified {
		t.Fatal("accepted invitation must verify the address")
	}
	res, err := svc.Login(ctx, "bob@example.com", "An0ther-Str0ng!Pass", "", "", "")
	if err != nil {
		t.Fatalf("login after invite: %v", err)
	}
	if res.User == nil || res.User.Role != RoleAnalyst {
		t.Fatalf("unexpected login user: %+v", res.User)
	}

	if _, err := svc.AcceptInvite(ctx, token, "Yet-An0ther-Pass!42"); !errors.Is(err, ErrTokenUsed) {
		t.Fatalf("second acceptance = %v, want ErrTokenUsed", err)
	}
}

func TestInviteUserRejectsDuplicateAndExpired(t *testing.T) {
	svc, _, now := newTestService(t, nil)
	ctx := context.Background()

	if _, _, err := svc.InviteUser(ctx, "tenant-1", "Bob", "bob@example.com", RoleViewer); err != nil {
		t.Fatal(err)
	}
	if _, _, err := svc.InviteUser(ctx, "tenant-1", "Bob", "bob@example.com", RoleViewer); !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("duplicate invite = %v, want ErrEmailTaken", err)
	}

	_, token, err := svc.InviteUser(ctx, "tenant-1", "Carol", "carol@example.com", RoleViewer)
	if err != nil {
		t.Fatal(err)
	}
	*now = now.Add(8 * 24 * time.Hour)
	if _, err := svc.AcceptInvite(ctx, token, "Car0l-Str0ng!Pass"); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("expired invite = %v, want ErrInvalidToken", err)
	}
}

func TestInviteRequiresTenant(t *testing.T) {
	svc, _, _ := newTestService(t, nil)
	if _, _, err := svc.InviteUser(context.Background(), "  ", "Bob", "bob@example.com", RoleViewer); !errors.Is(err, ErrTenantRequired) {
		t.Fatalf("missing tenant = %v, want ErrTenantRequired", err)
	}
}

func TestUpdateWorkspaceUserTenantScopeAndSelfLockout(t *testing.T) {
	svc, _, _ := newTestService(t, nil)
	ctx := context.Background()
	actor, _, err := svc.InviteUser(ctx, "tenant-1", "Admin", "admin2@example.com", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	target, token, err := svc.InviteUser(ctx, "tenant-1", "Bob", "bob@example.com", RoleViewer)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.AcceptInvite(ctx, token, "An0ther-Str0ng!Pass"); err != nil {
		t.Fatal(err)
	}

	disabled := true
	if _, err := svc.UpdateWorkspaceUser(ctx, "tenant-2", target.ID, actor.ID, nil, &disabled); !errors.Is(err, ErrUserNotFound) {
		t.Fatalf("cross-tenant update = %v, want ErrUserNotFound", err)
	}
	if _, err := svc.UpdateWorkspaceUser(ctx, "tenant-1", actor.ID, actor.ID, nil, &disabled); err == nil {
		t.Fatal("self-disable must be refused")
	}
	viewer := RoleViewer
	if _, err := svc.UpdateWorkspaceUser(ctx, "tenant-1", actor.ID, actor.ID, &viewer, nil); err == nil {
		t.Fatal("self-demotion must be refused")
	}

	updated, err := svc.UpdateWorkspaceUser(ctx, "tenant-1", target.ID, actor.ID, nil, &disabled)
	if err != nil {
		t.Fatalf("disable target: %v", err)
	}
	if !updated.Disabled {
		t.Fatal("target should be disabled")
	}
	if _, err := svc.Login(ctx, "bob@example.com", "An0ther-Str0ng!Pass", "", "", ""); !errors.Is(err, ErrAccountDisabled) {
		t.Fatalf("disabled login = %v, want ErrAccountDisabled", err)
	}
}
