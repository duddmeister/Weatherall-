import type { Exhibit, Kit } from '../scene/stage';
import type { AppState, ModeId } from '../state';

/** What a mode needs from the app around it. */
export interface App {
  state: AppState;
  /** Change the state; the app saves it and redraws. */
  update(change: (s: AppState) => void): void;
  /** Shared 3D materials, or null when 3D could not start. */
  kit: Kit | null;
  /** Replace everything with a state read from a backup, keeping this phone's own PIN. */
  restore(state: AppState): void;
  /** Show a one-page summary of what is on screen, to print or send. */
  summary(): void;
  /** Hand over the saved sets as a spreadsheet file. */
  exportSaved(): void;
}

/** One block of a summary page: a heading, pairs of name and value, and perhaps a note under them. */
export interface SummarySection {
  title: string;
  rows: [name: string, value: string][];
  note?: string;
}

/** One of the models being compared against, as the key over the models names it. */
export interface Compared {
  /** Its name, safe to put in markup. */
  name: string;
  /** Which of the comparisons it is, the main one 0: that decides its colour. */
  slot: number;
}

export interface Source {
  title: string;
  cite: string;
  url: string;
}

/** One thing the app can compare: its inputs, its numbers and its models. */
export interface Mode {
  readonly id: ModeId;
  readonly label: string;
  readonly views: { id: string; label: string }[];
  readonly exhibit: Exhibit | null;
  view(): string;
  setView(id: string): void;
  hint(): string;
  /** The models being compared against that the view in use shows, in the order they stand. */
  legend(): Compared[];
  /** Every comparison there is, when the view in use has room for only one of several: one is then chosen. Otherwise null. */
  choices(): Compared[] | null;
  /** Stand this one of the comparisons beside the person's own in the views that have room for only one. */
  choose(slot: number): void;
  /** A line or two saying what a picture of the comparison shows. */
  caption(): string[];
  /** Build the cards once. */
  mount(panel: HTMLElement): void;
  /** Refresh the cards and the models from the state. */
  render(): void;
  sources(): Source[];
  /** The paragraph of caveats under the sources. */
  smallPrint(): string;
  /** What a summary page should say, from the numbers as they stand. */
  summary(): SummarySection[];
}
