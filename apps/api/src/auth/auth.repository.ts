import { Inject, Injectable } from '@nestjs/common';
import {
  AccountActionTokenPurpose,
  CompletionVerificationStatus,
  LevelStatus,
  UserRole,
  type AccountActionToken,
  type User,
  type UserSession,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findUserByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findUserByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { username } });
  }

  findUserByEmailOrUsername(identifier: string): Promise<User | null> {
    const normalized = identifier.trim();
    return this.prisma.user.findFirst({
      where: {
        isDemo: false,
        OR: [{ email: normalized.toLowerCase() }, { username: normalized }],
      },
    });
  }

  findUserById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async getUserStatsCounts(
    userId: string,
  ): Promise<{ completedLevelsCount: number; problemsSolvedCount: number }> {
    const [completedLevelsCount, problemsSolvedCount] = await Promise.all([
      this.prisma.userLevelProgress.count({
        where: { userId, status: LevelStatus.COMPLETED },
      }),
      this.prisma.userProblemCompletion.count({
        where: {
          userId,
          verificationStatus: { not: CompletionVerificationStatus.REJECTED },
        },
      }),
    ]);

    return { completedLevelsCount, problemsSolvedCount };
  }

  async createRegisteredUserWithInitialProgress(input: {
    username: string;
    email: string;
    passwordHash: string;
    displayName: string;
  }): Promise<User> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: input.username,
          email: input.email,
          passwordHash: input.passwordHash,
          displayName: input.displayName,
          role: UserRole.USER,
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
            userId: user.id,
            levelId: level1.id,
            status: LevelStatus.CURRENT,
            stars: 0,
          },
        });
      }

      return user;
    });
  }

  createSession(input: {
    id: string;
    userId: string;
    refreshTokenHash: string;
    expiresAt: Date;
    userAgent?: string | null;
    ipPrefix?: string | null;
  }): Promise<UserSession> {
    return this.prisma.userSession.create({
      data: {
        id: input.id,
        userId: input.userId,
        refreshTokenHash: input.refreshTokenHash,
        expiresAt: input.expiresAt,
        ...(input.userAgent !== undefined ? { userAgent: input.userAgent } : {}),
        ...(input.ipPrefix !== undefined ? { ipPrefix: input.ipPrefix } : {}),
      },
    });
  }

  findSessionById(sessionId: string): Promise<UserSession | null> {
    return this.prisma.userSession.findUnique({ where: { id: sessionId } });
  }

  listActiveSessionsForUser(userId: string, now = new Date()): Promise<UserSession[]> {
    return this.prisma.userSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  rotateSessionToken(input: {
    sessionId: string;
    refreshTokenHash: string;
    expiresAt: Date;
  }): Promise<UserSession> {
    return this.prisma.userSession.update({
      where: { id: input.sessionId },
      data: {
        refreshTokenHash: input.refreshTokenHash,
        expiresAt: input.expiresAt,
        lastUsedAt: new Date(),
      },
    });
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeSessionForUser(userId: string, sessionId: string): Promise<number> {
    const res = await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return res.count;
  }

  async revokeOtherSessions(userId: string, keepSessionId?: string): Promise<number> {
    const res = await this.prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(keepSessionId ? { id: { not: keepSessionId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return res.count;
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllUserAndExtensionSessions(userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      const extDelegate = (
        tx as unknown as {
          extensionSession?: {
            updateMany: (arg: {
              where: { userId: string; revokedAt: null };
              data: { revokedAt: Date };
            }) => Promise<unknown>;
          };
        }
      ).extensionSession;
      await extDelegate?.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }

  private getActionTokenDelegate() {
    return (
      this.prisma as unknown as {
        accountActionToken?: PrismaService['accountActionToken'];
      }
    ).accountActionToken;
  }

  hasAccountActionTokenSupport(): boolean {
    return Boolean(this.getActionTokenDelegate());
  }

  async issueAccountActionToken(input: {
    userId: string;
    purpose: AccountActionTokenPurpose;
    targetEmail?: string | null;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<AccountActionToken | null> {
    const delegate = this.getActionTokenDelegate();
    if (!delegate) {
      return null;
    }
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const txDelegate = (
        tx as unknown as { accountActionToken: PrismaService['accountActionToken'] }
      ).accountActionToken;
      await txDelegate.updateMany({
        where: {
          userId: input.userId,
          purpose: input.purpose,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
      return txDelegate.create({
        data: {
          userId: input.userId,
          purpose: input.purpose,
          targetEmail: input.targetEmail ?? null,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        },
      });
    });
  }

  findAccountActionTokenByHash(tokenHash: string): Promise<AccountActionToken | null> {
    const delegate = this.getActionTokenDelegate();
    if (!delegate) return Promise.resolve(null);
    return delegate.findUnique({ where: { tokenHash } });
  }

  async consumeEmailVerificationToken(tokenId: string, userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.accountActionToken.update({
        where: { id: tokenId },
        data: { consumedAt: now },
      });
      await tx.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: now },
      });
    });
  }

  async consumePasswordResetAndRevokeSessions(
    tokenId: string,
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.accountActionToken.update({
        where: { id: tokenId },
        data: { consumedAt: now },
      });
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
      });
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.extensionSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }

  async setPendingEmail(userId: string, pendingEmail: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { pendingEmail },
    });
  }

  async consumeEmailChangeAndRevokeSessions(
    tokenId: string,
    userId: string,
    newEmail: string,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.accountActionToken.update({
        where: { id: tokenId },
        data: { consumedAt: now },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          email: newEmail,
          pendingEmail: null,
          emailVerifiedAt: now,
        },
      });
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }
}
