import * as bcrypt from 'bcrypt';

// Shared by AuthService (login) and UserAccessService (create/update a
// user's password) so "how a password is hashed/compared" lives in exactly
// one place. Deliberately a plain function pair, not a service -- no state,
// no DI needed, and it keeps both call sites free of a cross-module
// dependency on each other just to hash a string.
const SALT_ROUNDS = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export function comparePassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
