import assert from 'node:assert/strict';
import test from 'node:test';

import {
  installModelActionGuard,
  shouldRecoverModelFalseStart,
} from '../src/action-guard.js';

function assistantEvent(text, { turn = 1, step = 1, stopReason = 'stop', model = 'custom-model' } = {}) {
  return {
    type: 'assistant/message',
    data: {
      turn,
      step,
      message: {
        content: [{ type: 'text', text }],
        source: {
          kind: 'model',
          provider: 'custom-provider',
          model,
          replayState: { response: { stopReason } },
        },
      },
    },
  };
}

function fakeAgent(text, events = []) {
  return {
    id: 'guarded-model-test',
    options: { provider: 'custom-provider', model: 'custom-model' },
    session: { events: [assistantEvent(text), ...events] },
    steered: [],
    steer(message) {
      this.steered.push(message);
    },
  };
}

test('detects the observed announce-then-stop response', () => {
  const agent = fakeAgent('Let me start by gathering the state of things in parallel.');
  assert.equal(shouldRecoverModelFalseStart(agent, 1), true);
});

test('does not continue questions, approval waits, tool steps, or other models', () => {
  assert.equal(shouldRecoverModelFalseStart(fakeAgent('Before I can start, please confirm your GitHub account?'), 1), false);

  const withTool = fakeAgent('Let me inspect the repository now.', [{
    type: 'tool/call',
    data: { turn: 1, step: 1, name: 'bash', callId: 'call-1', arguments: '{}' },
  }]);
  assert.equal(shouldRecoverModelFalseStart(withTool, 1), false);

  const otherModel = fakeAgent('Let me inspect the repository now.');
  otherModel.options.model = 'gpt-5';
  otherModel.session.events[0].data.message.source.model = 'gpt-5';
  assert.equal(shouldRecoverModelFalseStart(otherModel, 1), false);
});

test('steers at most once for one false-start turn', () => {
  let listener;
  const ctx = {
    on(name, callback) {
      if (name === 'agent/turn-stopping') listener = callback;
    },
    logger: { warn: () => {} },
  };
  installModelActionGuard(ctx, { modelActionGuard: true });

  const agent = fakeAgent('First, let me load the relevant skills and inspect the files.');
  listener({ agent, turn: 1 });
  listener({ agent, turn: 1 });

  assert.equal(agent.steered.length, 1);
  assert.equal(agent.steered[0].source.plugin, 'dsh-hermes-bridge-action-guard');
  assert.match(agent.steered[0].content[0].text, /Call the necessary tool or tools/);
});
