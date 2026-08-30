import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { basename, extname, isAbsolute } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { randomBytes } from 'node:crypto';

export const name = 'dsh-custom/media-links';
export const inject = ['webServer', 'systemPrompt'];

export const MEDIA_ROUTE = '/__dsh/media';
export const MEDIA_TOKEN_GLOBAL = '__DSH_MEDIA_LINK_TOKEN__';

const MIME_TYPES = new Map([
  ['.csv', 'text/csv; charset=utf-8'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.json', 'application/json; charset=utf-8'],
  ['.md', 'text/markdown; charset=utf-8'],
  ['.pdf', 'application/pdf'],
  ['.png', 'image/png'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.zip', 'application/zip'],
]);

/**
 * Convert Markdown MEDIA destinations to the authenticated local download route.
 * The function is self-contained because the install patch serializes it into the
 * pre-built conversation client bundle.
 */
export function rewriteMediaLinks(
  text,
  token = globalThis.__DSH_MEDIA_LINK_TOKEN__,
  origin = globalThis.location?.origin,
) {
  if (typeof text !== 'string' || typeof token !== 'string' || token.length === 0) return text;
  return text.replace(/\]\(\s*<?MEDIA:(\/[^)\r\n>]*)>?\s*\)/gi, (match, rawPath) => {
    let filePath = rawPath.trim();
    try {
      const decoded = decodeURIComponent(filePath);
      if (decoded.startsWith('/')) filePath = decoded;
    } catch {
      // A literal percent sign is a valid filename character; keep the raw path.
    }
    if (!filePath.startsWith('/') || filePath.includes('\0')) return match;
    const route = `/__dsh/media?token=${encodeURIComponent(token)}&path=${encodeURIComponent(filePath)}`;
    const href = typeof origin === 'string' && /^https?:\/\//i.test(origin) ? `${origin}${route}` : route;
    return `](${href})`;
  });
}

export function mediaTypeFor(filePath) {
  return MIME_TYPES.get(extname(filePath).toLowerCase()) ?? 'application/octet-stream';
}

export function contentDisposition(filePath) {
  const filename = basename(filePath).replace(/[\r\n]/g, '_');
  const ascii = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'download';
  const encoded = encodeURIComponent(filename).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export function createMediaHandler(token) {
  return async function mediaHandler(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed', { allow: 'GET, HEAD' });
      return;
    }

    const url = new URL(req.url ?? MEDIA_ROUTE, 'http://dsh.local');
    if (url.searchParams.get('token') !== token) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    const requestedPath = url.searchParams.get('path');
    if (!requestedPath || !isAbsolute(requestedPath) || requestedPath.includes('\0')) {
      sendText(res, 400, 'A valid absolute file path is required');
      return;
    }

    let filePath;
    let metadata;
    try {
      filePath = await realpath(requestedPath);
      metadata = await stat(filePath);
    } catch (error) {
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
        sendText(res, 404, 'File not found');
        return;
      }
      if (error?.code === 'EACCES' || error?.code === 'EPERM') {
        sendText(res, 403, 'File is not readable');
        return;
      }
      throw error;
    }

    if (!metadata.isFile()) {
      sendText(res, 400, 'The requested path is not a file');
      return;
    }

    const headers = {
      'cache-control': 'no-store',
      'content-disposition': contentDisposition(filePath),
      'content-length': String(metadata.size),
      'content-type': mediaTypeFor(filePath),
      'x-content-type-options': 'nosniff',
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    await pipeline(createReadStream(filePath), res);
  };
}

export function apply(ctx) {
  const token = randomBytes(32).toString('base64url');
  const handler = createMediaHandler(token);

  ctx.effect(
    () => ctx.webServer.register({ kind: 'exact', path: MEDIA_ROUTE, handler }),
    'dsh-custom/media-links download route',
  );
  ctx.on('webserver/index-inject', (table) => {
    table.push({ kind: 'global', name: MEDIA_TOKEN_GLOBAL, value: token });
  });
  ctx.systemPrompt.section({
    name: 'dsh-custom/media-links:guidance',
    order: 191,
    text: 'For a direct Web download link to a local output file, use Markdown in the exact form [descriptive filename](MEDIA:/absolute/file-tool/path). MEDIA links may reference files created in earlier turns.',
  });
}

function sendText(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'text/plain; charset=utf-8',
    'x-content-type-options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}
