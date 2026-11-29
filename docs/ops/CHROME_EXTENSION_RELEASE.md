# CodeCrush Chrome Extension Production Release Guide

## 1. Security & Privacy Architecture Verified

- **Manifest Version**: Manifest V3 (`apps/extension/public/manifest.json`), version `0.2.0`.
- **Minimal Permissions**: Strictly `activeTab` and `storage`. Zero host permissions (`*://leetcode.com/*`), zero `cookies` permission, zero background tab tracking, zero DOM/GraphQL scraping.
- **Workflow Integrity**: Users explicitly open CodeCrush Challenge Launches on CodeCrush, solve on LeetCode, open the CodeCrush Companion popup, verify the active tab URL matches the launched slug, and click **"I GOT ACCEPTED"** (`USER_CONFIRMED`). CodeCrush never prompts for LeetCode credentials or session cookies.
- **Production Bundle Hardening**:
  - Building via `pnpm --filter @codecrush/extension package:store` enforces `VITE_EXTENSION_ALLOW_CUSTOM_API=false`, removes `http://localhost:3001` references cleanly (validated automatically by `apps/extension/scripts/package-extension.mjs`), and enforces HTTPS API endpoints.
  - Refresh tokens rotate via `/api/v1/extensions/refresh` and can be revoked per installation or globally from **Settings -> Revoke All Extensions**.

## 2. Reproducible Production Build Command

Set the production HTTPS API URL and generate `apps/extension/release/codecrush-companion-v0.2.0.zip`:

**Windows PowerShell:**

```powershell
$env:VITE_API_BASE_URL = "https://api.codecrush.example/api/v1"
pnpm --filter @codecrush/extension package:store
```

**Linux / macOS Shell:**

```bash
VITE_API_BASE_URL="https://api.codecrush.example/api/v1" pnpm --filter @codecrush/extension package:store
```

## 3. Chrome Web Store Listing Copy & Justification

- **Store Title**: `CodeCrush Companion`
- **Short Summary (<= 132 chars)**: `Pair your browser with CodeCrush and confirm self-reported LeetCode challenge completions on your coding adventure map.`
- **Permissions Justification**:
  - `activeTab`: Reads only the current active tab URL at the moment the user opens the extension popup so CodeCrush can match a launched problem slug without scanning background tabs.
  - `storage`: Persists the user-paired device installation identifier and rotating CodeCrush extension access/refresh tokens locally inside `chrome.storage.local`.
- **Privacy Policy URL**: `https://codecrush.example/privacy`

## 4. Visual Store Assets Checklist (Manual Operator Action Required)

- [ ] `128x128` PNG store icon (transparent background, crisp CodeCrush compass emblem)
- [ ] `440x280` Small Promo Tile PNG
- [ ] `1280x800` or `640x400` Screenshots (3–5 frames showing Pairing screen, Active LeetCode tab confirmation, and Disconnected/Revoked state)
- [ ] Published Chrome Web Store Extension ID recorded into backend env `CHROME_EXTENSION_ALLOWED_IDS=<32-char-id>` after store approval!

## 5. Operator Store Submission & Update Process

1. **DO NOT** publish automatically without explicit operator sign-off.
2. Upload `apps/extension/release/codecrush-companion-v0.2.0.zip` in the Chrome Web Store Developer Dashboard.
3. Submit Privacy Disclosures matching `docs/legal/LEGAL_AND_DATA_POLICIES.md`.
4. After Google reviews and assigns the permanent 32-character Extension ID, set `chrome_extension_allowed_ids = "<assigned_id>"` in `infra/terraform/environments/production/terraform.tfvars` and apply API env config update.
5. For future releases: increment `version` in `apps/extension/public/manifest.json`, run `package:store`, verify in unpacked Developer Mode against staging, and upload the new ZIP.
