/**
 * Single bcrypt cost factor for every password hash in the app (seed
 * accounts, admin-created users, self-service password resets). Used to
 * live as three different hardcoded numbers (10 in seed.ts, 12 everywhere
 * else) — see ROADMAP.md P7.
 */
export const BCRYPT_COST = 12;
