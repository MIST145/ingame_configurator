local function trim(s)
    return (s:gsub('^%s+', ''):gsub('%s+$', ''))
end

local function notify(src, message, nType)
    TriggerClientEvent('ingame_configurator:notify', src, message, nType)
end

local function hasAce(src, perm)
    if not perm or perm == '' then return false end
    return IsPlayerAceAllowed(src, perm) == true
end

local function isAdmin(src)
    if Config.AllowedIdentifiers then
        local allowed = {}
        for i = 1, #Config.AllowedIdentifiers do
            allowed[Config.AllowedIdentifiers[i]] = true
        end
        if next(allowed) then
            for _, id in ipairs(GetPlayerIdentifiers(src)) do
                if allowed[id] then
                    return true
                end
            end
        end
    end

    if hasAce(src, Config.AcePermission) then
        return true
    end

    if Config.ExtraAcePermissions then
        for i = 1, #Config.ExtraAcePermissions do
            if hasAce(src, Config.ExtraAcePermissions[i]) then
                return true
            end
        end
    end

    if GetResourceState('es_extended') == 'started' then
        local ok, ESX = pcall(function()
            return exports['es_extended']:getSharedObject()
        end)
        if ok and ESX then
            local xPlayer = ESX.GetPlayerFromId(src)
            if xPlayer then
                local group = xPlayer.getGroup and xPlayer.getGroup() or nil
                if group and Config.ESXGroups[group] then
                    return true
                end
            end
        end
    end

    if GetResourceState('qb-core') == 'started' then
        local ok, QBCore = pcall(function()
            return exports['qb-core']:GetCoreObject()
        end)
        if ok and QBCore then
            if QBCore.Functions.HasPermission then
                for perm, allowed in pairs(Config.QBCorePermissions) do
                    if allowed and QBCore.Functions.HasPermission(src, perm) then
                        return true
                    end
                end
            end
            if QBCore.Functions.GetPermission then
                local perm = QBCore.Functions.GetPermission(src)
                if type(perm) == 'string' and Config.QBCorePermissions[perm] then
                    return true
                elseif type(perm) == 'table' then
                    for key, value in pairs(perm) do
                        if value and (Config.QBCorePermissions[key] or Config.QBCorePermissions[value]) then
                            return true
                        end
                    end
                end
            end
        end
    end

    if GetResourceState('qbx_core') == 'started' then
        if hasAce(src, 'admin') or hasAce(src, 'god') then
            return true
        end
    end

    return false
end

local function deny(src, reqId, message)
    TriggerClientEvent('ingame_configurator:response', src, reqId, {
        ok = false,
        error = message or 'Access denied'
    })
end

local function reply(src, reqId, payload)
    TriggerClientEvent('ingame_configurator:response', src, reqId, payload)
end

local function isWindows()
    local path = GetResourcePath(GetCurrentResourceName()) or ''
    return path:find('\\') ~= nil or path:match('^%a:') ~= nil
end

local function normalizePath(path)
    return (path or ''):gsub('\\', '/'):gsub('/+', '/')
end

local function extensionOf(file)
    return (file:match('%.([%w]+)$') or ''):lower()
end

local function isAllowedFile(rel)
    rel = normalizePath(rel):gsub('^/', '')
    if rel == '' or rel:find('%.%.') then return false end
    if rel:lower() == 'fxmanifest.lua' or rel:lower() == '__resource.lua' then
        return false
    end

    local lower = '/' .. rel:lower() .. '/'
    for folder in pairs(Config.IgnoredFolders) do
        if lower:find('/' .. folder:lower() .. '/') then
            return false
        end
    end

    return Config.AllowedExtensions[extensionOf(rel)] == true
end

local function looksLikeConfig(rel)
    local name = string.lower(tostring(rel or ''))
    if string.find(name, 'config', 1, true) then return true end
    if string.find(name, 'setting', 1, true) then return true end
    if string.find(name, 'locale', 1, true) then return true end
    if string.sub(name, -5) == '.json' then return true end
    return false
