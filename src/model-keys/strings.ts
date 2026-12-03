// The key card's words (PRD-287 US-407; one strings module per feature, §4.11). The provider's label,
// the reason line, the provider's refusal of a key, a 403's sentence, why Auto still needs a model and
// why an agent did not move are the server's, shown where they are a sentence written for people
// (src/chat/cards/actions.ts isUserSentence); these are the card's own words around them, the web's
// key result (frontend components/settings/models/agents/agent-move-copy.ts) where it has them.

export const KEY_CARD_COPY = Object.freeze({
  eyebrow: 'Model key',
  /** 'OpenAI key': the card's title and the key field's label. */
  keyField: (label: string) => `${label} key`,
  keyHint: 'Sent only to save it to this workspace. This phone does not keep it.',
  addressField: 'Address',
  addressHint: 'The address this key is used at.',
  save: 'Save',
  saveLabel: (label: string) => `Save the ${label} key`,
  saving: 'Saving…',
  savingLabel: (label: string) => `Saving the ${label} key`,
  /** A key the provider refused, when its words are not a sentence to show. */
  refused: (label: string) => `${label} did not accept this key. Check it and try again.`,
  /** A key that was saved and could not be checked just now: no form, the key cleared. */
  unchecked: (label: string) =>
    `The ${label} key is saved. It could not be checked just now. You can test it in Settings → Models on the web.`,
  /** A 403 that carries no sentence of its own. */
  forbidden: 'Only an owner or admin of this workspace can save a key.',
  works: (label: string) => `${label} has a key that works.`,
  autoMoved: (modelId: string) => `Auto now runs on ${modelId}.`,
  /** Auto was not moved and still cannot run, when the server's reason is not a sentence to show. */
  autoStillNeeds: 'Auto still needs a model.',
  agentsHeading: 'These agents still cannot run on their models:',
  agent: (name: string, modelId: string, providerLabel: string) =>
    providerLabel ? `${name}: ${modelId} (${providerLabel})` : `${name}: ${modelId}`,
  moreAgents: (count: number) => `And ${count} more not listed here.`,
  agentsUnread: 'Which agents still cannot run could not be checked just now.',
  moveThemToo: 'Move them too',
  moveHint: 'Moves each of them to the workspace’s default model. Nothing moves until you press it.',
  moving: 'Moving…',
  movingLabel: 'Moving the agents to the workspace’s default model',
  movedHeading: 'Moved:',
  notMovedHeading: 'Not moved:',
  moved: (name: string, modelId: string) => `${name}: now on ${modelId}`,
  notMoved: (name: string, reason: string) => `${name}: ${reason}`,
  /** An agent the move's answer names by its id only. */
  agentNumbered: (agentId: number) => `Agent ${agentId}`,
  notMovedReason: 'It could not be moved.',
  /** HUD: the key card's way in, under the state chip. */
  hudOpen: (label: string) => `◆ ${label.toUpperCase()} KEY · OPEN`,
  hudOpenLabel: (label: string) => `Auto asked for your ${label} key. Opens the key card`,
});
