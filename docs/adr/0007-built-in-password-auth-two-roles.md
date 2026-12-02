---
status: accepted
---

# Built-in password sign-in with two organisation-wide Roles

A self-hosted install has to work without an identity provider or SMTP. So Users sign in with email + password, stored hashed in Postgres. OIDC is planned as an extra sign-in method later, without a migration. There are two Roles, Admin and Member, and every User sees every Site. Per-Site permissions belong to the multi-tenancy that is out of scope.

## Decisions

- **Bootstrap and recovery** use a CLI that ships with the server: `rum user create --admin` and `rum user reset-password`. In normal use, Admins invite Users and reset their passwords by creating one-time links in the dashboard and passing them on by hand.
- **Signing in to the dashboard is called a sign-in**, in code too, so it never clashes with the visitor Session.
- **There are no API tokens for reading data in v1.** Site keys can only write Beacons, and an Admin can rotate them. Authentication is designed so tokens can be added later, for example for Budget checks in CI.

## Considered options

- **OIDC only**: every install would need an identity provider before anyone could sign in.
- **Magic links**: every install would need SMTP on day one.
