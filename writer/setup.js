'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

async function main() {
    const resourceRoot = path.resolve(__dirname, '..');
    const configPath = path.join(resourceRoot, 'server', 'writer_config.lua');
    const envPath = path.join(__dirname, '.env');

    let config = await fs.readFile(configPath, 'utf8');
    if (!/Config\.ExternalWriterToken\s*=\s*['"][^'"]*['"]/.test(config)) {
        throw new Error('Could not find Config.ExternalWriterToken in server/writer_config.lua.');
    }

    const token = crypto.randomBytes(32).toString('hex');
    config = config.replace(/Config\.ExternalWriterToken\s*=\s*['"][^'"]*['"]/, "Config.ExternalWriterToken = '" + token + "'");
    await fs.writeFile(configPath, config, 'utf8');
    await fs.writeFile(envPath, 'TOKEN=' + token + '\nHOST=127.0.0.1\nPORT=30125\n', { encoding: 'utf8', mode: 0o600 });

    console.log('External writer credentials generated.');
    console.log('1. Keep writer/.env private; never upload it or share its contents.');
    console.log('2. Start the service with: node writer/server.js');
    console.log('3. Restart ingame_configurator after generating the token.');
}

main().catch(error => {
    console.error('[ingame-configurator-setup] ' + error.message);
    process.exitCode = 1;
});
