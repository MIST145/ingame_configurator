local nuiOpen = false
local pending = {}
local reqId = 0
local capturingCoords = false

local function notify(message, nType)
    if GetResourceState('ox_lib') == 'started' then
        pcall(function()
            exports.ox_lib:notify({
                title = 'Configurator',
                description = message,
                type = nType or 'inform'
            })
        end)
        return
    end

    BeginTextCommandThefeedPost('STRING')
    AddTextComponentSubstringPlayerName(message)
    EndTextCommandThefeedPostTicker(false, false)
end

local function currentPlayerPos()
    local ped = PlayerPedId()
    local ent = ped
    if IsPedInAnyVehicle(ped, false) then
        local veh = GetVehiclePedIsIn(ped, false)
        if veh and veh ~= 0 then
            ent = veh
        end
    end
    local coords = GetEntityCoords(ent)
    return {
        x = coords.x + 0.0,
        y = coords.y + 0.0,
        z = coords.z + 0.0,
        w = GetEntityHeading(ent) + 0.0
    }
end

local function releaseFocus()
    SetNuiFocus(false, false)
    SetNuiFocusKeepInput(false)
    SetPauseMenuActive(false)
end

local function closeEditor()
    capturingCoords = false
    nuiOpen = false
    releaseFocus()
    SendNUIMessage({ action = 'close' })
    TriggerServerEvent('ingame_configurator:closed')
end

local function stopCoordCapture(result)
    capturingCoords = false
    if nuiOpen then
        SetNuiFocus(true, true)
        SetNuiFocusKeepInput(false)
    else
        releaseFocus()
    end
    SendNUIMessage(result)
end

local function startCoordCapture(kind)
    if capturingCoords then return end
    capturingCoords = true
    SetNuiFocus(false, false)

    local hint = 'Walk to the location. Press ~INPUT_PICKUP~ to save coords, ~INPUT_FRONTEND_RRIGHT~ to cancel.'
    if kind == 'vector4' or kind == 'table4' or kind == 'array4' then
        hint = 'Walk and face the heading you want. ~INPUT_PICKUP~ saves vector4 (x, y, z, heading). ~INPUT_FRONTEND_RRIGHT~ cancel.'
    elseif kind == 'vector2' or kind == 'table2' or kind == 'array2' then
        hint = 'Walk to the location. ~INPUT_PICKUP~ saves vector2 (x, y). ~INPUT_FRONTEND_RRIGHT~ cancel.'
    elseif kind == 'heading' then
        hint = 'Face the direction you want. ~INPUT_PICKUP~ saves heading. ~INPUT_FRONTEND_RRIGHT~ cancel.'
    else
        hint = 'Walk to the location. ~INPUT_PICKUP~ saves vector3 (x, y, z). ~INPUT_FRONTEND_RRIGHT~ cancel.'
    end

    CreateThread(function()
        while capturingCoords do
            Wait(0)
            DisableControlAction(0, 200, true)
            DisableControlAction(0, 199, true)
            DisableControlAction(0, 322, true)

            BeginTextCommandDisplayHelp('STRING')
            AddTextComponentSubstringPlayerName(hint)
            EndTextCommandDisplayHelp(0, false, false, -1)

            local pos = currentPlayerPos()
            DrawMarker(28, pos.x, pos.y, pos.z, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.22, 0.22, 0.22, 59, 130, 246, 200, false, false, 2, false, nil, nil, false)

            if IsControlJustPressed(0, 38) or IsDisabledControlJustPressed(0, 38) then
                stopCoordCapture({
                    action = 'coordCapture',
                    ok = true,
                    x = pos.x,
                    y = pos.y,
                    z = pos.z,
                    w = pos.w
                })
            elseif IsControlJustPressed(0, 177) or IsControlJustPressed(0, 194) or IsControlJustPressed(0, 202)
                or IsDisabledControlJustPressed(0, 177) or IsDisabledControlJustPressed(0, 200) then
                stopCoordCapture({
                    action = 'coordCapture',
                    ok = false,
                    cancelled = true
                })
            end
        end
    end)
end

local function nextId()
    reqId = reqId + 1
    return ('%s_%s'):format(GetGameTimer(), reqId)
end

local function askServer(eventName, payload, nuiCb)
    local id = nextId()
    pending[id] = nuiCb
    TriggerServerEvent(eventName, id, payload or {})

    SetTimeout(20000, function()
        if pending[id] then
            pending[id]({ ok = false, error = 'Request timed out.' })
            pending[id] = nil
        end
    end)
