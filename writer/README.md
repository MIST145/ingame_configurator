# External Writer Service

This small Node.js sidecar allows the in-game editor to save configuration files in other FiveM resources without adding `add_filesystem_permission` entries to `server.cfg`.

## Requirements

- Node.js 18 or newer.
- Run this service on the same host as the FiveM server, or on a private network that only the FiveM server can reach.

## Setup

1. Copy the complete `ingame_configurator` folder into your server resources directory.
2. From the server console/terminal, change to the `ingame_configurator` resource folder.
3. Run `node writer/setup.js` once. This generates a random 256-bit token in `server/writer_config.lua` and the private `writer/.env` file.
4. Start the helper with `node writer/server.js` (Windows: run `writer/start.bat`; Linux: `node writer/server.js`).
5. Ensure the helper reports that it is listening on `127.0.0.1:30125`.
6. Restart `ingame_configurator`.

The setup script searches upward for the directory named `resources` and stores its absolute path in `writer/.env`. If your server uses a custom directory name, run setup with `FIVEM_RESOURCES_ROOT=/absolute/path/to/resources` set in the environment. Keep the helper bound to localhost unless you deliberately configure a private network and firewall.

## Security

- The service binds to `127.0.0.1` by default.
- Every write requires a random bearer token.
- The token is stored server-side and is not included in the shared/client config.
- Only existing regular files with allowed configuration extensions can be changed.
- Paths are restricted to resource directories inside the configured resources root; path traversal and symlink escapes are rejected.
- The helper caps file contents at 750 KB and uses an atomic replacement followed by a read-back verification.
- Do not expose this port to the public internet. Do not share `writer/.env` or `server/writer_config.lua`.

## Troubleshooting

- `External writer is not configured`: run `node writer/setup.js`, then restart the FiveM resource.
- `ECONNREFUSED` / timeout: start the Node service and verify the configured URL in `server/writer_config.lua`.
- `outside the configured resources directory`: set `FIVEM_RESOURCES_ROOT` to the actual absolute resources directory.
- `Only existing regular files can be edited`: the editor can modify existing files only; it will not create new files.
