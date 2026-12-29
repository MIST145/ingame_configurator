# In-Game Configurator

Admin-only FiveM resource that lets you edit script configs **in game** instead of restarting into files every time.

Open a resource, change values in Easy mode (toggles, numbers, coords) or Advanced mode (raw source), then **Save Changes** or **Save & Restart**.

**License:** proprietary. You may use it on your own servers. You may **not** resell, leak, or redistribute it without written permission. See [LICENSE.md](LICENSE.md).

## Features

- Admin-only (`/configeditor`)
- Loads installed resources and finds config files
- Progress bar while scripts are scanned
- **Easy** mode for common values (bool, number, string, vector coords)
- **Advanced** mode for the full file
- Walk-to-location coord capture
- **Save Changes** writes the file and verifies the result
- **Save & Restart** writes the file, verifies it, and restarts that resource so values go live
- Optional local Node.js writer service enables cross-resource saves without `add_filesystem_permission` entries
- Works with ACE, ESX groups, QBCore permissions, and extra identifiers in `config.lua`

## Install

1. Drop the `ingame_configurator` folder into your server `resources` folder.
2. Add this to `server.cfg`:

```cfg
ensure ingame_configurator
add_ace group.admin configeditor.open allow
```

3. To enable saving files in other resources without `add_filesystem_permission`, install the optional external writer:
   - Install Node.js 18 or newer on the FiveM server host.
   - From the `ingame_configurator` folder, run `node writer/setup.js` once.
   - Start it with `node writer/server.js` (or `writer/start.bat` on Windows).
   - Restart `ingame_configurator` after setup.
   - Keep the writer bound to `127.0.0.1`; do not expose its port publicly.
   - Full details: [writer/README.md](writer/README.md).

4. Make sure your admins are in `group.admin` (txAdmin / QBCore / ESX usually already do this).
5. Restart the server or `ensure ingame_configurator`.
6. In game, run `/configeditor`.

Optional: add your Rockstar license to `Config.AllowedIdentifiers` in `config.lua` so you can always open it.

## How to use

1. Run `/configeditor` (admins only).
2. Wait for the **Loading scripts** bar at the top to finish.
3. Pick a resource on the right, then open a config file.
4. Edit in **Easy** or **Advanced**.
5. **Save Changes** — writes the file and verifies it. The script keeps the old values in memory until it restarts.
6. **Save & Restart** — writes the file and restarts that script so the new values apply now.
7. Close with the X, Escape, or `/configeditor` again.

Protected resources (oxmysql, ox_lib, pma-voice, etc.) can be saved but not restarted from the UI.

## Permissions

Anyone with one of these can open and save:

- ACE `configeditor.open`
- ACE `admin`, `god`, or `command.admin`
- ESX group: superadmin / admin / god / management
- QBCore permission: god / admin / management
- Identifiers listed in `Config.AllowedIdentifiers`

Edit `config.lua` if you need to tighten or widen that.

## Config

| Setting | What it does |
| --- | --- |
| `Config.Command` | Chat command (default `configeditor`) |
| `Config.OpenKey` | Optional keybind. Leave empty to disable |
| `Config.AcePermission` | ACE required to use the editor |
| `Config.AllowedIdentifiers` | Extra licenses that can always open it |
| `Config.HiddenResources` | Resources that never show in the list |
| `Config.ProtectedRestarts` | Can save, cannot live-restart |
| `Config.MaxFileSize` | Max file size the editor will open |

External writer connection and its server-only token are configured in `server/writer_config.lua`. Run `node writer/setup.js` to generate the token. Never move the token into `config.lua` or `shared_scripts`.

## Notes

- Easy mode is best-effort. If a file does not parse, use **Advanced**.
- Saving without restart updates the file on disk only.
- Without the external writer, FiveM may block writes to other resources because of its sandbox. Same-resource writes still use `SaveResourceFile`.
- The external writer only edits existing allowed config files, verifies each write, and does not require `add_filesystem_permission` entries.
- Do not restart core resources from this menu (mysql, voice, ox_lib).
- This is not a replacement for source control. Keep backups.

## Support

If Easy mode looks wrong, open the same file in Advanced, or restore the file from a backup.

Do not post this resource in public chats, leak Discords, or other people's Tebex stores.
