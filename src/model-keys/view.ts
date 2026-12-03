// The key card as it draws, pure (PRD-287 US-407): its words for each state, said in words (rule
// 10.2). The form: the provider's label, the reason line, the key field (secure), the address field
// only where the provider needs one, and Save, which says "Saving…" and takes no press while the save
// is out. A refused key keeps the form with the words why; a 403 shows its sentence and no form. A key
// that passed: "<label> has a key that works.", what it did to Auto, and the agents still on a model
// that cannot run with one "Move them too", then who moved and who did not, each with why.

import type { AgentToMove, KeySaved, MoveAnswer } from './answers';
import { canSave, shownSentence, type KeyCardState, type MoveState } from './card-state';
import type { KeyCardRow } from './rows';
import { KEY_CARD_COPY } from './strings';

export type Line = { readonly key: string; readonly text: string };

export type ActionView = {
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly busy: boolean;
  readonly disabled: boolean;
};

export type FormView = {
  readonly keyLabel: string;
  readonly key: string;
  /** The address field; null for a provider whose key is saved without one. */
  readonly address: string | null;
  readonly editable: boolean;
  readonly save: ActionView;
};

export type MoveView = {
  readonly heading: string;
  readonly agents: readonly Line[];
  readonly more: string | null;
  /** "Move them too", until the agents moved. */
  readonly action: (ActionView & { readonly hint: string }) | null;
  readonly refusal: string | null;
  readonly moved: readonly Line[];
  readonly notMoved: readonly Line[];
};

export type ResultView = {
  readonly works: string;
  /** "Auto now runs on …", or why Auto still needs a model; null when there is nothing to say. */
  readonly auto: string | null;
  readonly agents: MoveView | null;
  /** The agents' list could not be read (the key is saved all the same). */
  readonly agentsUnread: string | null;
};

export type KeyCardView = {
  readonly eyebrow: string;
  readonly title: string;
  readonly reason: string | null;
  readonly form: FormView | null;
  /** Why the last save did not take (the form is kept), or a 403's sentence (no form). */
  readonly refusal: string | null;
  readonly result: ResultView | null;
};

function formView(card: KeyCardRow, state: KeyCardState): FormView | null {
  if (state.phase !== 'form' && state.phase !== 'saving') return null;
  const saving = state.phase === 'saving';
  return {
    keyLabel: KEY_CARD_COPY.keyField(card.label),
    key: state.key,
    address: card.needsAddress ? state.address : null,
    editable: !saving,
    save: {
      label: saving ? KEY_CARD_COPY.saving : KEY_CARD_COPY.save,
      accessibilityLabel: saving
        ? KEY_CARD_COPY.savingLabel(card.label)
        : KEY_CARD_COPY.saveLabel(card.label),
      busy: saving,
      // canSave is false while the save is out: Save takes no press and says "Saving…"
      disabled: !canSave(card, state),
    },
  };
}

/** What the key did to Auto: moved, or why it still cannot run; nothing for any other answer. */
export function autoLine(saved: KeySaved): string | null {
  const move = saved.auto_move;
  if (!move) return null;
  if (move.moved) return move.model_id ? KEY_CARD_COPY.autoMoved(move.model_id) : null;
  if (!move.reason?.trim()) return null;
  return shownSentence(move.reason) ?? KEY_CARD_COPY.autoStillNeeds;
}

function agentLine(agent: AgentToMove): Line {
  return {
    key: `agent-${agent.agent_id}`,
    text: KEY_CARD_COPY.agent(agent.name, agent.model_id, agent.provider_label),
  };
}

/** An agent by its name; by its id where the answer names none. */
function nameOf(agent: { readonly agent_id: number; readonly name: string | null }): string {
  return agent.name?.trim() || KEY_CARD_COPY.agentNumbered(agent.agent_id);
}

function outcomeLines(answer: MoveAnswer): Pick<MoveView, 'moved' | 'notMoved'> {
  return {
    moved: answer.moved.map((agent) => ({
      key: `moved-${agent.agent_id}`,
      text: KEY_CARD_COPY.moved(nameOf(agent), agent.model_id),
    })),
    notMoved: answer.not_moved.map((agent) => ({
      key: `not-moved-${agent.agent_id}`,
      text: KEY_CARD_COPY.notMoved(
        nameOf(agent),
        shownSentence(agent.reason) ?? KEY_CARD_COPY.notMovedReason,
      ),
    })),
  };
}

function moveAction(move: MoveState): MoveView['action'] {
  if (move.kind === 'done') return null;
  const moving = move.kind === 'moving';
  return {
    label: moving ? KEY_CARD_COPY.moving : KEY_CARD_COPY.moveThemToo,
    accessibilityLabel: moving ? KEY_CARD_COPY.movingLabel : KEY_CARD_COPY.moveThemToo,
    hint: KEY_CARD_COPY.moveHint,
    busy: moving,
    disabled: false,
  };
}

function moveView(saved: KeySaved, move: MoveState): MoveView | null {
  const offer = saved.agents_to_move;
  if (!offer || offer.agents.length === 0) return null;
  const outcome = move.kind === 'done' ? outcomeLines(move.answer) : { moved: [], notMoved: [] };
  return {
    heading: KEY_CARD_COPY.agentsHeading,
    agents: offer.agents.map(agentLine),
    more: offer.more > 0 ? KEY_CARD_COPY.moreAgents(offer.more) : null,
    action: moveAction(move),
    refusal: move.kind === 'refused' ? move.words : null,
    ...outcome,
  };
}

function resultView(card: KeyCardRow, state: KeyCardState): ResultView | null {
  if (state.phase !== 'saved') return null;
  const { saved } = state;
  const agents = moveView(saved, state.move);
  const unread = !agents && saved.agents_to_move?.error ? KEY_CARD_COPY.agentsUnread : null;
  return {
    works: KEY_CARD_COPY.works(card.label),
    auto: autoLine(saved),
    agents,
    agentsUnread: unread,
  };
}

function refusalOf(state: KeyCardState): string | null {
  if (state.phase === 'forbidden') return state.sentence;
  return state.phase === 'form' ? state.refusal : null;
}

export function keyCardView(card: KeyCardRow, state: KeyCardState): KeyCardView {
  return {
    eyebrow: KEY_CARD_COPY.eyebrow,
    title: KEY_CARD_COPY.keyField(card.label),
    reason: card.reason,
    form: formView(card, state),
    refusal: refusalOf(state),
    result: resultView(card, state),
  };
}
