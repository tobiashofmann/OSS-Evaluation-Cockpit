// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Counting people who appear as account (who merged) and as committer (name and e-mail): GitLab does not link a commit
 * to an account, so the same person is recognized by name and e-mail. In doubt two entries count as one person,
 * because rule29 asks for a minimum number of people.
 */

/** A user who merged a merge request. */
export interface Account {
  username: string;
  /** Display name, if the API gave one. */
  name?: string;
}

/** The committer of a commit; at least one field is set. */
export interface Committer {
  name?: string;
  email?: string;
}

interface Person {
  label: string;
  account: boolean;
  keys: Set<string>;
}

const key = (kind: 'name' | 'email' | 'login', value: string | undefined): string[] => (value?.trim() ? [`${kind}:${value.trim().toLowerCase()}`] : []);

/**
 * The distinct people behind merges and commits. A committer is an account if the committer name equals its user name or
 * display name, or the part of the e-mail before `@` equals its user name. Committers are the same person if they share
 * the name or the e-mail. Two accounts are never joined.
 * @param accounts users who merged
 * @param committers committers of commits
 * @returns one label per person: the user name, else the e-mail, else the name
 */
export function distinctPeople(accounts: readonly Account[], committers: readonly Committer[]): string[] {
  const people: Person[] = [];
  /** Adds an entry to the first person with one of the `match` keys; other matching committers are joined too. */
  const add = (label: string, account: boolean, keys: string[], match: string[]): void => {
    // Accounts are added first, so a matching account is always the first match.
    const [first, ...rest] = people.filter((p) => match.some((k) => p.keys.has(k)));
    if (!first) {
      people.push({ label, account, keys: new Set(keys) });
      return;
    }
    const joined = rest.filter((p) => !p.account);
    for (const k of [...keys, ...joined.flatMap((p) => [...p.keys])]) first.keys.add(k);
    for (const p of joined) people.splice(people.indexOf(p), 1);
  };
  for (const a of accounts) {
    const keys = [...key('login', a.username), ...key('name', a.username), ...key('name', a.name)];
    add(a.username, true, keys, key('login', a.username));
  }
  for (const c of committers) {
    const label = c.email || c.name;
    if (!label) continue;
    const keys = [...key('name', c.name), ...key('email', c.email)];
    // The local part of the address only finds an account; it never joins two committers.
    add(label, false, keys, [...keys, ...key('login', c.email?.split('@')[0])]);
  }
  return people.map((p) => p.label);
}
