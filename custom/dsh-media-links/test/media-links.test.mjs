import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  contentDisposition,
  createMediaHandler,
  mediaTypeFor,
  rewriteMediaLinks,
} from '../index.js';

test('rewrites MEDIA markdown destinations with spaces', () => {
  const input = '[Download report](MEDIA:/tmp/example report.docx)';
  const output = rewriteMediaLinks(input, 'fixture-token', 'http://127.0.0.1:3080');
  assert.equal(
    output,
    '[Download report](http://127.0.0.1:3080/__dsh/media?token=fixture-token&path=%2Ftmp%2Fexample%20report.docx)',
  );
});

test('leaves unsupported and relative destinations unchanged', () => {
  assert.equal(rewriteMediaLinks('[x](https://example.com)', 'token'), '[x](https://example.com)');
  assert.equal(rewriteMediaLinks('[x](MEDIA:relative.txt)', 'token'), '[x](MEDIA:relative.txt)');
  assert.equal(rewriteMediaLinks('[x](MEDIA:/tmp/x)', ''), '[x](MEDIA:/tmp/x)');
});

test('builds safe download headers', () => {
  assert.equal(mediaTypeFor('/tmp/report.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.match(contentDisposition('/tmp/résumé.docx'), /^attachment; filename="r_sum_\.docx"; filename\*=UTF-8''r%C3%A9sum%C3%A9\.docx$/);
});

test('serves an authenticated file and rejects invalid requests', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-media-links-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const filePath = join(root, 'example report.docx');
  const body = Buffer.from('fake-docx');
  await writeFile(filePath, body);

  const server = createServer(createMediaHandler('test-token'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/__dsh/media`;

  const forbidden = await fetch(`${base}?path=${encodeURIComponent(filePath)}`);
  assert.equal(forbidden.status, 403);

  const missing = await fetch(`${base}?token=test-token&path=${encodeURIComponent(join(root, 'missing.docx'))}`);
  assert.equal(missing.status, 404);

  const response = await fetch(`${base}?token=test-token&path=${encodeURIComponent(filePath)}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.match(response.headers.get('content-disposition'), /example report\.docx/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), body);

  const head = await fetch(`${base}?token=test-token&path=${encodeURIComponent(filePath)}`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(body.length));
  assert.equal(await head.text(), '');
});
