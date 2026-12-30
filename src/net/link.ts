/** No letters or digits that are easily mistaken for one another. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const LENGTH = 10;
const MINE = 'skybreak.room';
const KEY = 'skybreak.key';

const random = (length: number) => [...crypto.getRandomValues(new Uint32Array(length))].map((n) => LETTERS[n % LETTERS.length]).join('');
const read = (store: () => Storage, key: string) => {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
};
const write = (store: () => Storage, key: string, value: string) => {
  try {
    store().setItem(key, value);
  } catch {
    // Without storage the link in the address bar still works.
  }
};

/** The room this page was opened for, if any. */
export const roomInUrl = () => {
  const code = new URLSearchParams(location.search).get('room')?.toLowerCase() ?? '';
  return /^[a-z0-9]{6,24}$/.test(code) ? code : null;
};

/** This player's own room. The same one every time, so a link once shared stays good. */
export const myRoom = (fresh = false) => {
  const kept = fresh ? null : read(() => localStorage, MINE);
  if (kept) return kept;
  const code = random(LENGTH);
  write(() => localStorage, MINE, code);
  return code;
};
export const isMine = (code: string) => read(() => localStorage, MINE) === code;

/** Survives a reload, but differs between tabs. */
export const myKey = () => {
  const kept = read(() => sessionStorage, KEY);
  if (kept) return kept;
  const key = random(16);
  write(() => sessionStorage, KEY, key);
  return key;
};

export const linkTo = (code: string) => `${location.origin}${location.pathname}?room=${code}`;

/** Keeps the room in the address bar, so a reload or a restored tab comes back to it. */
export const showInUrl = (code: string | null) => history.replaceState(null, '', code ? linkTo(code) : location.pathname);
