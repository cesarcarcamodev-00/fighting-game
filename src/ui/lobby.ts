import type { RoomStatus } from '../net/room';

export interface LobbyActions {
  onChange(open: boolean): void;
  leave(): void;
  /** Gives up the current link for a new one. */
  renew(): void;
}

const INVITE = 'Fight me in Skybreak! Tap to join:';

/** The screen for inviting a friend, and for waiting on one. */
export class Lobby {
  open = false;
  private root = document.querySelector<HTMLElement>('#lobby')!;
  private title = document.querySelector<HTMLElement>('#lobby h1')!;
  private status = document.querySelector<HTMLElement>('#lobby-status')!;
  private link = document.querySelector<HTMLInputElement>('#lobby-link')!;
  private invite = document.querySelector<HTMLElement>('#lobby-invite')!;
  private share = document.querySelector<HTMLElement>('#lobby-share')!;
  private whatsapp = document.querySelector<HTMLAnchorElement>('#lobby-whatsapp')!;
  private copy = document.querySelector<HTMLElement>('#lobby-copy')!;
  private mine = true;

  constructor(private actions: LobbyActions) {
    this.share.hidden = !navigator.share;
    this.share.addEventListener('click', () => {
      // Closing the share sheet without choosing anything is reported as an error.
      navigator.share({ title: 'Skybreak', text: INVITE, url: this.link.value }).catch(() => {});
    });
    this.copy.addEventListener('click', () => void this.copyLink());
    this.link.addEventListener('focus', () => this.link.select());
    document.querySelector('#lobby-practise')!.addEventListener('click', () => this.hide());
    document.querySelector('#lobby-renew')!.addEventListener('click', () => actions.renew());
    document.querySelector('#lobby-leave')!.addEventListener('click', () => {
      actions.leave();
      this.hide();
    });
  }

  show(url: string, mine: boolean) {
    this.mine = mine;
    this.link.value = url;
    this.whatsapp.href = `https://wa.me/?text=${encodeURIComponent(`${INVITE} ${url}`)}`;
    this.title.textContent = mine ? 'PLAY A FRIEND' : 'JOINING A FRIEND';
    this.invite.hidden = !mine;
    this.copy.textContent = 'Copy link';
    if (this.open) return;
    this.open = true;
    this.root.hidden = false;
    this.actions.onChange(true);
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
    this.actions.onChange(false);
  }

  reflect(status: RoomStatus) {
    const waiting = this.mine
      ? 'Waiting for your friend. The fight starts by itself when they open the link.'
      : 'Looking for your friend. They need the game open too; the fight starts by itself.';
    this.status.textContent = {
      looking: waiting,
      connected: 'Connected!',
      full: 'Two people are already playing in this room. You will join when a place opens up.',
      outdated: 'One of you has an older version. Both of you: reload the page.',
      blocked: 'Found your friend, but one of your networks blocks direct connections. Try Wi-Fi instead of mobile data, or the other way round.',
      offline: 'Could not go online. Check your connection, then reload the page.',
    }[status];
    this.status.classList.toggle('trouble', ['full', 'outdated', 'blocked', 'offline'].includes(status));
  }

  private async copyLink() {
    try {
      await navigator.clipboard.writeText(this.link.value);
    } catch {
      this.link.select();
      document.execCommand('copy');
    }
    this.copy.textContent = 'Copied!';
  }
}
