import assert from 'node:assert/strict';
import test from 'node:test';

import { apply } from '../src/index.js';

test('plugin registrations satisfy the DSH runtime contracts', async () => {
  const sections = [];
  const tools = [];
  const ctx = {
    systemPrompt: {
      section(section) {
        sections.push(section);
        return () => {};
      },
    },
    tools: {
      register(tool) {
        tools.push(tool);
        return () => {};
      },
    },
    commands: { register: () => () => {} },
    agents: { list: () => [], get: () => undefined },
    subagents: {},
    logger: { info: () => {}, warn: () => {} },
    on: () => () => {},
  };

  await apply(ctx, {
    enabled: true,
    memoryRoot: '/tmp/dsh-hermes-adaptive-memory-test',
    skillsRoot: '/tmp/dsh-hermes-adaptive-memory-test',
  });

  assert.ok(sections.length > 0);
  for (const section of sections) {
    const rendered = typeof section.text === 'function'
      ? section.text({ agent: { id: 'runtime-contract-test' } })
      : section.text;
    assert.equal(typeof rendered, 'string', `${section.name} must render synchronously to a string`);
  }

  assert.ok(tools.length > 0);
  for (const tool of tools) {
    assert.equal(tool.output.schema.type, 'object', `${tool.name} must use a supported JSON schema type`);
  }
});
