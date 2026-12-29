'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

async function loadEnv() {
    try {
        const raw = await fs.readFile(path.join(__dirname, '.env'), 'utf8');
        for (const line of raw.split(/\r?\n/)) {
            const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
            if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
        }
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
}

function send(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

function isInside(parent, candidate) {
    const relative = path.relative(parent, candidate);
    return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

function safeRelativeFile(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > 512) return null;
    const normalized = value.replace(/\\/g, '/');
    if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
    const parts = normalized.split('/');
    if (parts.some(part => !part || part === '.' || part === '..')) return null;
    if (/^(fxmanifest|__resource)\.lua$/i.test(normalized)) return null;
    if (parts.some(part => ['.git', 'node_modules', 'stream', '.github', 'source', 'src', 'web', 'ui', 'dist', 'vendor'].includes(part.toLowerCase()))) return null;
    if (!/\.(lua|json|cfg|yaml|yml|ini)$/i.test(normalized)) return null;
    return parts.join(path.sep);
}

async function readJson(req, limit) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) throw new Error('Request body is too large.');
        chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function main() {
    await loadEnv();
    const token = process.env.TOKEN || '';
    if (token.length < 32) {
        throw new Error('Missing or weak TOKEN. Run node setup.js from the resource folder first.');
    }

    const host = process.env.HOST || '127.0.0.1';
    const port = Number(process.env.PORT || 30125);
    const resourcesRoot = await fs.realpath(process.env.FIVEM_RESOURCES_ROOT || path.resolve(__dirname, '../..'));

    const server = http.createServer(async (req, res) => {
        if (req.method === 'GET' && req.url === '/health') {
            return send(res, 200, { ok: true, service: 'ingame-configurator-writer' });
        }
        if (req.method !== 'POST' || req.url !== '/v1/write') {
            return send(res, 404, { ok: false, error: 'Not found.' });
        }

        const authorization = req.headers.authorization || '';
        const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
        const a = Buffer.from(supplied);
        const b = Buffer.from(token);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            return send(res, 401, { ok: false, error: 'Unauthorized writer request.' });
        }

        try {
            const data = await readJson(req, 1024 * 1024);
            if (!data || typeof data.content !== 'string' || Buffer.byteLength(data.content, 'utf8') > 750000) {
                return send(res, 400, { ok: false, error: 'Invalid or oversized file contents.' });
            }

            const relativeFile = safeRelativeFile(data.file);
            if (!relativeFile) return send(res, 400, { ok: false, error: 'File path or extension is not allowed.' });
            if (typeof data.resourcePath !== 'string' || !path.isAbsolute(data.resourcePath)) {
                return send(res, 400, { ok: false, error: 'Invalid resource directory.' });
            }

            const resourcePath = await fs.realpath(data.resourcePath);
            if (!isInside(resourcesRoot, resourcePath) || resourcePath === resourcesRoot) {
                return send(res, 403, { ok: false, error: 'The target resource is outside the configured resources directory.' });
            }

            const target = path.resolve(resourcePath, relativeFile);
            if (!isInside(resourcePath, target)) return send(res, 400, { ok: false, error: 'Invalid target path.' });

            const parent = await fs.realpath(path.dirname(target));
            if (!isInside(resourcePath, parent)) return send(res, 403, { ok: false, error: 'The target directory escapes the resource folder.' });

            const stat = await fs.lstat(target);
            if (!stat.isFile() || stat.isSymbolicLink()) {
                return send(res, 400, { ok: false, error: 'Only existing regular files can be edited.' });
            }

            const temp = path.join(parent, '.' + path.basename(target) + '.' + crypto.randomBytes(8).toString('hex') + '.tmp');
            try {
                await fs.writeFile(temp, data.content, { encoding: 'utf8', flag: 'wx', mode: stat.mode });
                await fs.rename(temp, target);
            } catch (error) {
                await fs.rm(temp, { force: true }).catch(() => {});
                throw error;
            }

            const written = await fs.readFile(target, 'utf8');
            if (written !== data.content) throw new Error('Post-write verification failed.');
            return send(res, 200, { ok: true, bytes: Buffer.byteLength(written, 'utf8') });
        } catch (error) {
            const status = error.code === 'ENOENT' ? 404 : 400;
            return send(res, status, { ok: false, error: error.message || 'Write failed.' });
        }
    });

    server.listen(port, host, () => {
        console.log('[ingame-configurator-writer] Listening on http://' + host + ':' + port);
        console.log('[ingame-configurator-writer] Resources root: ' + resourcesRoot);
    });
}

main().catch(error => {
    console.error('[ingame-configurator-writer] ' + error.message);
    process.exitCode = 1;
});
