(function () {
  const MOCK_LUA = `Config = {}

Config.Locale = Locales["en"]

-- Max transactions shown in the menu
Config.maxTransactionDisplay = 25

-- true = qtarget/qbtarget/ox_target | false = Help Text
Config.useTarget = true

Config.maxSalary = 50000

Config.defaultAccount = "money"

Config.multiJob = false

--[[
    Don't forget to add your Discord webhook
    in server/webhooks.lua
]]

Config.bossMenus = {
    {
        job = "police",
        grades = 3,
        coords = vector3(461.4779, -985.2962, 30.2609),
        spawn = vector4(461.4779, -985.2962, 30.2609, 90.0),
        blip = vec2(461.47, -985.29),
        offset = { x = 0.0, y = 0.0, z = 1.0 },
        defaultPermissions = {
            overview = {
                deposit = true,
                withdraw = true,
                stash = true,
                wardrobe = true
            },
            employeeManagement = {
                giveBonus = true,
                promote = true,
                fire = true,
                hire = true,
                manageSalary = true
            }
        }
    }
}
`;

  const MOCK_RESOURCES = [
    { name: 'nass_fighting', state: 'stopped', protected: false, files: [{ path: 'config.lua', name: 'config.lua', sizeLabel: '8.1 KB', isConfig: true }] },
    { name: 'nass_lib', state: 'started', protected: false, files: [{ path: 'config.lua', name: 'config.lua', sizeLabel: '4.2 KB', isConfig: true }] },
    { name: 'nass_mapeditor', state: 'started', protected: false, files: [{ path: 'config.lua', name: 'config.lua', sizeLabel: '12.4 KB', isConfig: true }] },
    { name: 'nass_multicharacter', state: 'started', protected: false, files: [{ path: 'config.lua', name: 'config.lua', sizeLabel: '13.6 KB', isConfig: true }] },
    { name: 'nass_musicplayer', state: 'started', protected: false, files: [{ path: 'shared/config.lua', name: 'config.lua', sizeLabel: '6.0 KB', isConfig: true }] }
  ];

  const state = {
    inGame: typeof window.invokeNative === 'function',
    open: false,
    mode: 'easy',
    resources: [],
    filter: '',
    expanded: {},
    selected: null,
    source: '',
    originalSource: '',
    roots: [],
    kind: 'lua',
    parseError: '',
    dirty: false,
    loading: false,
    saving: false,
    scanScanned: 0,
    scanTotal: 0,
    scanToken: 0,
    confirmWait: null
  };

  const els = {
    app: document.getElementById('app'),
    scriptList: document.getElementById('scriptList'),
    searchInput: document.getElementById('searchInput'),
    easyView: document.getElementById('easyView'),
    advancedView: document.getElementById('advancedView'),
    emptyView: document.getElementById('emptyView'),
    codeEditor: document.getElementById('codeEditor'),
    codeHighlight: document.getElementById('codeHighlight'),
    lineNumbers: document.getElementById('lineNumbers'),
    fieldCount: document.getElementById('fieldCount'),
    fileMeta: document.getElementById('fileMeta'),
    dirtyLabel: document.getElementById('dirtyLabel'),
    saveBtn: document.getElementById('saveBtn'),
    restartBtn: document.getElementById('restartBtn'),
    discardBtn: document.getElementById('discardBtn'),
    closeBtn: document.getElementById('closeBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    toast: document.getElementById('toast'),
    captureHud: document.getElementById('captureHud'),
    scanStatus: document.getElementById('scanStatus'),
    scanLabel: document.getElementById('scanLabel'),
    scanPercent: document.getElementById('scanPercent'),
    scanBarFill: document.getElementById('scanBarFill'),
    scanBanner: document.getElementById('scanBanner'),
    scanBannerTitle: document.getElementById('scanBannerTitle'),
    scanBannerMeta: document.getElementById('scanBannerMeta'),
    scanBannerFill: document.getElementById('scanBannerFill'),
    confirmModal: document.getElementById('confirmModal'),
    confirmText: document.getElementById('confirmText'),
    confirmYes: document.getElementById('confirmYes'),
    confirmNo: document.getElementById('confirmNo')
  };

  let captureTarget = null;

  function resourceName() {
    try {
      return window.GetParentResourceName();
    } catch (e) {
      return 'ingame_configurator';
    }
  }

  async function nui(name, data) {
    if (!state.inGame) return mockNui(name, data);
    try {
      const res = await fetch('https://' + resourceName() + '/' + name, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data || {})
      });
      const text = await res.text();
      if (!text) return { ok: true };
      try {
        return JSON.parse(text);
      } catch (e) {
        return { ok: true };
      }
    } catch (err) {
      return { ok: false, error: 'NUI request failed' };
    }
  }

  function askConfirm(message, yesLabel) {
    if (els.confirmModal) {
      return new Promise(function (resolve) {
        if (state.confirmWait) state.confirmWait(false);
        state.confirmWait = resolve;
        els.confirmText.textContent = message;
        if (els.confirmYes) els.confirmYes.textContent = yesLabel || 'Continue';
        els.confirmModal.classList.remove('hidden');
      });
    }
    return Promise.resolve(true);
  }

  function finishConfirm(ok) {
    if (els.confirmModal) els.confirmModal.classList.add('hidden');
    const wait = state.confirmWait;
    state.confirmWait = null;
    if (wait) wait(!!ok);
  }

  function mockNui(name, data) {
    if (name === 'getResources') return Promise.resolve({ ok: true, resources: MOCK_RESOURCES });
    if (name === 'getFile') {
      return Promise.resolve({ ok: true, content: MOCK_LUA, resource: data.resource, file: data.file, protected: false });
    }
    if (name === 'saveFile') {
      return Promise.resolve({ ok: true, restarted: !!data.restart, message: data.restart ? 'Saved and resource restarted.' : 'Changes saved.' });
    }
    if (name === 'getPosition') {
      return Promise.resolve({ ok: true, x: 461.4779, y: -985.2962, z: 30.2609, w: 90.0 });
    }
    if (name === 'beginCoordCapture') {
      setTimeout(function () {
        window.postMessage({ action: 'coordCapture', ok: true, x: 461.4779, y: -985.2962, z: 30.2609, w: 90.0 }, '*');
      }, 400);
      return Promise.resolve({ ok: true });
    }
    if (name === 'cancelCoordCapture') return Promise.resolve({ ok: true });
    if (name === 'close') return Promise.resolve({ ok: true });
    if (name === 'refreshResources') return Promise.resolve({ ok: true });
    if (name === 'getFiles') {
      const found = MOCK_RESOURCES.find(function (r) { return r.name === (data && data.resource); });
      return Promise.resolve({ ok: true, files: (found && found.files) || [] });
    }
    return Promise.resolve({ ok: true });
  }

  function toast(message, type) {
    els.toast.textContent = message;
    els.toast.className = 'toast ' + (type || 'success');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { els.toast.classList.add('hidden'); }, 2800);
    if (state.inGame) nui('notify', { message: message, type: type === 'error' ? 'error' : 'success' });
  }

  function vectorKind(node) {
    if (node.type === 'vector2' || node.type === 'vector3' || node.type === 'vector4') return node.type;
    if (node.coordKind) return node.coordKind;
    if (node.isHeading) return 'heading';
    return 'vector3';
  }

  function applyPlayerPos(node, pos) {
    if (!pos) return;
    if (node.type === 'vector2' || node.type === 'vector3' || node.type === 'vector4') {
      node.value = {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        w: pos.w,
        dims: node.type === 'vector4' ? 4 : node.type === 'vector2' ? 2 : 3
      };
      node.dirty = true;
      return;
    }
    if (node.coordMap) {
      if (node.coordMap.x) { node.coordMap.x.value = pos.x; node.coordMap.x.dirty = true; }
      if (node.coordMap.y) { node.coordMap.y.value = pos.y; node.coordMap.y.dirty = true; }
      if (node.coordMap.z) { node.coordMap.z.value = pos.z; node.coordMap.z.dirty = true; }
      if (node.coordMap.w) { node.coordMap.w.value = pos.w; node.coordMap.w.dirty = true; }
      node.dirty = true;
      return;
    }
    if (node.isHeading) {
      node.value = pos.w;
      node.dirty = true;
    }
  }

  function captureHint(kind) {
    if (kind === 'vector4' || kind === 'table4' || kind === 'array4') {
      return 'Walk there and face the heading you want, then press E. Saves x, y, z and heading.';
    }
    if (kind === 'vector2' || kind === 'table2' || kind === 'array2') {
      return 'Walk to the location, then press E. Saves x and y.';
    }
    if (kind === 'heading') {
      return 'Face the direction you want, then press E to save heading.';
    }
    return 'Walk to the location, then press E. Saves x, y and z.';
  }

  async function useCurrentPos(node) {
    const pos = await nui('getPosition', {});
    if (!pos || pos.ok === false) return toast('Could not read player position', 'error');
    applyPlayerPos(node, pos);
    setDirty(true);
    renderEasy();
    const label = (node.type && node.type.indexOf('vector') === 0)
      ? ConfigParser.toLua(node)
      : (node.isHeading ? ('heading ' + pos.w.toFixed(2)) : 'your current position');
    toast('Used current position as ' + label, 'success');
  }

  async function startWalkCapture(node) {
    captureTarget = node;
    const kind = vectorKind(node);
    els.app.classList.add('hidden');
    document.getElementById('captureTitle').textContent = kind === 'heading' ? 'Set heading' : 'Set position';
    document.getElementById('captureHint').textContent = captureHint(kind) + ' Backspace cancels.';
    els.captureHud.classList.remove('hidden');
    await nui('beginCoordCapture', { kind: kind });
  }

  function endCapture(data) {
    els.captureHud.classList.add('hidden');
    if (state.open) els.app.classList.remove('hidden');
    const node = captureTarget;
    captureTarget = null;
    if (!node) return;
    if (!data || !data.ok) {
      toast('Position capture cancelled', 'error');
      return;
    }
    applyPlayerPos(node, data);
    setDirty(true);
    renderEasy();
    const label = (node.type && node.type.indexOf('vector') === 0)
      ? ConfigParser.toLua(node)
      : 'the format this script uses';
    toast('Captured as ' + label, 'success');
  }

  function coordButtons(node, walkLabel) {
    const actions = document.createElement('div');
    actions.className = 'vector-actions';
    const nowBtn = document.createElement('button');
    nowBtn.className = 'btn btn-green btn-sm';
    nowBtn.type = 'button';
    nowBtn.textContent = node.isHeading ? 'Use Current Heading' : 'Use Current Position';
    nowBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      useCurrentPos(node);
    });
    const walkBtn = document.createElement('button');
    walkBtn.className = 'btn btn-blue btn-sm';
    walkBtn.type = 'button';
    walkBtn.textContent = walkLabel || 'Set Position';
    walkBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      startWalkCapture(node);
    });
    actions.appendChild(nowBtn);
    actions.appendChild(walkBtn);
    return actions;
  }

  function humanize(key) {
    if (/^\d+$/.test(String(key))) return 'Item ' + key;
    return String(key)
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function describe(node) {
    if (node.comment) return node.comment;
    const parent = (node.path || []).slice(1, -1).map(humanize).join(' ');
    if (parent) return humanize(node.name) + ' setting for ' + parent;
    return 'Set the ' + humanize(node.name).toLowerCase() + ' for the script';
  }

  function svg(path) {
    return '<svg viewBox="0 0 24 24"><path d="' + path + '"></path></svg>';
  }

  function iconFor(type) {
    if (type === 'table') return svg('M12 15.5A3.5 3.5 0 1012 8.5a3.5 3.5 0 000 7zM19.4 15a7.9 7.9 0 000-6l2-1.2-2-3.4-2.3.7A8 8 0 0013 3h-2a8 8 0 00-4.1 2.1L4.6 4.4l-2 3.4L4.6 9a7.9 7.9 0 000 6l-2 1.2 2 3.4 2.3-.7A8 8 0 0011 21h2a8 8 0 004.1-2.1l2.3.7 2-3.4-2-1.2z');
    if (type === 'vector2' || type === 'vector3' || type === 'vector4') return svg('M12 21s7-5.2 7-11a7 7 0 10-14 0c0 5.8 7 11 7 11zm0-9.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3z');
    if (type === 'boolean') return svg('M12 3l2.2 6.6H21l-5.4 4 2.1 6.4L12 16.8 6.3 20l2.1-6.4L3 9.6h6.8L12 3z');
    return '';
  }

  function setDirty(v) {
    state.dirty = v;
    els.dirtyLabel.classList.toggle('hidden', !v);
    updateActionButtons();
  }

  function updateActionButtons() {
    const hasFile = !!state.selected;
    const busy = !!state.saving;
    if (els.saveBtn) {
      els.saveBtn.disabled = !hasFile || busy;
      els.saveBtn.textContent = busy && !state.savingRestart ? 'Saving…' : 'Save Changes';
    }
    if (els.restartBtn) {
      els.restartBtn.disabled = !hasFile || busy || !!(state.selected && state.selected.protected);
      els.restartBtn.textContent = busy && state.savingRestart ? 'Restarting…' : 'Save & Restart';
    }
    if (els.discardBtn) els.discardBtn.disabled = !hasFile || busy || !state.dirty;
  }

  function clearDirtyTree(nodes) {
    (nodes || []).forEach(function (n) {
      n.dirty = false;
      if (n.value && typeof n.value === 'object') {
        try { n.original = JSON.parse(JSON.stringify(n.value)); } catch (e) { n.original = n.value; }
      } else {
        n.original = n.value;
      }
      if (n.children && n.children.length) clearDirtyTree(n.children);
    });
  }

  function parseCurrent() {
    const parsed = ConfigParser.parseConfig(state.source, state.selected && state.selected.file);
    state.kind = parsed.kind;
    state.parseError = parsed.ok ? '' : (parsed.error || 'Parse failed');
    state.roots = parsed.roots || [];
    if (state.roots[0]) state.roots[0].expanded = true;
    els.fieldCount.textContent = 'Found ' + ConfigParser.countFields(state.roots) + ' config fields.';
  }

  function showViews() {
    const hasFile = !!state.selected;
    els.emptyView.classList.toggle('hidden', hasFile);
    els.easyView.classList.toggle('hidden', !hasFile || state.mode !== 'easy');
    els.advancedView.classList.toggle('hidden', !hasFile || state.mode !== 'advanced');
  }

  function renderEditor() {
    const src = els.codeEditor.value;
    els.codeHighlight.innerHTML = ConfigParser.highlightLua(src) + '\n';
    const lines = src.split('\n').length;
    let nums = '';
    for (let i = 1; i <= lines; i++) nums += i + '\n';
    els.lineNumbers.textContent = nums;
  }

  function syncScroll() {
    els.codeHighlight.scrollTop = els.codeEditor.scrollTop;
    els.codeHighlight.scrollLeft = els.codeEditor.scrollLeft;
    els.lineNumbers.scrollTop = els.codeEditor.scrollTop;
  }

  function typeLabel(node) {
    if (node.ctor) return node.ctor;
    if (node.coordKind) return node.coordKind.indexOf('4') >= 0 ? 'coords + heading' : node.coordKind.indexOf('2') >= 0 ? 'coords xy' : 'coords';
    if (node.type === 'float' || node.type === 'number') return 'number';
    return node.type;
  }

  function renderNode(node, depth) {
    const wrap = document.createElement('div');
    wrap.className = 'node ' + node.type;
    const row = document.createElement('div');
    row.className = 'node-row';

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 24 24');
    chevron.setAttribute('class', 'chevron' + (node.expanded ? ' open' : ''));
    chevron.innerHTML = '<path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>';

    const icon = document.createElement('div');
    icon.className = 'type-icon ' + node.type;
    if (node.type === 'int' || node.type === 'float' || node.type === 'number') icon.textContent = '#';
    else if (node.type === 'string' || node.type === 'expression') icon.textContent = 'T';
    else icon.innerHTML = iconFor(node.type);

    const copy = document.createElement('div');
    copy.className = 'node-copy';
    copy.innerHTML = '<div class="node-title">' + escapeHtml(humanize(node.name)) +
      ' <span class="node-type">(' + typeLabel(node) + ')</span></div>' +
      '<div class="node-desc">' + escapeHtml(describe(node)) + '</div>';

    if (node.type === 'table') row.appendChild(chevron);
    else {
      const spacer = document.createElement('div');
      spacer.style.width = '16px';
      row.appendChild(spacer);
    }
    row.appendChild(icon);
    row.appendChild(copy);
    wrap.appendChild(row);

    if (node.type === 'table') {
      const kids = document.createElement('div');
      kids.className = 'children';
      if (!node.expanded) kids.style.display = 'none';
      (node.children || []).forEach(function (child) {
        kids.appendChild(renderNode(child, depth + 1));
      });
      wrap.appendChild(kids);
      if (node.coordKind) {
        const tools = document.createElement('div');
        tools.className = 'node-body';
        const kindLabel = node.coordKind.indexOf('4') >= 0 ? 'Set Position (xyz + heading)' : node.coordKind.indexOf('2') >= 0 ? 'Set Position (xy)' : 'Set Position (xyz)';
        tools.appendChild(coordButtons(node, kindLabel));
        wrap.insertBefore(tools, kids);
      }
      row.addEventListener('click', function () {
        node.expanded = !node.expanded;
        chevron.classList.toggle('open', node.expanded);
        kids.style.display = node.expanded ? '' : 'none';
      });
    } else {
      const body = document.createElement('div');
      body.className = 'node-body';
      body.appendChild(renderControl(node));
      wrap.appendChild(body);
    }
    return wrap;
  }

  function renderControl(node) {
    if (node.type === 'boolean') {
      const label = document.createElement('label');
      label.className = 'check' + (node.value ? '' : ' disabled');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!node.value;
      const text = document.createElement('span');
      text.textContent = node.value ? 'Enabled' : 'Disabled';
      input.addEventListener('change', function () {
        node.value = input.checked;
        node.dirty = true;
        text.textContent = node.value ? 'Enabled' : 'Disabled';
        label.classList.toggle('disabled', !node.value);
        setDirty(true);
      });
      label.appendChild(input);
      label.appendChild(text);
      return label;
    }

    if (node.type === 'vector2' || node.type === 'vector3' || node.type === 'vector4') {
      const wrap = document.createElement('div');
      wrap.className = 'vector-row';
      const dims = node.type === 'vector4' ? 4 : node.type === 'vector2' ? 2 : 3;
      if (!node.value) node.value = { x: 0, y: 0, z: 0, w: 0, dims: dims };
      const comps = document.createElement('div');
      comps.className = 'vector-comps dims-' + dims;
      const keys = dims === 2 ? ['x', 'y'] : dims === 4 ? ['x', 'y', 'z', 'w'] : ['x', 'y', 'z'];
      const labels = { x: 'X', y: 'Y', z: 'Z', w: 'Heading' };
      const preview = document.createElement('div');
      preview.className = 'vector-preview';
      preview.textContent = ConfigParser.toLua(node);
      keys.forEach(function (k) {
        const field = document.createElement('div');
        field.className = 'vec-field';
        const lab = document.createElement('label');
        lab.textContent = labels[k];
        const inp = document.createElement('input');
        inp.className = 'field-input';
        inp.type = 'number';
        inp.step = '0.0001';
        inp.value = node.value[k] == null ? 0 : node.value[k];
        inp.addEventListener('input', function () {
          const parsed = parseFloat(inp.value);
          node.value[k] = Number.isFinite(parsed) ? parsed : 0;
          node.dirty = true;
          preview.textContent = ConfigParser.toLua(node);
          setDirty(true);
        });
        field.appendChild(lab);
        field.appendChild(inp);
        comps.appendChild(field);
      });
      const ctor = ConfigParser.vectorCtor(node);
      const walkLabel = dims === 4
        ? 'Set Position (' + ctor + ' + heading)'
        : 'Set Position (' + ctor + ')';
      wrap.appendChild(comps);
      wrap.appendChild(preview);
      wrap.appendChild(coordButtons(node, walkLabel));
      return wrap;
    }

    const input = document.createElement('input');
    input.className = 'field-input';
    if (node.type === 'int' || node.type === 'float' || node.type === 'number') {
      input.type = 'number';
      if (node.type === 'int') input.step = '1';
      else input.step = '0.01';
      input.value = node.value == null ? 0 : node.value;
      input.addEventListener('input', function () {
        const parsed = node.type === 'int' ? parseInt(input.value, 10) : parseFloat(input.value);
        node.value = Number.isFinite(parsed) ? parsed : 0;
        node.dirty = true;
        setDirty(true);
      });
    } else {
      input.type = 'text';
      input.value = node.type === 'expression' || node.type === 'function' ? (node.value || node.raw || '') : (node.value == null ? '' : String(node.value));
      input.addEventListener('input', function () {
        node.value = input.value;
        node.dirty = true;
        setDirty(true);
      });
    }
    if (node.isHeading) {
      const wrap = document.createElement('div');
      wrap.className = 'vector-row';
      wrap.appendChild(input);
      wrap.appendChild(coordButtons(node, 'Set Heading'));
      return wrap;
    }
    return input;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]);
    });
  }

  function renderEasy() {
    els.easyView.innerHTML = '';
    if (state.parseError) {
      const err = document.createElement('div');
      err.className = 'empty-card';
      err.style.margin = '24px';
      err.innerHTML = '<h3>Easy mode could not parse this file</h3><p>' + escapeHtml(state.parseError) + '</p><p>Use Advanced mode to edit the source directly.</p>';
      els.easyView.appendChild(err);
      return;
    }
    if (!state.roots.length) {
      const err = document.createElement('div');
      err.className = 'empty-card';
      err.style.margin = '24px auto';
      err.innerHTML = '<h3>No config table found</h3><p>This file does not contain a readable Config table. Switch to Advanced to edit it as source.</p>';
      els.easyView.appendChild(err);
      return;
    }
    state.roots.forEach(function (root) {
      els.easyView.appendChild(renderNode(root, 0));
    });
  }

  function dedupeFiles(files) {
    const seen = {};
    const out = [];
    (files || []).forEach(function (file) {
      const key = String((file && file.path) || '').replace(/\\/g, '/').toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push(file);
    });
    return out;
  }

  function renderScripts() {
    const q = state.filter.trim().toLowerCase();
    const list = state.resources.filter(function (r) {
      return !q || r.name.toLowerCase().indexOf(q) !== -1;
    });
    els.scriptList.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'scan-status';
      empty.textContent = state.loading ? 'Looking for config files…' : 'No config files found.';
      els.scriptList.appendChild(empty);
      return;
    }
    list.forEach(function (res) {
      const item = document.createElement('div');
      item.className = 'script-item';
      const row = document.createElement('div');
      row.className = 'script-row';
      const open = !!state.expanded[res.name];
      row.innerHTML =
        '<svg class="chevron' + (open ? ' open' : '') + '" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>' +
        '<svg class="folder-ico" viewBox="0 0 24 24"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"></path></svg>' +
        '<span>' + escapeHtml(res.name) + '</span>' +
        '<span class="badge ' + (res.state === 'started' ? 'started' : 'stopped') + '">' + res.state + '</span>';
      item.appendChild(row);
      const files = document.createElement('div');
      files.className = 'files';
      if (!open) files.style.display = 'none';
      dedupeFiles(res.files).forEach(function (file) {
        const frow = document.createElement('div');
        frow.className = 'file-row';
        if (state.selected && state.selected.resource === res.name && state.selected.file === file.path) frow.classList.add('active');
        frow.innerHTML =
          '<svg class="file-ico" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"></path><path d="M14 3v5h5"></path></svg>' +
          '<span>' + escapeHtml(file.path) + '</span>' +
          '<span class="file-size">' + escapeHtml(file.sizeLabel || '') + '</span>';
        frow.addEventListener('click', function (e) {
          e.stopPropagation();
          openFile(res, file);
        });
        files.appendChild(frow);
      });
      row.addEventListener('click', function () {
        const next = !state.expanded[res.name];
        state.expanded[res.name] = next;
        renderScripts();
        if (next && !res._fullScan) loadResourceFiles(res);
      });
      item.appendChild(files);
      els.scriptList.appendChild(item);
    });
  }

  async function loadResourceFiles(res) {
    if (!res || res._loadingFiles) return;
    res._loadingFiles = true;
    const result = await nui('getFiles', { resource: res.name, force: true });
    res._loadingFiles = false;
    if (!result || !result.ok) return;
    res.files = dedupeFiles(result.files || []);
    res.filesLoaded = true;
    res._fullScan = true;
    const idx = state.resources.findIndex(function (r) { return r.name === res.name; });
    if (idx >= 0) state.resources[idx] = res;
    renderScripts();
  }

  async function openFile(res, file) {
    if (state.dirty) {
      const ok = await askConfirm('Discard unsaved changes and open this file?');
      if (!ok) return;
    }
    const result = await nui('getFile', { resource: res.name, file: file.path });
    if (!result || !result.ok) {
      toast((result && result.error) || 'Could not open file', 'error');
      return;
    }
    state.selected = { resource: res.name, file: file.path, protected: !!res.protected };
    state.source = result.content || '';
    state.originalSource = state.source;
    setDirty(false);
    els.codeEditor.value = state.source;
    parseCurrent();
    els.fileMeta.textContent = res.name + '  /  ' + file.path;
    els.restartBtn.disabled = !!res.protected;
    state.selected.protected = !!res.protected;
    renderEditor();
    renderEasy();
    renderScripts();
    showViews();
    updateActionButtons();
  }

  function buildSaveContent() {
    if (state.mode === 'advanced') return els.codeEditor.value;
    if (state.kind === 'json') return ConfigParser.applyJsonTree(state.roots);
    return ConfigParser.applyTree(state.source, state.roots);
  }

  async function save(restart) {
    if (!state.selected) return toast('Open a config file first', 'error');
    if (state.saving) return;
    if (restart) {
      if (state.selected.protected) {
        return toast('This resource is protected. You can save, but not restart it from here.', 'error');
      }
      const ok = await askConfirm(
        'Save ' + state.selected.file + ' and restart ' + state.selected.resource + '? The script will restart live.',
        'Save & Restart'
      );
      if (!ok) return;
    }

    state.saving = true;
    state.savingRestart = !!restart;
    updateActionButtons();

    const content = buildSaveContent();
    const result = await nui('saveFile', {
      resource: state.selected.resource,
      file: state.selected.file,
      content: content,
      restart: !!restart
    });

    state.saving = false;
    state.savingRestart = false;
    updateActionButtons();

    if (!result || !result.ok) {
      toast((result && result.error) || 'Save failed', 'error');
      return;
    }

    state.source = content;
    state.originalSource = content;
    els.codeEditor.value = content;
    setDirty(false);
    clearDirtyTree(state.roots);
    renderEditor();
    toast(result.message || (restart ? 'Saved and resource restarted.' : 'Changes saved.'), 'success');
  }

  async function refreshResources() {
    state.loading = true;
    state.scanScanned = 0;
    state.scanTotal = 0;
    state.scanToken = (state.scanToken || 0) + 1;
    state.resources = [];
    updateScanStatus();
    renderScripts();
    await nui('refreshResources', {});
  }

  function setMode(mode) {
    if (mode === state.mode) return;
    if (mode === 'advanced') {
      if (state.selected && state.mode === 'easy' && state.dirty) {
        state.source = buildSaveContent();
        els.codeEditor.value = state.source;
        renderEditor();
      }
    } else if (state.selected) {
      state.source = els.codeEditor.value;
      parseCurrent();
      renderEasy();
    }
    state.mode = mode;
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.classList.toggle('active', tab.dataset.mode === mode);
    });
    showViews();
  }

  function closeUI() {
    if (state.confirmWait) finishConfirm(false);
    if (captureTarget) {
      nui('cancelCoordCapture', {});
      endCapture({ ok: false, cancelled: true });
    }
    state.open = false;
    state.loading = false;
    els.app.classList.add('hidden');
    els.captureHud.classList.add('hidden');
    nui('close', {});
  }

  function updateScanStatus() {
    const total = state.scanTotal || 0;
    const scanned = state.scanScanned || 0;
    const known = total > 0;
    const pct = known ? Math.min(100, Math.round((scanned / total) * 100)) : 0;
    const label = known
      ? ('Loading scripts ' + scanned + ' / ' + total)
      : 'Loading scripts…';
    const meta = known ? (pct + '%') : 'Preparing…';

    if (els.app) els.app.classList.toggle('is-scanning', !!state.loading);

    function applyBar(fill) {
      if (!fill) return;
      fill.classList.toggle('indeterminate', !known && !!state.loading);
      fill.style.width = known ? (pct + '%') : '';
    }

    if (els.scanBanner) {
      els.scanBanner.classList.toggle('hidden', !state.loading);
      if (els.scanBannerTitle) els.scanBannerTitle.textContent = known ? 'Loading scripts' : 'Loading scripts';
      if (els.scanBannerMeta) els.scanBannerMeta.textContent = known ? (scanned + ' / ' + total + '  ·  ' + pct + '%') : meta;
      applyBar(els.scanBannerFill);
    }

    if (els.scanStatus) {
      els.scanStatus.classList.toggle('hidden', !state.loading);
      if (els.scanLabel) els.scanLabel.textContent = label;
      if (els.scanPercent) els.scanPercent.textContent = known ? (pct + '%') : '';
      applyBar(els.scanBarFill);
    }
  }

  function applyScanProgress(data, keepLoading) {
    if (!data) return;
    if (typeof data.scanned === 'number') state.scanScanned = data.scanned;
    if (typeof data.total === 'number') state.scanTotal = data.total;
    if (keepLoading) state.loading = true;
    if (data.resources && data.resources.length) {
      mergeResources(data.resources);
      renderScripts();
    }
    updateScanStatus();
  }

  function mergeResources(list) {
    const byName = {};
    state.resources.forEach(function (r) { byName[r.name] = r; });
    (list || []).forEach(function (incoming) {
      const prev = byName[incoming.name];
      if (prev && prev._fullScan) {
        incoming.files = prev.files;
        incoming.filesLoaded = true;
        incoming._fullScan = true;
      } else {
        incoming.files = dedupeFiles(incoming.files);
      }
      byName[incoming.name] = incoming;
    });
    state.resources = Object.keys(byName).sort(function (a, b) {
      return a.toLowerCase().localeCompare(b.toLowerCase());
    }).map(function (k) { return byName[k]; });
  }

  function openUI(resources, loading, scanned, total) {
    state.open = true;
    if (Array.isArray(resources)) state.resources = resources;
    if (loading !== undefined) state.loading = !!loading;
    if (state.loading) {
      state.scanToken = (state.scanToken || 0) + 1;
      state.scanScanned = scanned || 0;
      state.scanTotal = total || 0;
      if (els.scanBarFill) els.scanBarFill.style.width = '0%';
    }
    els.app.classList.remove('hidden');
    updateScanStatus();
    renderScripts();
    showViews();
  }

  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () { setMode(tab.dataset.mode); });
  });

  els.closeBtn.addEventListener('click', closeUI);
  els.saveBtn.addEventListener('click', function () { save(false); });
  els.restartBtn.addEventListener('click', function () { save(true); });
  els.discardBtn.addEventListener('click', function () {
    if (!state.selected || state.saving) return;
    state.source = state.originalSource;
    els.codeEditor.value = state.source;
    setDirty(false);
    parseCurrent();
    renderEditor();
    renderEasy();
    updateActionButtons();
  });
  els.refreshBtn.addEventListener('click', refreshResources);
  els.searchInput.addEventListener('input', function () {
    state.filter = els.searchInput.value;
    renderScripts();
  });
  els.codeEditor.addEventListener('input', function () {
    state.source = els.codeEditor.value;
    setDirty(true);
    clearTimeout(renderEditor._t);
    renderEditor._t = setTimeout(renderEditor, 60);
  });
  els.codeEditor.addEventListener('scroll', syncScroll);
  els.codeEditor.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = els.codeEditor.selectionStart;
      const end = els.codeEditor.selectionEnd;
      const v = els.codeEditor.value;
      els.codeEditor.value = v.slice(0, start) + '    ' + v.slice(end);
      els.codeEditor.selectionStart = els.codeEditor.selectionEnd = start + 4;
      state.source = els.codeEditor.value;
      setDirty(true);
      renderEditor();
    }
  });

  if (els.confirmYes) els.confirmYes.addEventListener('click', function () { finishConfirm(true); });
  if (els.confirmNo) els.confirmNo.addEventListener('click', function () { finishConfirm(false); });

  window.addEventListener('message', function (event) {
    const data = event.data || {};
    if (data.action === 'open') openUI(data.resources || [], data.loading === true, data.scanned, data.total);
    if (data.action === 'addResources' || data.action === 'scanProgress') {
      applyScanProgress(data, true);
    }
    if (data.action === 'scanDone') {
      applyScanProgress({
        scanned: data.scanned != null ? data.scanned : (state.scanTotal || state.scanScanned),
        total: data.total != null ? data.total : state.scanTotal
      }, true);
      const token = state.scanToken;
      setTimeout(function () {
        if (state.scanToken !== token) return;
        state.loading = false;
        updateScanStatus();
      }, 450);
    }
    if (data.action === 'close') {
      state.open = false;
      state.loading = false;
      if (state.confirmWait) finishConfirm(false);
      els.app.classList.add('hidden');
      els.captureHud.classList.add('hidden');
    }
    if (data.action === 'coordCapture') endCapture(data);
  });

  function onEscape(e) {
    if (e.key !== 'Escape' && e.keyCode !== 27) return;
    e.preventDefault();
    e.stopPropagation();
    if (state.confirmWait) {
      finishConfirm(false);
      return;
    }
    if (captureTarget) {
      nui('cancelCoordCapture', {});
      endCapture({ ok: false, cancelled: true });
      return;
    }
    if (state.open) closeUI();
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' || e.keyCode === 27) onEscape(e);
    if (!state.open) return;
    if ((e.ctrlKey || e.metaKey) && e.key && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save(false);
    }
  });

  nui('ready', {}).then(function (res) {
    if (res && res.inGame) state.inGame = true;
  }).catch(function () {});

  updateActionButtons();

  if (!state.inGame) {
    openUI(MOCK_RESOURCES, false);
    const demo = MOCK_RESOURCES[3];
    state.expanded[demo.name] = true;
    openFile(demo, demo.files[0]);
  }
})();
