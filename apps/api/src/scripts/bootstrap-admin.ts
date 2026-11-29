import { createInterface } from 'node:readline/promises';
import { LevelStatus, PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { PasswordSchema, UsernameSchema } from '@codecrush/shared';
import { z } from 'zod';

const EmailSchema = z.string().trim().email().toLowerCase();

const DISALLOWED_PLACEHOLDER_PASSWORDS = new Set([
  'ChangeMeBeforeUse123!',
  'Password123!',
  'Admin123!',
  'admin123',
  'changeme123',
]);

function parseArgs(argv: string[]): { flags: Record<string, string>; booleans: Set<string> } {
  const flags: Record<string, string> = {};
  const booleans = new Set<string>();
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token || !token.startsWith('--')) continue;
    const eqIndex = token.indexOf('=');
    if (eqIndex > 2) {
      flags[token.slice(2, eqIndex)] = token.slice(eqIndex + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      flags[key] = next;
      i += 1;
    } else {
      booleans.add(key);
    }
  }
  return { flags, booleans };
}

async function readPasswordFromStdin(): Promise<string> {
  const rl = createInterface({ input: process.stdin, terminal: false });
  for await (const line of rl) {
    rl.close();
    return line.trim();
  }
  return '';
}

async function main() {
  const { flags, booleans } = parseArgs(process.argv.slice(2));
  const emailRaw = flags.email ?? process.env.ADMIN_BOOTSTRAP_EMAIL ?? '';
  const usernameRaw = flags.username ?? process.env.ADMIN_BOOTSTRAP_USERNAME ?? '';
  const confirmPromote = booleans.has('confirm-promote') || flags['confirm-promote'] === 'true';

  if (!emailRaw) {
    throw new Error('Missing admin email. Pass --email=<email> or set ADMIN_BOOTSTRAP_EMAIL.');
  }

  const email = EmailSchema.parse(emailRaw);
  const prisma = new PrismaClient();

  try {
    const existingByEmail = await prisma.user.findUnique({ where: { email } });
    if (existingByEmail) {
      if (existingByEmail.isDemo || existingByEmail.deletedAt) {
        throw new Error('Cannot promote a demo or deleted account to ADMIN.');
      }

      if (!confirmPromote) {
        throw new Error(
          `Existing user ${existingByEmail.username} found. Re-run with --confirm-promote to authorize ADMIN promotion.`,
        );
      }

      const updated = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: { role: UserRole.ADMIN },
      });

      await prisma.adminAuditLog.create({
        data: {
          actorId: updated.id,
          action: 'ADMIN_BOOTSTRAPPED',
          entityType: 'USER',
          entityId: updated.id,
          summary: `Promoted existing account ${updated.username} (${updated.email}) to ADMIN`,
        },
      });

      console.info(`Promoted user ${updated.username} (${updated.email}) to ADMIN.`);
      return;
    }

    if (!usernameRaw) {
      throw new Error(
        'Creating a new ADMIN account requires --username=<username> or ADMIN_BOOTSTRAP_USERNAME.',
      );
    }
    const username = UsernameSchema.parse(usernameRaw);

    let passwordRaw = flags.password ?? process.env.ADMIN_BOOTSTRAP_PASSWORD ?? '';
    if (booleans.has('password-stdin')) {
      passwordRaw = await readPasswordFromStdin();
    }

    if (!passwordRaw) {
      throw new Error(
        'Creating a new ADMIN account requires --password-stdin, --password=<strongPassword>, or ADMIN_BOOTSTRAP_PASSWORD.',
      );
    }

    if (DISALLOWED_PLACEHOLDER_PASSWORDS.has(passwordRaw)) {
      throw new Error('Refusing known placeholder password for ADMIN bootstrap.');
    }

    const password = PasswordSchema.parse(passwordRaw);
    const existingByUsername = await prisma.user.findUnique({ where: { username } });
    if (existingByUsername) {
      throw new Error(`Username "${username}" is already in use by another account.`);
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    const createdAdmin = await prisma.$transaction(async (tx) => {
      const admin = await tx.user.create({
        data: {
          email,
          emailVerifiedAt: new Date(),
          username,
          displayName: username,
          passwordHash,
          role: UserRole.ADMIN,
          avatar: 'compass-fox',
          totalXP: 0,
          currentLevel: 1,
          completedLevels: 0,
          streakDays: 0,
          isDemo: false,
        },
      });

      const level1 = await tx.level.findUnique({ where: { id: 'level-1' } });
      if (level1) {
        await tx.userLevelProgress.create({
          data: {
            userId: admin.id,
            levelId: level1.id,
            status: LevelStatus.CURRENT,
            stars: 0,
          },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          actorId: admin.id,
          action: 'ADMIN_BOOTSTRAPPED',
          entityType: 'USER',
          entityId: admin.id,
          summary: `Created initial ADMIN account ${admin.username} (${admin.email})`,
        },
      });

      return admin;
    });

    console.info(`Created ADMIN account ${createdAdmin.username} (${createdAdmin.email}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Admin bootstrap failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
