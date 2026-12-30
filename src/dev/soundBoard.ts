import { Sfx } from '../audio/sfx';

/** Every sound as the game plays it, one button each. */
const sfx = new Sfx();
const sounds: Record<string, () => void> = {
  'Light punch': () => sfx.hit('punch'),
  'Body blow': () => sfx.hit('body'),
  'Heavy hit': () => sfx.hit('heavy'),
  'Toss': () => (sfx.hit('heavy'), sfx.boom()),
  'Block': () => sfx.block(),
  'Guard pierced': () => (sfx.hit('heavy'), sfx.crack()),
  'Stance break': () => (sfx.crack(), sfx.boom()),
  'Slip': () => (sfx.vanish(), sfx.crack()),
  'Vanish': () => sfx.vanish(),
  'Heavy warning': () => sfx.tell(),
  'Light swing': () => sfx.swing(0, false, 0),
  'Heavy swing': () => sfx.swing(0, true, 0),
  'Dash': () => sfx.rush(),
  'Ground slam': () => sfx.slam(1),
  'Footstep': () => sfx.step(0.8),
};
addEventListener('pointerup', () => sfx.unlock());
addEventListener('keydown', () => sfx.unlock());
for (const [name, play] of Object.entries(sounds)) {
  const button = document.createElement('button');
  button.textContent = name;
  button.addEventListener('click', play);
  document.querySelector('div')!.append(button);
}