end

local function sortKey(entry, prefix)
    return tostring(prefix or '') .. '|' .. string.lower(tostring(entry or ''))
end

-- Lua 5.4 table.sort errors if a comparator is not a strict order.
-- File lists are small, so a simple insertion sort is safer.
local function sortByKey(items, keyOf)
    for i = 2, #items do
        local current = items[i]
        local currentKey = keyOf(current)
        local j = i - 1
        while j > 0 and keyOf(items[j]) > currentKey do
            items[j + 1] = items[j]
            j = j - 1
        end
        items[j + 1] = current
    end
end

local function fileSizeLabel(bytes)
    bytes = tonumber(bytes) or 0
    if bytes < 1024 then
        return ('%d B'):format(bytes)
    end
    if bytes < 1024 * 1024 then
        return ('%.1f KB'):format(bytes / 1024)
    end
    return ('%.1f MB'):format(bytes / (1024 * 1024))
end

local function resourceExists(name)
    return GetResourceState(name) ~= 'missing' and GetResourceState(name) ~= 'unknown'
end

local function fileKey(rel)
    rel = normalizePath(rel):gsub('^/', '')
    if isWindows() then
        return rel:lower()
    end
    return rel
end

local function addUnique(list, seen, rel, bytes)
    rel = normalizePath(rel):gsub('^/', '')
    if not isAllowedFile(rel) then return end
    local key = fileKey(rel)
    if seen[key] then return end
    seen[key] = true
    list[#list + 1] = {
        path = rel,
        name = rel:match('([^/]+)$') or rel,
        size = bytes or 0,
        sizeLabel = fileSizeLabel(bytes or 0),
        isConfig = looksLikeConfig(rel) == true
    }
end

local function resourceRoot(res)
    local root = GetResourcePath(res)
    if not root or root == '' then return nil end
    return normalizePath(root):gsub('/$', '')
end

local function diskPath(res, rel)
    local root = resourceRoot(res)
    if not root then return nil end
    local full = root .. '/' .. normalizePath(rel):gsub('^/', '')
    if isWindows() then
        full = full:gsub('/', '\\')
    end
    return full
end

-- Stat the file on disk instead of loading it into memory (LoadResourceFile was freezing open).
local function fileStat(res, rel)
    rel = normalizePath(rel):gsub('^/', '')
    local full = diskPath(res, rel)
    if full then
        local ok, file = pcall(io.open, full, 'rb')
        if ok then
            if not file then
                return false, 0
            end
            local size = file:seek('end') or 0
            file:close()
            return true, size
        end
    end
    local content = LoadResourceFile(res, rel)
    if content then
        return true, #content
    end
    return false, 0
end

