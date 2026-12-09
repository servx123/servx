import { ConfigService } from '@nestjs/config';

// Refuses to start with a short or guessable signing key. Staff tokens depend on it.
export function jwtSecret(config: ConfigService): string {
  const secret = config.getOrThrow<string>('JWT_SECRET');
  if (secret.length < 32) {
    throw new Error(
      'JWT_SECRET is too short. Set a random value of at least 32 characters in .env, then restart.',
    );
  }
  return secret;
}
