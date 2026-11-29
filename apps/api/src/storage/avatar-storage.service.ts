import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../config/env.validation';

export const AVATAR_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/i;

export interface StoredAvatarObject {
  filename: string;
  storageKey: string;
  publicUrl: string;
  driver: 'local' | 's3';
}

export interface LoadedAvatarBytes {
  buffer: Buffer;
  contentType: string;
  cacheControl: string;
}

@Injectable()
export class AvatarStorageService {
  private readonly logger = new Logger(AvatarStorageService.name);
  private readonly driver: 'local' | 's3';
  private readonly uploadRoot: string;
  private readonly bucketName?: string;
  private readonly region: string;
  private readonly s3Prefix: string;
  private readonly s3PublicBaseUrl?: string;
  private readonly signedUrlTtlSeconds: number;
  private readonly s3Client?: S3Client;

  constructor(@Inject(ConfigService) config: ConfigService<AppEnv, true>) {
    this.driver = config.get('AVATAR_STORAGE_DRIVER', { infer: true });
    this.uploadRoot = path.resolve(process.cwd(), config.get('UPLOAD_DIR', { infer: true }));
    this.bucketName = config.get('S3_BUCKET_NAME', { infer: true });
    this.region = config.get('S3_REGION', { infer: true });
    this.s3Prefix = config.get('S3_AVATAR_PREFIX', { infer: true }).replace(/^\/+|\/+$/g, '');
    this.s3PublicBaseUrl = config.get('S3_PUBLIC_BASE_URL', { infer: true });
    this.signedUrlTtlSeconds = config.get('S3_SIGNED_URL_TTL_SECONDS', { infer: true });

    if (this.driver === 's3') {
      const endpoint = config.get('S3_ENDPOINT', { infer: true });
      const forcePathStyle = Boolean(config.get('S3_FORCE_PATH_STYLE', { infer: true }));
      this.s3Client = new S3Client({
        region: this.region,
        ...(endpoint ? { endpoint } : {}),
        ...(forcePathStyle ? { forcePathStyle: true } : {}),
      });
    }
  }

  getDriver(): 'local' | 's3' {
    return this.driver;
  }

  resolveContentType(filename: string): string {
    const base = path.basename(filename);
    if (!AVATAR_FILENAME_REGEX.test(base)) {
      throw new NotFoundException('Avatar file not found.');
    }
    const lower = base.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    return 'image/jpeg';
  }

  async saveAvatar(buffer: Buffer, ext: 'png' | 'jpg' | 'webp'): Promise<StoredAvatarObject> {
    const filename = `${randomUUID()}.${ext}`;
    const contentType = this.resolveContentType(filename);

    if (this.driver === 's3') {
      if (!this.s3Client || !this.bucketName) {
        throw new Error('S3 avatar storage selected without S3_BUCKET_NAME.');
      }
      const objectKey = `${this.s3Prefix}/${filename}`;
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: objectKey,
          Body: buffer,
          ContentType: contentType,
          ContentDisposition: 'inline',
          CacheControl: 'public, max-age=86400',
          ServerSideEncryption: 'AES256',
        }),
      );

      const publicUrl = this.s3PublicBaseUrl
        ? `${this.s3PublicBaseUrl}/${objectKey}`
        : `/api/v1/users/avatars/${filename}`;

      return {
        filename,
        storageKey: objectKey,
        publicUrl,
        driver: 's3',
      };
    }

    await mkdir(this.uploadRoot, { recursive: true });
    const destinationPath = path.join(this.uploadRoot, filename);
    await writeFile(destinationPath, buffer);

    return {
      filename,
      storageKey: filename,
      publicUrl: `/api/v1/users/avatars/${filename}`,
      driver: 'local',
    };
  }

  async loadAvatar(filename: string): Promise<LoadedAvatarBytes> {
    const base = path.basename(filename);
    const contentType = this.resolveContentType(base);

    if (this.driver === 's3') {
      if (!this.s3Client || !this.bucketName) {
        throw new NotFoundException('Avatar storage unavailable.');
      }
      const objectKey = `${this.s3Prefix}/${base}`;
      try {
        const res = await this.s3Client.send(
          new GetObjectCommand({
            Bucket: this.bucketName,
            Key: objectKey,
          }),
        );
        const bytes = await res.Body?.transformToByteArray();
        if (!bytes) {
          throw new NotFoundException('Avatar file not found.');
        }
        return {
          buffer: Buffer.from(bytes),
          contentType: res.ContentType ?? contentType,
          cacheControl: 'public, max-age=86400',
        };
      } catch (err) {
        if (err instanceof NotFoundException) throw err;
        throw new NotFoundException('Avatar file not found.');
      }
    }

    const filePath = path.join(this.uploadRoot, base);
    try {
      const buffer = await readFile(filePath);
      return {
        buffer,
        contentType,
        cacheControl: 'public, max-age=86400',
      };
    } catch {
      throw new NotFoundException('Avatar file not found.');
    }
  }

  async createSignedReadUrl(filename: string): Promise<string | null> {
    if (this.driver !== 's3' || !this.s3Client || !this.bucketName) {
      return null;
    }
    const base = path.basename(filename);
    this.resolveContentType(base);
    const objectKey = `${this.s3Prefix}/${base}`;
    return getSignedUrl(
      this.s3Client,
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: objectKey,
      }),
      { expiresIn: this.signedUrlTtlSeconds },
    );
  }

  async deleteAvatar(params: {
    storageKey?: string | null;
    avatarUrl?: string | null;
  }): Promise<void> {
    const candidateFromUrl = params.avatarUrl?.split('/').pop()?.split('?')[0];
    const filename =
      params.storageKey?.split('/').pop() ??
      (candidateFromUrl && AVATAR_FILENAME_REGEX.test(candidateFromUrl) ? candidateFromUrl : null);

    if (!filename || !AVATAR_FILENAME_REGEX.test(filename)) {
      return;
    }

    if (this.driver === 's3' && this.s3Client && this.bucketName) {
      const key =
        params.storageKey && params.storageKey.includes('/')
          ? params.storageKey
          : `${this.s3Prefix}/${filename}`;
      try {
        await this.s3Client.send(
          new DeleteObjectCommand({
            Bucket: this.bucketName,
            Key: key,
          }),
        );
      } catch (err) {
        this.logger.warn(
          JSON.stringify({
            event: 's3_avatar_delete_failed',
            key,
            error: err instanceof Error ? err.message : 'S3 error',
          }),
        );
      }
      return;
    }

    const candidatePath = path.join(this.uploadRoot, filename);
    try {
      await unlink(candidatePath);
    } catch {
      // Ignore missing local files cleanly.
    }
  }
}
