Config = {}

-- Command used to open the editor (admins only)
Config.Command = 'configeditor'

-- Optional key mapping (FiveM settings > keybinds). Set false to disable.
Config.OpenKey = ''

-- Licensed for use on your own servers only. Do not resell or redistribute. See LICENSE.md.

-- ACE permission required to open / save.
Config.AcePermission = 'configeditor.open'

-- Also treat these ACE strings as admin (common on QBCore / txAdmin servers)
Config.ExtraAcePermissions = {
    'admin',
    'god',
    'command.admin'
}

-- Framework groups that can open the editor (used when the framework is running)
Config.ESXGroups = {
    superadmin = true,
    admin = true,
    god = true,
    management = true
}

Config.QBCorePermissions = {
    god = true,
    admin = true,
    management = true
}

-- Extra license/discord/fivem identifiers that can always open the editor
Config.AllowedIdentifiers = {
     'license:fa2b06a2dbba40ef4cf67edcab05dc46f26c8158',
}

-- File types that can be opened in the editor
Config.AllowedExtensions = {
    lua = true,
    json = true,
    cfg = true,
    yaml = true,
    yml = true,
    ini = true
}

-- Always try these paths inside each resource (in addition to fxmanifest files)
Config.CommonConfigPaths = {
    'config.lua',
    'config.json',
    'configuration.lua',
    'settings.lua',
    'shared/config.lua',
    'shared/config.json',
    'client/config.lua',
    'server/config.lua',
    'configs/config.lua',
    'html/config.json',
    'data/config.lua',
    'locales/en.lua'
}

-- Do not list or edit these resources
Config.HiddenResources = {
    monitor = true,
    webpack = true,
    yarn = true,
    sessionmanager = true,
    spawnmanager = true,
    mapmanager = true,
    baseevents = true,
    hardcap = true,
    rconlog = true,
    fivem = true,
    ['fivem-map-hipster'] = true,
    ['fivem-map-skater'] = true
}

-- Restart is blocked for these (save still works)
Config.ProtectedRestarts = {
    oxmysql = true,
    mysql_async = true,
    ['mysql-async'] = true,
    ox_lib = true,
    screenshot_basic = true,
    pma_voice = true,
    ['pma-voice'] = true
}

-- Skip scanning these folders when listing resource files
Config.IgnoredFolders = {
    ['.git'] = true,
    node_modules = true,
    stream = true,
    ['.github'] = true,
    source = true,
    src = true,
    web = true,
    ui = true,
    dist = true,
    vendor = true
}

Config.MaxFileSize = 750000 -- bytes (~750 KB)
Config.MaxFilesPerResource = 80
