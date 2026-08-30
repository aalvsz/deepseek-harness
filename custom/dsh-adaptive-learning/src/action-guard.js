import { createUserMessage } from '@deepseek-ai/dsh-llm';

const ACTION_PROMISE = /\b(?:let me|i(?:'ll| will)|i(?:'m| am) going to)\s+(?:start(?:\s+by)?|begin(?:\s+by)?|inspect|check|load|run|explore|gather|review|look|find|search|verify|open|read|list|trace|investigate|analy[sz]e|set up|configure|implement|fix|create|edit|update|fork|clone|push|commit|install|test)\b/i;
const USER_INPUT_REQUIRED = /\b(?:before i (?:can|do)|i need (?:you|your)|need (?:your )?(?:approval|confirmation|permission)|please (?:provide|confirm|approve|authenticate|sign in|log in)|waiting (?:for|on)|once you|when you(?:'ve| have)|cannot proceed|can't proceed|blocked by)\b/i;
const MAX_VISIBLE_TEXT_CHARS = 1_800;
const SOURCE = 'dsh-hermes-bridge-action-guard';

export function installModelActionGuard(ctx, options) {
  if (!options.modelActionGuard) return;

  const recoveredTurns = new WeakMap();

  ctx.on('agent/turn-stopping', ({ agent, turn }) => {
    if (recoveredTurns.get(agent) === turn) return;
    if (!shouldRecoverModelFalseStart(agent, turn)) return;

    recoveredTurns.set(agent, turn);
    agent.steer(createUserMessage({
      content: [{
        type: 'text',
        text: '<action_recovery>You announced an immediate action but ended the step without calling a tool. Continue the current task now. Call the necessary tool or tools in this step. If action is impossible, state the concrete blocker; if the task is already complete, give the complete final answer. Do not merely announce another future action.</action_recovery>',
      }],
      source: {
        kind: 'plugin',
        plugin: SOURCE,
        form: 'notice',
        summary: 'Model stopped after announcing work; continuing once.',
      },
    }));
    ctx.logger.warn(`Model action guard continued false-start turn ${turn} for agent "${agent.id}".`);
  });
}

export function modelExecutionGuidance(agent) {
  if (!isGuardedModel(agent)) return '';
  return 'Execution discipline: when the user requests an action and tools are available, do not end a turn after saying you will inspect, load, start, run, or gather something. Make the tool call in that same step. If you cannot act, state the concrete blocker. If no action is needed, provide the complete answer.';
}

export function shouldRecoverModelFalseStart(agent, turn) {
  const assistantEvent = [...agent.session.events].reverse().find((event) =>
    event.type === 'assistant/message' && event.data.turn === turn,
  );
  if (!assistantEvent || assistantEvent.data.interrupted) return false;

  const { message, step } = assistantEvent.data;
  if (!isGuardedModel(agent) && !String(message.source?.model || '').toLowerCase().includes(GUARDED_MODEL_TOKEN)) return false;
  const response = message.source?.replayState?.response;
  if (response?.stopReason !== 'stop') return false;

  const madeToolCall = message.content.some((block) => block.type === 'tool-call')
    || agent.session.events.some((event) =>
      event.type === 'tool/call' && event.data.turn === turn && event.data.step === step,
    );
  if (madeToolCall) return false;

  const visibleText = message.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();
  if (!visibleText || visibleText.length > MAX_VISIBLE_TEXT_CHARS) return false;
  if (visibleText.includes('?') || USER_INPUT_REQUIRED.test(visibleText)) return false;

  return ACTION_PROMISE.test(visibleText);
}

// The token that identifies the model(s) the action guard applies to.
// Replace with the model substring you want the guard to react to.
const GUARDED_MODEL_TOKEN = 'custom-model';

function isGuardedModel(agent) {
  return String(agent?.options?.model || '').toLowerCase().includes(GUARDED_MODEL_TOKEN);
}