end

RegisterNetEvent('ingame_configurator:response', function(id, result)
    local cb = pending[id]
    if not cb then return end
    pending[id] = nil
    cb(result or { ok = false, error = 'Empty response' })
end)

RegisterNetEvent('ingame_configurator:notify', function(message, nType)
    notify(message, nType)
end)

RegisterNetEvent('ingame_configurator:open', function(payload)
    nuiOpen = true
    SetPauseMenuActive(false)
    SetNuiFocus(true, true)
    SetNuiFocusKeepInput(false)
    SendNUIMessage({
        action = 'open',
        resources = payload and payload.resources or {},
        loading = payload and payload.loading == true,
        scanned = payload and payload.scanned or 0,
        total = payload and payload.total or 0,
        playerName = GetPlayerName(PlayerId())
    })
end)

RegisterNetEvent('ingame_configurator:addResources', function(payload)
    if not nuiOpen then return end
    SendNUIMessage({
        action = 'addResources',
        resources = payload and payload.resources or {},
        scanned = payload and payload.scanned,
        total = payload and payload.total
    })
end)

RegisterNetEvent('ingame_configurator:scanProgress', function(payload)
    if not nuiOpen then return end
    SendNUIMessage({
        action = 'scanProgress',
        resources = payload and payload.resources or {},
        scanned = payload and payload.scanned or 0,
        total = payload and payload.total or 0
    })
end)

RegisterNetEvent('ingame_configurator:scanDone', function(payload)
    if not nuiOpen then return end
    SendNUIMessage({
        action = 'scanDone',
        scanned = payload and payload.scanned,
        total = payload and payload.total
    })
end)

RegisterNetEvent('ingame_configurator:forceClose', function()
    closeEditor()
end)

local function requestOpen()
    if capturingCoords then
        stopCoordCapture({ action = 'coordCapture', ok = false, cancelled = true })
    end
    if nuiOpen then
        closeEditor()
        return
    end
    TriggerServerEvent('ingame_configurator:requestOpen')
end

RegisterCommand(Config.Command, function()
    requestOpen()
end, false)

if Config.OpenKey and Config.OpenKey ~= '' and Config.OpenKey ~= false then
    RegisterKeyMapping(Config.Command, 'Open in-game config editor', 'keyboard', Config.OpenKey)
end

TriggerEvent('chat:addSuggestion', '/' .. Config.Command, 'Open the admin in-game config editor')

RegisterNUICallback('close', function(_, cb)
    cb({ ok = true })
    capturingCoords = false
    nuiOpen = false
    releaseFocus()
    TriggerServerEvent('ingame_configurator:closed')
end)

RegisterNUICallback('ready', function(_, cb)
    cb({ ok = true, inGame = true })
end)

RegisterNUICallback('getResources', function(_, cb)
    askServer('ingame_configurator:getResources', {}, cb)
end)

RegisterNUICallback('refreshResources', function(_, cb)
    cb({ ok = true })
    TriggerServerEvent('ingame_configurator:refresh')
end)

RegisterNUICallback('getFiles', function(data, cb)
    askServer('ingame_configurator:getFiles', data, cb)
end)

RegisterNUICallback('getFile', function(data, cb)
    askServer('ingame_configurator:getFile', data, cb)
end)

RegisterNUICallback('saveFile', function(data, cb)
    askServer('ingame_configurator:saveFile', data, cb)
end)

RegisterNUICallback('getPosition', function(_, cb)
    local pos = currentPlayerPos()
    pos.ok = true
    cb(pos)
end)

RegisterNUICallback('beginCoordCapture', function(data, cb)
    startCoordCapture(data and data.kind or 'vector3')
    cb({ ok = true })
end)

RegisterNUICallback('cancelCoordCapture', function(_, cb)
    if capturingCoords then
        stopCoordCapture({ action = 'coordCapture', ok = false, cancelled = true })
    end
    cb({ ok = true })
end)

RegisterNUICallback('notify', function(data, cb)
    notify(data and data.message or '', data and data.type or 'inform')
    cb({ ok = true })
end)

CreateThread(function()
    while true do
        if nuiOpen and not capturingCoords then
            DisableControlAction(0, 199, true)
            DisableControlAction(0, 200, true)
            DisableControlAction(0, 322, true)
            if IsPauseMenuActive() then
                SetPauseMenuActive(false)
            end
            Wait(0)
        else
            Wait(200)
        end
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    capturingCoords = false
    nuiOpen = false
    releaseFocus()
end)
