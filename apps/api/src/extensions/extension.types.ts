export interface ExtensionAccessTokenPayload {
  sub: string;
  sid: string;
  inst: string;
  type: 'extension_access';
}

export interface ExtensionRefreshTokenPayload {
  sub: string;
  sid: string;
  inst: string;
  jti: string;
  type: 'extension_refresh';
}

export interface AuthenticatedExtensionUser {
  userId: string;
  sessionId: string;
  installationId: string;
  source: 'extension';
}
