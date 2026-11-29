import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import {
  AchievementCategory,
  CompetitionParticipantStatus,
  CompletionVerificationStatus,
  Difficulty,
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  UserNotificationType,
  VerificationMethod,
  XPTransactionType,
  type DeleteAccountInput,
  type UpdateProfileInput,
  type UserDataExportBundle,
  type UserProfile,
} from '@codecrush/shared';
import {
  PlatformConnectionStatus as PrismaConnectionStatus,
  PlatformSyncStatus as PrismaSyncStatus,
  ProfileVisibility as PrismaVisibility,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { AvatarStorageService, type LoadedAvatarBytes } from '../storage/avatar-storage.service';
import { mapUserToProfile } from './user-profile.mapper';
import { UsersRepository } from './users.repository';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export function detectImageExtensionFromMagicBytes(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length >= 8) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return 'png';
    }
  }

  if (buffer.length >= 3) {
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'jpg';
    }
  }

  if (buffer.length >= 12) {
    // WebP: RIFF....WEBP
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'webp';
    }
  }

  return null;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @Inject(UsersRepository) private readonly usersRepository: UsersRepository,
    @Inject(AvatarStorageService) private readonly avatarStorage: AvatarStorageService,
    @Optional() @Inject(PrismaService) private readonly prisma?: PrismaService,
    @Optional() @Inject(AuditService) private readonly auditService?: AuditService,
  ) {}

  async getOwnProfile(userId: string): Promise<UserProfile> {
    const user = await this.usersRepository.findUserById(userId);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email) {
      throw new UnauthorizedException('Account not found.');
    }

    const counts = await this.usersRepository.getStatsCounts(user.id);
    return mapUserToProfile(user, counts);
  }

  async updateOwnProfile(userId: string, input: UpdateProfileInput): Promise<UserProfile> {
    const existing = await this.usersRepository.findUserById(userId);
    const deletedAt = (existing as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!existing || existing.isDemo || deletedAt || !existing.email) {
      throw new UnauthorizedException('Account not found.');
    }

    if (input.username && input.username !== existing.username) {
      const conflict = await this.usersRepository.findUserByUsername(input.username);
      if (conflict && conflict.id !== userId) {
        throw new ConflictException('This username is already taken.');
      }
    }

    const updated = await this.usersRepository.updateUserProfile(userId, {
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.avatar !== undefined ? { avatar: input.avatar } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.profileVisibility !== undefined
        ? { profileVisibility: input.profileVisibility }
        : {}),
      ...(input.showOnLeaderboard !== undefined
        ? { showOnLeaderboard: input.showOnLeaderboard }
        : {}),
      ...(input.shareActivityFeed !== undefined
        ? { shareActivityFeed: input.shareActivityFeed }
        : {}),
      ...(input.hiddenActivityTypes !== undefined
        ? { hiddenActivityTypesJson: input.hiddenActivityTypes }
        : {}),
      ...(input.notificationPrefs !== undefined
        ? { notificationPrefsJson: input.notificationPrefs }
        : {}),
    });

    const counts = await this.usersRepository.getStatsCounts(updated.id);
    return mapUserToProfile(updated, counts);
  }

  async uploadAvatar(
    userId: string,
    file: { buffer: Buffer; mimetype: string; size: number } | undefined,
  ): Promise<UserProfile> {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Please select an image file to upload.');
    }

    if (file.size > MAX_AVATAR_BYTES) {
      throw new BadRequestException('Avatar image must be 2 MB or smaller.');
    }

    const ext = detectImageExtensionFromMagicBytes(file.buffer);
    if (!ext) {
      throw new BadRequestException('Only valid PNG, JPEG, or WebP images are allowed.');
    }

    const existing = await this.usersRepository.findUserById(userId);
    const deletedAt = (existing as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!existing || existing.isDemo || deletedAt || !existing.email) {
      throw new UnauthorizedException('Account not found.');
    }

    const stored = await this.avatarStorage.saveAvatar(file.buffer, ext);

    if (existing.avatarUrl || (existing as { avatarStorageKey?: string | null }).avatarStorageKey) {
      await this.avatarStorage.deleteAvatar({
        storageKey: (existing as { avatarStorageKey?: string | null }).avatarStorageKey,
        avatarUrl: existing.avatarUrl,
      });
    }

    const updated = await this.usersRepository.updateUserProfile(userId, {
      avatarUrl: stored.publicUrl,
      avatarStorageKey: stored.storageKey,
    });

    const counts = await this.usersRepository.getStatsCounts(updated.id);
    return mapUserToProfile(updated, counts);
  }

  async removeUploadedAvatar(userId: string): Promise<UserProfile> {
    const existing = await this.usersRepository.findUserById(userId);
    const deletedAt = (existing as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!existing || existing.isDemo || deletedAt || !existing.email) {
      throw new UnauthorizedException('Account not found.');
    }

    if (existing.avatarUrl || (existing as { avatarStorageKey?: string | null }).avatarStorageKey) {
      await this.avatarStorage.deleteAvatar({
        storageKey: (existing as { avatarStorageKey?: string | null }).avatarStorageKey,
        avatarUrl: existing.avatarUrl,
      });
    }

    const updated = await this.usersRepository.updateUserProfile(userId, {
      avatarUrl: null,
      avatarStorageKey: null,
    });

    const counts = await this.usersRepository.getStatsCounts(updated.id);
    return mapUserToProfile(updated, counts);
  }

  loadAvatarFile(filename: string): Promise<LoadedAvatarBytes> {
    return this.avatarStorage.loadAvatar(filename);
  }

  async exportMyData(userId: string): Promise<UserDataExportBundle> {
    const user = await this.usersRepository.findUserById(userId);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email) {
      throw new UnauthorizedException('Account not found.');
    }

    const counts = await this.usersRepository.getStatsCounts(user.id);
    const profile = mapUserToProfile(user, counts);
    const records = await this.usersRepository.loadDataExportRecords(user.id);

    return {
      exportedAt: new Date().toISOString(),
      profile,
      platformAccounts: records.platformAccounts.map((pa) => ({
        platform: pa.platform as Platform,
        username: pa.platformUsername || null,
        connectionStatus: pa.connectionStatus as PlatformConnectionStatus,
        profileUrl: pa.profileUrl || null,
        displayName: pa.displayName,
        avatarUrl: pa.avatarUrl,
        currentRating: pa.currentRating,
        maximumRating: pa.maximumRating,
        currentRank: pa.currentRank,
        maximumRank: pa.maximumRank,
        contestCount: 0,
        lastOnlineAt: pa.lastOnlineAt?.toISOString() ?? null,
        lastProfileSyncAt: pa.lastProfileSyncAt?.toISOString() ?? null,
        lastSubmissionSyncAt: pa.lastSubmissionSyncAt?.toISOString() ?? null,
        lastSyncStatus: pa.lastSyncStatus as PlatformSyncStatus,
        lastErrorMessage: pa.lastErrorMessage,
        verifiedAt: pa.verifiedAt?.toISOString() ?? null,
        createdAt: pa.createdAt.toISOString(),
        updatedAt: pa.updatedAt.toISOString(),
      })),
      levelProgress: records.levelProgress.map((lp) => ({
        levelId: lp.levelId,
        status: lp.status as LevelStatus,
        stars: lp.stars,
        completedAt: lp.completedAt?.toISOString() ?? null,
      })),
      problemCompletions: records.problemCompletions.map((c) => ({
        id: c.id,
        problemId: c.problemId,
        problemTitle: c.problem?.title ?? c.problemId,
        platform: (c.platform ?? c.problem?.platform ?? Platform.CODEFORCES) as Platform,
        difficulty: (c.problem?.difficulty ?? Difficulty.EASY) as Difficulty,
        verificationStatus: c.verificationStatus as CompletionVerificationStatus,
        verificationMethod: (c.verificationMethod ??
          VerificationMethod.CODEFORCES_API) as VerificationMethod,
        solvedAt: c.solvedAt.toISOString(),
        submittedAt: c.submittedAt?.toISOString() ?? null,
        verifiedAt: c.verifiedAt?.toISOString() ?? null,
      })),
      xpTransactions: records.xpTransactions.map((tx) => ({
        id: tx.id,
        amount: tx.amount,
        transactionType: tx.transactionType as XPTransactionType,
        description: tx.description,
        sourceLevelId: tx.sourceLevelId,
        sourceCompletionId: tx.sourceCompletionId,
        sourceAchievementId: tx.sourceAchievementId,
        createdAt: tx.createdAt.toISOString(),
      })),
      streak: records.streak
        ? {
            currentStreak: records.streak.currentStreak,
            longestStreak: records.streak.longestStreak,
            lastActivityDate: records.streak.lastActivityDate,
            timezone: records.streak.timezone,
          }
        : null,
      achievements: records.userAchievements.map((ua) => ({
        id: ua.achievement.id,
        code: ua.achievement.code,
        name: ua.achievement.name,
        description: ua.achievement.description,
        iconKey: ua.achievement.iconKey,
        category: ua.achievement.category as AchievementCategory,
        targetValue: ua.achievement.targetValue,
        rewardXP: ua.achievement.rewardXP,
        progress: ua.progress,
        isUnlocked: ua.isUnlocked,
        unlockedAt: ua.unlockedAt?.toISOString() ?? null,
      })),
      friends: records.friendships.map((f) => {
        const peer = f.userAId === user.id ? f.userB : f.userA;
        return {
          username: peer.username,
          displayName: peer.displayName,
          connectedSince: f.createdAt.toISOString(),
        };
      }),
      competitions: records.competitionParticipants.map((cp) => ({
        competitionId: cp.competitionId,
        competitionTitle: cp.competition?.title ?? cp.competitionId,
        status: cp.status as CompetitionParticipantStatus,
        registeredAt: cp.registeredAt.toISOString(),
        joinedAt: cp.joinedAt?.toISOString() ?? null,
      })),
      notifications: records.notifications.map((n) => ({
        id: n.id,
        type: n.type as UserNotificationType,
        title: n.title,
        message: n.message,
        payload:
          n.payload && typeof n.payload === 'object' && !Array.isArray(n.payload)
            ? (n.payload as Record<string, unknown>)
            : null,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
        readAt: n.readAt?.toISOString() ?? null,
      })),
    };
  }

  async deleteMyAccount(userId: string, input: DeleteAccountInput): Promise<{ deleted: boolean }> {
    const user = await this.usersRepository.findUserById(userId);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email || !user.passwordHash) {
      throw new UnauthorizedException('Account not found.');
    }

    const validPassword = await argon2.verify(user.passwordHash, input.currentPassword);
    if (!validPassword) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    if (user.avatarUrl || (user as { avatarStorageKey?: string | null }).avatarStorageKey) {
      await this.avatarStorage.deleteAvatar({
        storageKey: (user as { avatarStorageKey?: string | null }).avatarStorageKey,
        avatarUrl: user.avatarUrl,
      });
    }

    if (!this.prisma) {
      throw new Error('PrismaService is required for account deletion.');
    }

    const now = new Date();
    const anonymizedUsername = `deleted_${randomUUID().replace(/-/g, '').slice(0, 12)}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.extensionSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.extensionPairingCode.deleteMany({ where: { userId } });
      await tx.accountActionToken.deleteMany({ where: { userId } });

      await tx.platformAccount.updateMany({
        where: { userId },
        data: {
          platformUsername: '',
          normalizedUsername: '',
          connectionStatus: PrismaConnectionStatus.DISCONNECTED,
          profileUrl: '',
          displayName: null,
          avatarUrl: null,
          currentRating: null,
          maximumRating: null,
          currentRank: null,
          maximumRank: null,
          lastOnlineAt: null,
          lastProcessedSubmissionId: null,
          lastSyncStatus: PrismaSyncStatus.NEVER_SYNCED,
        },
      });

      await tx.friendRequest.deleteMany({
        where: { OR: [{ senderId: userId }, { receiverId: userId }] },
      });
      await tx.friendship.deleteMany({
        where: { OR: [{ userAId: userId }, { userBId: userId }] },
      });
      await tx.userBlock.deleteMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      });
      await tx.socialActivityEvent.deleteMany({ where: { userId } });
      await tx.userNotification.deleteMany({ where: { userId } });
      await tx.leaderboardSnapshot.deleteMany({ where: { userId } });
      await tx.leaderboardMeta.updateMany({ data: { isDirty: true } });

      await tx.user.update({
        where: { id: userId },
        data: {
          username: anonymizedUsername,
          displayName: 'Deleted Account',
          email: null,
          pendingEmail: null,
          emailVerifiedAt: null,
          passwordHash: null,
          avatar: 'compass-fox',
          avatarUrl: null,
          avatarStorageKey: null,
          bio: null,
          profileVisibility: PrismaVisibility.PRIVATE,
          showOnLeaderboard: false,
          shareActivityFeed: false,
          deletedAt: now,
          deletionRequestedAt: now,
        },
      });
    });

    await this.auditService?.record({
      actorId: userId,
      action: 'USER_ACCOUNT_DELETED',
      entityType: 'USER',
      entityId: userId,
      summary: `User self-deleted and anonymized account PII (${anonymizedUsername}); immutable audit and ledger integrity retained.`,
    });

    this.logger.log(
      JSON.stringify({
        event: 'auth_account_deleted',
        userId,
      }),
    );

    return { deleted: true };
  }
}
