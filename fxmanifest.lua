fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'ingame_configurator'
author 'In-Game Configurator'
description 'Admin-only in-game script configuration editor for FiveM'
version '1.1.0'
license 'proprietary'

ui_page 'html/index.html'

shared_scripts {
    'config.lua'
}

client_scripts {
    'client/main.lua'
}

server_scripts {
    'server/main.lua'
}

files {
    'html/index.html',
    'html/style.css',
    'html/parser.js',
    'html/app.js'
}

-- Add this to server.cfg:
-- ensure ingame_configurator
-- add_ace group.admin configeditor.open allow
