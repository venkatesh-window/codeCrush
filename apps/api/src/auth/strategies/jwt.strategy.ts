import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { UserRole } from '@codecrush/shared';
import type { AppEnv } from '../../config/env.validation';
import { AuthRepository } from '../auth.repository';
import type { AccessTokenPayload, AuthenticatedRequestUser } from '../auth.types';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(ConfigService) config: ConfigService<AppEnv, true>,
    @Inject(AuthRepository) private readonly authRepository: AuthRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_ACCESS_SECRET', { infer: true }),
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthenticatedRequestUser> {
    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException('Invalid authentication token');
    }

    const user = await this.authRepository.findUserById(payload.sub);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email) {
      throw new UnauthorizedException('Account not found or inactive');
    }

    return {
      id: user.id,
      ...(payload.sid ? { sessionId: payload.sid } : {}),
      username: user.username,
      email: user.email,
      role: (user.role ?? 'USER') as UserRole,
    };
  }
}
