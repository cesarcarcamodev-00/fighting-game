import { LESSONS } from '../tutorial/lessons';
import type { Tutorial } from '../tutorial/tutorial';

const SEEN = 'skybreak.tutorial';

/** The tutorial's card, and the question asked on a first visit. */
export class Coach {
  /** Asking a new player whether to learn first. */
  asking = false;
  private card = document.querySelector<HTMLElement>('#coach')!;
  private title = document.querySelector<HTMLElement>('#coach small')!;
  private say = document.querySelector<HTMLElement>('#coach b')!;
  private note = document.querySelector<HTMLElement>('#coach span')!;
  private reps = document.querySelector<HTMLElement>('#coach .reps')!;
  private skip = document.querySelector<HTMLElement>('#skip')!;
  private question = document.querySelector<HTMLElement>('#welcome')!;

  constructor(
    onSkip: () => void,
    private onAnswer: (learn: boolean) => void,
  ) {
    this.skip.addEventListener('click', () => {
      this.skip.blur();
      onSkip();
    });
    document.querySelector('#welcome-learn')!.addEventListener('click', () => this.answer(true));
    document.querySelector('#welcome-fight')!.addEventListener('click', () => this.answer(false));
  }

  /** Asks once per device. */
  welcome() {
    try {
      if (localStorage.getItem(SEEN)) return;
    } catch {
      // Without storage it would ask on every visit, so it does not ask at all.
      return;
    }
    this.asking = true;
    this.question.hidden = false;
  }

  update(tutorial: Tutorial) {
    this.card.hidden = !tutorial.active;
    document.body.classList.toggle('tutorial', tutorial.active);
    if (!tutorial.active) return;
    const { finished, index, lesson, reps, note, step } = tutorial;
    const set = (node: HTMLElement, text: string) => {
      if (node.textContent !== text) node.textContent = text;
    };
    set(this.title, finished ? 'Tutorial complete. Practise as long as you like' : `${index + 1}/${LESSONS.length}  ·  ${lesson.title}`);
    set(this.say, step.say);
    set(this.note, note);
    set(this.reps, finished || lesson.goal < 2 ? '' : '●'.repeat(reps) + '○'.repeat(Math.max(0, lesson.goal - reps)));
    set(this.skip, finished ? 'Fight!' : 'Skip');
    this.card.classList.toggle('now', !!step.now);
  }

  private answer(learn: boolean) {
    this.asking = false;
    this.question.hidden = true;
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      // Nothing to remember it with.
    }
    this.onAnswer(learn);
  }
}
