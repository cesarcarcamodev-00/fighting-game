import { ADVANCED } from '../tutorial/lessons';
import type { Tutorial } from '../tutorial/tutorial';

const SEEN = 'skybreak.tutorial';

export interface CoachActions {
  /** The main button: start the lesson, or go and fight at the end. */
  go(): void;
  /** The other one: skip the lesson, or on to the advanced course. */
  skip(): void;
  /** Answer to the question asked on a first visit. */
  answer(learn: boolean): void;
}

/** The tutorial's card: an explanation that waits to be read, then the steps to follow. */
export class Coach {
  /** Asking a new player whether to learn first. */
  asking = false;
  private card = document.querySelector<HTMLElement>('#coach')!;
  private title = document.querySelector<HTMLElement>('#coach small')!;
  private intro = document.querySelector<HTMLElement>('#coach p')!;
  private row = document.querySelector<HTMLElement>('#coach ol')!;
  private say = document.querySelector<HTMLElement>('#coach b')!;
  private note = document.querySelector<HTMLElement>('#coach span')!;
  private go = document.querySelector<HTMLElement>('#coach-go')!;
  private skip = document.querySelector<HTMLElement>('#coach-skip')!;
  private question = document.querySelector<HTMLElement>('#welcome')!;
  private names = '';

  constructor(private actions: CoachActions) {
    this.go.addEventListener('click', () => {
      this.go.blur();
      actions.go();
    });
    this.skip.addEventListener('click', () => {
      this.skip.blur();
      actions.skip();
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

  update(tutorial: Tutorial, keyboard: boolean) {
    const { active, finished, briefing, index, course, lesson, reps, goal, note, step } = tutorial;
    this.card.hidden = !active;
    document.body.classList.toggle('tutorial', active);
    if (!active) return;
    const w = tutorial.words();
    const set = (node: HTMLElement, text: string) => {
      if (node.textContent !== text) node.textContent = text;
    };
    const advanced = course === ADVANCED;
    this.card.classList.toggle('briefing', briefing);
    this.card.classList.toggle('now', !briefing && !!step.now);
    if (finished) {
      set(this.title, 'All done');
      set(this.intro, `You know how to fight. Remember: hit twice after every chase, then ${w.dash} to chase again.`);
    } else {
      const count = goal > 1 && !briefing ? `  ·  try ${Math.min(goal, reps + 1)} of ${goal}` : '';
      set(this.title, `${index + 1} of ${course.length}  ·  ${lesson.title}${count}`);
      set(this.intro, lesson.intro(w));
    }
    this.steps(finished ? [] : lesson.row(w), briefing ? -1 : step.at);
    set(this.say, step.say);
    set(this.note, note);
    const enter = keyboard ? '  (Enter)' : '';
    set(this.go, (finished ? 'Fight!' : 'Start') + enter);
    set(this.skip, finished ? 'Advanced moves' : 'Skip');
    this.go.hidden = !briefing;
    this.skip.hidden = finished && advanced;
  }

  /** The whole sequence, with what is done ticked and what is next marked. */
  private steps(names: string[], at: number) {
    const id = names.join('|');
    if (id !== this.names) {
      this.names = id;
      this.row.replaceChildren(...names.map((name) => Object.assign(document.createElement('li'), { textContent: name })));
    }
    [...this.row.children].forEach((node, i) => {
      node.classList.toggle('done', i < at);
      node.classList.toggle('next', i === at);
    });
  }

  private answer(learn: boolean) {
    this.asking = false;
    this.question.hidden = true;
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      // Nothing to remember it with.
    }
    this.actions.answer(learn);
  }
}
