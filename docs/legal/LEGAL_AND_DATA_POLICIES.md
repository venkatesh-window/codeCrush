# CodeCrush Legal, Privacy, Retention & Fair-Play Policies

> **Disclosure**: These policy documents reflect the actual technical implementation of CodeCrush and have not yet undergone formal legal counsel review or third-party compliance certification. Customize jurisdiction/contact clauses with counsel prior to commercial launch.
>
> **Brand Non-Affiliation Notice**: CodeCrush is an independent educational and gamified coding progression platform. CodeCrush is not affiliated with, endorsed by, or officially partnered with LeetCode or Codeforces.

## 1. Privacy Policy Summary

- **Data Collected**: Account credentials (Argon2id password hash, normalized email, email verification timestamps), player progression (`UserLevelProgress`, `UserProblemCompletion`, `XPTransaction`, streaks, achievements), social graphs (`FriendRequest`, `Friendship`, `UserBlock`), competition participation/standings, optional uploaded avatar images, anonymized `/24` IPv4 session prefixes (`UserSession`), and connected external handles (`LeetCode`, `Codeforces`).
- **Verification Methodology**:
  - **Codeforces**: Uses read-only public Codeforces API endpoints (`user.info`, `user.rating`, `user.status`).
  - **LeetCode & Chrome Extension**: Uses explicit user-confirmed completions inside the Chrome extension (`USER_CONFIRMED`). Never scrapes LeetCode HTML/GraphQL or collects user cookies/passwords.
- **Privacy Controls**: Users manage visibility (`PUBLIC`, `FRIENDS_ONLY`, `PRIVATE`), leaderboard opt-out, friend activity visibility, notification preferences, active refresh session revocation, extension revocation, JSON data export (`GET /api/v1/users/me/export`), and permanent self-service account deletion (`POST /api/v1/users/me/delete`).

## 2. Data Retention & Controlled Account Deletion Policy

- **Self-Service Deletion Workflow**: Requires current password verification and typed confirmation (`DELETE MY ACCOUNT`).
- **Immediate Erasure / Anonymization**: Deletes/disconnects platform handles, deletes uploaded avatar files from S3/storage, deletes friend links/requests/blocks/activity events/notifications/leaderboard snapshots, revokes all web & Chrome extension sessions immediately, removes email/bio/passwordHash, and sets `deletedAt` + anonymized handle (`deleted_<id>`).
- **Retained Integrity Records**: Non-personal ledger references (`XPTransaction`, `AdminAuditLog`, moderation review history) retain referential consistency without storing personal contact details.

## 3. Cookie Policy

- Uses a single strictly necessary first-party `HttpOnly`, `Secure` cookie (`cc_refresh_token`, path `/api/v1/auth`) for rotating authentication sessions. Zero third-party advertising trackers.

## 4. Terms of Service & Competition Fair-Play Rules

- Honest segregation between `Codeforces Official API Verified` (`PLATFORM_VERIFIED`) and `Honor System (Self-Reported)` (`USER_CONFIRMED`) completions on problem logs and contest standings.
- Abuse, automated spoofing, or spam reports are triaged by `ADMIN` moderators with immutable audit log entries.