local function listFolder(res, folder)
    local root = GetResourcePath(res)
    if not root or root == '' then return {} end
    root = normalizePath(root):gsub('/$', '')
    local dir = folder == '' and root or (root .. '/' .. folder)
    local cmd
    if isWindows() then
        cmd = ('dir /b /a-d "%s" 2>nul'):format(dir:gsub('/', '\\'))
    else
        cmd = ('ls -1 "%s" 2>/dev/null'):format(dir)
    end
    local ok, handle = pcall(io.popen, cmd)
    if not ok or not handle then return {} end
    local found = {}
    pcall(function()
        for name in handle:lines() do
            name = name:gsub('\\', '/'):match('([^/]+)$') or name
            if name and name ~= '' then
                local rel = folder == '' and name or (folder .. '/' .. name)
                found[#found + 1] = rel
            end
        end
    end)
    pcall(function() handle:close() end)
    return found
end

local function scanNearby(res)
    local folders = { '', 'configs', 'shared', 'client', 'server', 'locales', 'data', 'config' }
    local found = {}
    for i = 1, #folders do
        local files = listFolder(res, folders[i])
        for f = 1, #files do
            found[#found + 1] = files[f]
        end
    end
    return found
end

local function scanFromMetadata(res)
    local files = {}
    local keys = { 'shared_script', 'client_script', 'server_script', 'file', 'files' }
    for k = 1, #keys do
        local count = GetNumResourceMetadata(res, keys[k]) or 0
        for i = 0, count - 1 do
            local entry = GetResourceMetadata(res, keys[k], i)
            if entry and not entry:find('[%*%?%[]') then
                files[#files + 1] = entry:gsub('^@[%w%-_]+:', '')
            end
        end
    end
    return files
end

local function collectFiles(res, quick)
    local list, seen = {}, {}

    for i = 1, #Config.CommonConfigPaths do
        local rel = Config.CommonConfigPaths[i]
        local exists, bytes = fileStat(res, rel)
        if exists then
            addUnique(list, seen, rel, bytes)
        end
    end

    local meta = scanFromMetadata(res)
    for i = 1, #meta do
        local rel = meta[i]
        if isAllowedFile(rel) and looksLikeConfig(rel) then
            local exists, bytes = fileStat(res, rel)
            if exists then
                addUnique(list, seen, rel, bytes)
            end
        end
    end

    if not quick then
        local scanned = scanNearby(res)
        for i = 1, #scanned do
            local rel = scanned[i]
            if isAllowedFile(rel) and (looksLikeConfig(rel) or not rel:find('/')) then
                local exists, bytes = fileStat(res, rel)
                if exists and bytes <= Config.MaxFileSize then
                    addUnique(list, seen, rel, bytes)
                end
            end
            if #list >= Config.MaxFilesPerResource then
                break
            end
        end
    end

    sortByKey(list, function(item)
        return sortKey(item.path, item.isConfig == true and '0' or '1')
    end)

    local capped = {}
    for i = 1, math.min(#list, Config.MaxFilesPerResource) do
        capped[i] = list[i]
    end
    return capped
end

local fileCache = {}
local scanGen = {}

local function resourceEntry(name, files)
    local state = GetResourceState(name)
    return {
        name = name,
        state = state == 'started' and 'started' or 'stopped',
        files = files or {},
        filesLoaded = true,
        protected = Config.ProtectedRestarts[name] == true
    }
end

local function getFilesCached(name, force, quick)
    if not force and fileCache[name] then
        return fileCache[name]
    end
    local files = collectFiles(name, quick)
    fileCache[name] = files
    return files
end

local function listResources()
    local resources = {}
    local count = GetNumResources()
    for i = 0, count - 1 do
        local name = GetResourceByFindIndex(i)
        if name and name ~= '' and not Config.HiddenResources[name] then
            local state = GetResourceState(name)
            if state == 'started' or state == 'stopped' or state == 'uninitialized' then
                local files = getFilesCached(name)
                if #files > 0 then
                    resources[#resources + 1] = resourceEntry(name, files)
                end
            end
        end
    end

    sortByKey(resources, function(item)
        return string.lower(tostring(item.name or ''))
    end)
    return resources
end

local function collectScanTargets()
    local names = {}
    local count = GetNumResources()
    for i = 0, count - 1 do
        local name = GetResourceByFindIndex(i)
        if name and name ~= '' and not Config.HiddenResources[name] then
            local state = GetResourceState(name)
            if state == 'started' or state == 'stopped' or state == 'uninitialized' then
                names[#names + 1] = name
            end
        end
    end
    return names
end

local function pushProgress(src, scanned, total, resources)
    TriggerClientEvent('ingame_configurator:scanProgress', src, {
        scanned = scanned,
        total = total,
        resources = resources or {}
    })
end

local function beginScan(src)
    scanGen[src] = (scanGen[src] or 0) + 1
    local gen = scanGen[src]
    CreateThread(function()
        local names = collectScanTargets()
        local total = #names
        pushProgress(src, 0, total)

        local batch = {}
        for i = 1, total do
            if scanGen[src] ~= gen then return end
            local name = names[i]
            local ok, files = pcall(getFilesCached, name, false, true)
            if ok and files and #files > 0 then
                local entry = resourceEntry(name, files)
                entry.filesLoaded = false
                batch[#batch + 1] = entry
            end

            local flush = #batch >= 8 or i == total or (i % 6 == 0)
            if flush then
                pushProgress(src, i, total, batch)
                batch = {}
                Wait(0)
            end
        end

        if scanGen[src] ~= gen then return end
        if #batch > 0 then
            pushProgress(src, total, total, batch)
        else
            pushProgress(src, total, total)
        end
        TriggerClientEvent('ingame_configurator:scanDone', src, { scanned = total, total = total })
    end)
end

local function writeViaExternalWriter(res, rel, content)
    local writer = Config.ExternalWriter
    local token = Config.ExternalWriterToken
    if not writer or writer.Enabled ~= true then
        return false, 'Cross-resource writing is blocked by the FiveM sandbox. Enable the external writer to save this file without filesystem permissions.'
    end
    if type(writer.Url) ~= 'string' or writer.Url == '' or type(token) ~= 'string' or token == '' then
        return false, 'External writer is not configured. Run node writer/setup.js and configure the writer service.'
    end

    local root = GetResourcePath(res)
    if not root or root == '' then
        return false, 'Could not resolve the target resource directory.'
    end

    local request = promise.new()
    local settled = false
    local timeoutMs = tonumber(writer.TimeoutMs) or 8000
    SetTimeout(timeoutMs, function()
        if not settled then
            settled = true
            request:resolve({ ok = false, error = 'External writer request timed out.' })
        end
    end)

    PerformHttpRequest(writer.Url:gsub('/+$', '') .. '/v1/write', function(statusCode, body)
        if settled then return end
        settled = true
        local decoded
        if type(body) == 'string' and body ~= '' then
            local ok, value = pcall(json.decode, body)
            if ok then decoded = value end
        end
        if tonumber(statusCode) == 200 and decoded and decoded.ok == true then
            request:resolve({ ok = true })
        else
            local message = decoded and decoded.error or ('External writer returned HTTP ' .. tostring(statusCode))
            request:resolve({ ok = false, error = message })
        end
    end, 'POST', json.encode({
        resourcePath = root,
        file = rel,
        content = content
    }), {
        ['Content-Type'] = 'application/json',
        ['Authorization'] = 'Bearer ' .. token
    })

    local result = Citizen.Await(request)
    return result.ok == true, result.error
end

local function writeFile(res, rel, content)
    rel = normalizePath(rel):gsub('^/', '')
    if not resourceExists(res) or not isAllowedFile(rel) then
        return false, 'That file cannot be edited.'
    end

    content = content or ''

    -- Native writes work for files owned by this resource. Cross-resource writes
    -- are denied by the FiveM sandbox, so use the optional local writer service.
    local callOk, saved = pcall(SaveResourceFile, res, rel, content, #content)
    if callOk and saved == true then
        local verification = LoadResourceFile(res, rel)
        if verification == content then
            return true
        end
    end

    local writerOk, writerError = writeViaExternalWriter(res, rel, content)
    if not writerOk then
        return false, writerError or 'Save failed; the file was not confirmed on disk.'
    end

    local verification = LoadResourceFile(res, rel)
    if verification ~= content then
        return false, 'The external writer reported success, but FiveM could not verify the saved file. Check the target file before retrying.'
    end

    return true
end

RegisterNetEvent('ingame_configurator:requestOpen', function()
    local src = source
    if not isAdmin(src) then
        notify(src, 'Only server admins can use the in-game config editor.', 'error')
        return
    end

    TriggerClientEvent('ingame_configurator:open', src, {
        resources = {},
        loading = true,
        scanned = 0,
        total = 0
    })
    beginScan(src)
end)

RegisterNetEvent('ingame_configurator:refresh', function()
    local src = source
    if not isAdmin(src) then return end
    fileCache = {}
    TriggerClientEvent('ingame_configurator:open', src, {
        resources = {},
        loading = true,
        scanned = 0,
        total = 0
    })
    beginScan(src)
end)

RegisterNetEvent('ingame_configurator:getResources', function(reqId)
    local src = source
    if not isAdmin(src) then
        return deny(src, reqId, 'Access denied')
    end
    reply(src, reqId, { ok = true, resources = listResources() })
end)

RegisterNetEvent('ingame_configurator:getFiles', function(reqId, data)
    local src = source
    if not isAdmin(src) then
        return deny(src, reqId, 'Access denied')
    end
    local res = data and trim(data.resource or '')
    if res == '' or not resourceExists(res) then
        return deny(src, reqId, 'Invalid resource')
    end
    reply(src, reqId, {
        ok = true,
        resource = res,
        files = getFilesCached(res, data and data.force == true, false)
    })
end)

RegisterNetEvent('ingame_configurator:getFile', function(reqId, data)
    local src = source
    if not isAdmin(src) then
        return deny(src, reqId, 'Access denied')
    end

    local res = data and trim(data.resource or '')
    local rel = data and trim(data.file or '')
    if res == '' or rel == '' or not isAllowedFile(rel) then
        return deny(src, reqId, 'Invalid file request')
    end

    local content = LoadResourceFile(res, rel)
    if not content then
        local root = GetResourcePath(res)
        if root then
            local full = normalizePath(root) .. '/' .. normalizePath(rel)
            if isWindows() then full = full:gsub('/', '\\') end
            local fh = io.open(full, 'rb')
            if fh then
                content = fh:read('*a')
                fh:close()
            end
        end
    end

    if not content then
        return deny(src, reqId, 'File not found or cannot be read.')
    end

    if #content > Config.MaxFileSize then
        return deny(src, reqId, 'File is too large to edit in-game.')
    end

    reply(src, reqId, {
        ok = true,
        content = content,
        resource = res,
        file = rel,
        state = GetResourceState(res),
        protected = Config.ProtectedRestarts[res] == true
    })
end)

RegisterNetEvent('ingame_configurator:saveFile', function(reqId, data)
    local src = source
    if not isAdmin(src) then
        return deny(src, reqId, 'Access denied')
    end

    local res = data and trim(data.resource or '')
    local rel = data and trim(data.file or '')
    local content = data and data.content
    local shouldRestart = data and data.restart == true

    if type(content) ~= 'string' then
        return deny(src, reqId, 'Invalid file contents.')
    end
    if #content > Config.MaxFileSize then
        return deny(src, reqId, 'File is too large to save.')
    end

    local ok, err = writeFile(res, rel, content)
    if not ok then
        return deny(src, reqId, err or 'Save failed.')
    end
    fileCache[res] = nil

    local restarted = false
    if shouldRestart then
        if Config.ProtectedRestarts[res] then
            notify(src, 'Saved, but this resource is protected from live restart.', 'inform')
        elseif res == GetCurrentResourceName() then
            notify(src, 'Saved. Restart this resource from txAdmin / server console.', 'inform')
        else
            StopResource(res)
            Wait(400)
            local started = StartResource(res)
            if started then
                restarted = true
            else
                notify(src, 'Saved, but ' .. res .. ' failed to start. Check the server console.', 'error')
            end
        end
    end

    reply(src, reqId, {
        ok = true,
        restarted = restarted,
        message = restarted and 'Saved and resource restarted.' or 'Changes saved.'
    })

    print(('[ingame_configurator] %s saved %s/%s%s'):format(
        GetPlayerName(src) or ('id:' .. src),
        res,
        rel,
        restarted and ' + restart' or ''
    ))
end)

AddEventHandler('playerDropped', function()
    local src = source
    scanGen[src] = (scanGen[src] or 0) + 1
end)

RegisterNetEvent('ingame_configurator:closed', function()
    local src = source
    scanGen[src] = (scanGen[src] or 0) + 1
end)
