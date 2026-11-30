import * as React from 'react';
import { Link } from 'react-router';
import { Scale, Shield, FileText, Trophy, LifeBuoy, Cookie } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@codecrush/ui';

export type LegalTopic = 'privacy' | 'terms' | 'cookies' | 'rules' | 'support';

const POLICY_SECTIONS: Record<
  LegalTopic,
  {
    title: string;
    subtitle: string;
    updated: string;
    sections: Array<{ heading: string; body: string }>;
  }
> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How CodeCrush collects, stores, verifies, and deletes player account data.',
    updated: 'Last updated: November 29, 2026',
    sections: [
      {
        heading: '1. Independence from External Platforms',
        body: 'CodeCrush is an independent coding progression platform and is not affiliated with, sponsored by, or endorsed by LeetCode or Codeforces. CodeCrush never asks for your LeetCode or Codeforces passwords or browser session cookies.',
      },
      {
        heading: '2. Data Collected',
        body: 'We store your registration email, username, display settings, Argon2id password hash, problem completions, XP transactions, streaks, achievements, friendships, competition standings, and optional uploaded avatars.',
      },
      {
        heading: '3. External Platform Verification',
        body: 'Codeforces and LeetCode usernames use read-only public submission metadata for automated post-launch verification without browser extensions, cookies, or passwords. Direct Honor System / optional Chrome extension confirmations record explicit user-confirmed completions when requested.',
      },
      {
        heading: '4. Visibility, Export & Account Deletion',
        body: 'You can set profile visibility (Public, Friends Only, Private), opt out of global leaderboards, disconnect platform handles, revoke browser extension sessions, download your JSON data archive, or delete your account from Settings.',
      },
      {
        heading: '5. Retention Basis',
        body: 'Upon self-service account deletion, profile identifiers, emails, uploaded avatars, sessions, and social links are wiped or anonymized immediately. Non-identifying integrity audit references and moderation records required for abuse prevention may be retained without personal contact details.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    subtitle: 'Acceptable use, account responsibilities, and platform fairness rules.',
    updated: 'Last updated: November 29, 2026',
    sections: [
      {
        heading: '1. Account Conduct',
        body: 'You are responsible for safeguarding your password, email recovery access, and paired extension installations. Account sharing, automated submission spoofing, or falsifying LeetCode confirmations may lead to competition suspension or completion rejection.',
      },
      {
        heading: '2. External Services',
        body: 'Problem links open external third-party platforms (LeetCode and Codeforces) governed by their own respective terms and service availability.',
      },
      {
        heading: '3. Gamification & Rewards Integrity',
        body: 'XP awards, stars, achievements, and leaderboard rankings are computed exclusively server-side through the immutable XP ledger and may be reconciled if a completion is flagged or invalidated.',
      },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    subtitle: 'Strict first-party session cookies used for secure authentication.',
    updated: 'Last updated: November 29, 2026',
    sections: [
      {
        heading: '1. Essential Session Cookie',
        body: 'CodeCrush uses a single strictly necessary HttpOnly, Secure cookie (cc_refresh_token) scoped to /api/v1/auth to rotate short-lived authentication sessions without exposing refresh tokens to browser JavaScript.',
      },
      {
        heading: '2. No Third-Party Ad Trackers',
        body: 'CodeCrush does not load advertising pixels or cross-site tracking cookies. Local theme and demo sandbox preferences remain strictly inside browser storage.',
      },
    ],
  },
  rules: {
    title: 'Community Guidelines & Competition Rules',
    subtitle: 'Fair play standards across friends, leaderboards, competitions, and tournaments.',
    updated: 'Last updated: November 29, 2026',
    sections: [
      {
        heading: '1. Official Verification vs Honor System',
        body: 'Competitions clearly label verification policies. Codeforces Verified contests accept only Codeforces API submissions created inside the contest window by your linked handle. LeetCode Honor System contests rely on explicit self-reporting and separate prize eligibility accordingly.',
      },
      {
        heading: '2. Anti-Abuse & Moderation',
        body: 'Harassment, impersonation, spam friend requests, or fabricated completion claims can be reported via player profiles. Administrators review moderation reports and log all competition or XP adjustments inside the audit log.',
      },
      {
        heading: '3. Tie-Breaking & Standings',
        body: 'Standings rank by verification category, total points, solved count, lower penalty minutes, and earliest final accepted timestamp.',
      },
    ],
  },
  support: {
    title: 'Contact & Support',
    subtitle: 'Account recovery, bug reports, extension pairing help, and privacy requests.',
    updated: 'Last updated: November 29, 2026',
    sections: [
      {
        heading: '1. Self-Service Account Controls',
        body: 'You can reset forgotten passwords at /forgot-password, verify or change email addresses, inspect and revoke active login sessions, export your profile archive, or delete your account directly from Settings.',
      },
      {
        heading: '2. Operator Support Channels',
        body: 'Configure your production support mailbox (for example support@codecrush.example) via deployment branding docs before public launch. For moderation appeals, provide your username and competition slug.',
      },
    ],
  },
};

export function LegalPolicyPage({ topic }: { topic: LegalTopic }) {
  const doc = POLICY_SECTIONS[topic];
  const Icon =
    topic === 'privacy'
      ? Shield
      : topic === 'terms'
        ? Scale
        : topic === 'cookies'
          ? Cookie
          : topic === 'rules'
            ? Trophy
            : LifeBuoy;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            <Icon className="h-7 w-7 text-[var(--action-primary)]" aria-hidden="true" />
            <span>{doc.title}</span>
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">{doc.subtitle}</p>
          <p className="text-xs text-[var(--text-muted)]">{doc.updated}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link to="/privacy">
            <Button size="sm" variant={topic === 'privacy' ? 'primary' : 'outline'}>
              Privacy
            </Button>
          </Link>
          <Link to="/terms">
            <Button size="sm" variant={topic === 'terms' ? 'primary' : 'outline'}>
              Terms
            </Button>
          </Link>
          <Link to="/cookies">
            <Button size="sm" variant={topic === 'cookies' ? 'primary' : 'outline'}>
              Cookies
            </Button>
          </Link>
          <Link to="/rules">
            <Button size="sm" variant={topic === 'rules' ? 'primary' : 'outline'}>
              Rules
            </Button>
          </Link>
          <Link to="/support">
            <Button size="sm" variant={topic === 'support' ? 'primary' : 'outline'}>
              Support
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Policy Details</span>
          </CardTitle>
          <CardDescription>
            Independent competitive coding progression platform documentation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {doc.sections.map((section) => (
            <section key={section.heading} className="space-y-1.5">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">{section.heading}</h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{section.body}</p>
            </section>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
