import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { AppEnv } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedExtensionUser, ExtensionAccessTokenPayload } from '../extension.types';

@Injectable()
export class ExtensionAuthGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { extensionUser?: AuthenticatedExtensionUser }>();

    const authHeader = request.headers.authorization;
    const match = typeof authHeader === 'string' ? /^Bearer\s+(.+)$/i.exec(authHeader) : null;
    const token = match?.[1]?.trim();

    if (!token) {
      throw new UnauthorizedException('Extension authentication token is missing.');
    }

    let payload: ExtensionAccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<ExtensionAccessTokenPayload>(token, {
        secret: this.config.get('JWT_EXTENSION_ACCESS_SECRET', { infer: true }),
      });
    } catch {
      throw new UnauthorizedException('Extension authentication token is invalid or expired.');
    }

    if (payload.type !== 'extension_access' || !payload.sub || !payload.sid || !payload.inst) {
      throw new UnauthorizedException('Malformed extension authentication token.');
    }

    const session = await this.prisma.extensionSession.findUnique({
      where: { id: payload.sid },
      include: {
        user: {
          select: {
            id: true,
            isDemo: true,
            email: true,
          },
        },
      },
    });

    const now = new Date();
    if (
      !session ||
      session.userId !== payload.sub ||
      session.installationId !== payload.inst ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now.getTime() ||
      !session.user ||
      session.user.isDemo ||
      !session.user.email
    ) {
      throw new UnauthorizedException('Extension installation session is no longer active.');
    }

    request.extensionUser = {
      userId: session.userId,
      sessionId: session.id,
      installationId: session.installationId,
      source: 'extension',
    };

    return true;
  }
}
