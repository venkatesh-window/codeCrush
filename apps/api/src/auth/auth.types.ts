import type { UserRole } from '@codecrush/shared';

export interface AccessTokenPayload {
  sub: string;
  sid?: string;
  username: string;
  email: string;
  role: UserRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  type: 'refresh';
}

export interface AuthenticatedRequestUser {
  id: string;
  sessionId?: string;
  username: string;
  email: string;
  role: UserRole;
}
