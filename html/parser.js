(function (global) {
  const KEYWORDS = {
    and: true, break: true, do: true, else: true, elseif: true, end: true,
    false: true, for: true, function: true, goto: true, if: true, in: true,
    local: true, nil: true, not: true, or: true, repeat: true, return: true,
    then: true, true: true, until: true, while: true
  };

  const VECTOR_NAMES = {
    vector2: 2, vec2: 2,
    vector3: 3, vec3: 3,
    vector4: 4, vec4: 4
  };

  function isIdentStart(ch) {
    return /[A-Za-z_]/.test(ch);
  }

  function isIdent(ch) {
    return /[A-Za-z0-9_]/.test(ch);
  }

  class Lexer {
    constructor(src) {
      this.src = src;
      this.i = 0;
      this.line = 1;
    }

    peek(n) {
      return this.src[this.i + (n || 0)] || '';
    }

    eof() {
      return this.i >= this.src.length;
    }

    advance() {
      const ch = this.src[this.i++];
      if (ch === '\n') this.line += 1;
      return ch;
    }

    slice(start, end) {
      return this.src.slice(start, end);
    }

    skipSpace() {
      while (!this.eof()) {
        const ch = this.peek();
        if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
          this.advance();
        } else {
          break;
        }
      }
    }

    readLongOpen() {
      if (this.peek() !== '[') return -1;
      let n = 0;
      let k = 1;
      while (this.peek(k) === '=') {
        n += 1;
        k += 1;
      }
      if (this.peek(k) === '[') return n;
      return -1;
    }

    readLong(eqs, start) {
      const close = ']' + '='.repeat(eqs) + ']';
      const from = this.i;
      const idx = this.src.indexOf(close, from);
      if (idx === -1) {
        this.i = this.src.length;
        return this.src.slice(start, this.i);
      }
      const text = this.src.slice(start, idx + close.length);
      for (let p = start; p < idx + close.length; p++) {
        if (this.src[p] === '\n') this.line += 1;
      }
      this.i = idx + close.length;
      return text;
    }

    next() {
      this.skipSpace();
      if (this.eof()) return { type: 'eof', value: '', start: this.i, end: this.i, line: this.line };

      const start = this.i;
      const line = this.line;
      const ch = this.peek();

      if (ch === '-' && this.peek(1) === '-') {
        this.advance();
        this.advance();
        const eqs = this.readLongOpen();
        let value;
        if (eqs >= 0) {
          value = this.readLong(eqs, start);
        } else {
          while (!this.eof() && this.peek() !== '\n') this.advance();
          value = this.src.slice(start, this.i);
        }
        return { type: 'comment', value, text: stripComment(value), start, end: this.i, line };
      }

      const long = this.readLongOpen();
      if (long >= 0) {
        const raw = this.readLong(long, start);
        const inner = raw.replace(/^\[[=]*\[/, '').replace(/\][=]*\]$/, '');
        return { type: 'string', value: inner, raw, start, end: this.i, line };
      }

      if (ch === '"' || ch === "'") {
        const quote = this.advance();
        let out = '';
        while (!this.eof()) {
          const c = this.advance();
          if (c === quote) break;
          if (c === '\\') {
            const n = this.advance();
            const map = { n: '\n', r: '\r', t: '\t', a: '\a', '\\': '\\', '"': '"', "'": "'" };
            out += map[n] !== undefined ? map[n] : n;
          } else {
            out += c;
          }
        }
        return { type: 'string', value: out, raw: this.src.slice(start, this.i), start, end: this.i, line };
      }

      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(this.peek(1)))) {
        if (ch === '0' && (this.peek(1) === 'x' || this.peek(1) === 'X')) {
          this.advance(); this.advance();
          while (/[0-9a-fA-F]/.test(this.peek())) this.advance();
        } else {
          while (/[0-9]/.test(this.peek())) this.advance();
          if (this.peek() === '.') {
            this.advance();
            while (/[0-9]/.test(this.peek())) this.advance();
          }
          if (this.peek() === 'e' || this.peek() === 'E') {
            this.advance();
            if (this.peek() === '+' || this.peek() === '-') this.advance();
            while (/[0-9]/.test(this.peek())) this.advance();
          }
        }
        const raw = this.src.slice(start, this.i);
        return { type: 'number', value: Number(raw), raw, start, end: this.i, line };
      }

      if (isIdentStart(ch)) {
        this.advance();
        while (isIdent(this.peek())) this.advance();
        const raw = this.src.slice(start, this.i);
        if (raw === 'true' || raw === 'false') {
          return { type: 'boolean', value: raw === 'true', raw, start, end: this.i, line };
        }
        if (raw === 'nil') {
          return { type: 'nil', value: null, raw, start, end: this.i, line };
        }
        return { type: KEYWORDS[raw] ? 'keyword' : 'ident', value: raw, raw, start, end: this.i, line };
      }

      const two = ch + this.peek(1);
      if (two === '==' || two === '~=' || two === '<=' || two === '>=' || two === '..' || two === '...') {
        this.advance(); this.advance();
        return { type: 'punct', value: two, start, end: this.i, line };
      }

      this.advance();
      return { type: 'punct', value: ch, start, end: this.i, line };
    }
  }

  function stripComment(raw) {
    let s = raw.replace(/^--\s?/, '');
    s = s.replace(/^\[=*\[/, '').replace(/\]=*\]$/, '');
    return s.trim();
  }

  class Parser {
    constructor(src) {
      this.lex = new Lexer(src);
      this.src = src;
      this.tok = null;
      this.lastComment = '';
      this.pendingComments = [];
      this.advance();
    }

    advance() {
      this.pendingComments = [];
      let t = this.lex.next();
      while (t.type === 'comment') {
        this.pendingComments.push(t.text);
        this.lastComment = t.text;
        t = this.lex.next();
      }
      this.tok = t;
      return t;
    }

    takeComment() {
      const c = this.pendingComments.join(' ').trim() || this.lastComment;
      this.lastComment = '';
      this.pendingComments = [];
      return c;
    }

    accept(type, value) {
      if (this.tok.type === type && (value === undefined || this.tok.value === value)) {
        const t = this.tok;
        this.advance();
        return t;
      }
      return null;
    }

    expect(type, value) {
      const t = this.accept(type, value);
      if (!t) throw new Error('Unexpected token ' + this.tok.value);
      return t;
    }

    parseFile() {
      const roots = [];
      while (this.tok.type !== 'eof') {
        try {
          const stmt = this.parseStatement();
          if (stmt) {
            if (Array.isArray(stmt)) roots.push.apply(roots, stmt);
            else roots.push(stmt);
          }
        } catch (e) {
          this.advance();
        }
      }
      return mergeAssignments(roots);
    }

    parseStatement() {
      const comment = this.takeComment();

      if (this.accept('keyword', 'return')) {
        const node = this.parseValue();
        if (node) {
          node.name = node.name || 'Config';
          node.comment = comment || node.comment;
          node.path = [node.name];
        }
        return node;
      }

      if (this.accept('keyword', 'local')) {
        if (this.accept('keyword', 'function')) {
          this.skipBlock();
          return null;
        }
        return this.parseAssignment(comment, true);
      }

      if (this.accept('keyword', 'function')) {
        this.skipName();
        this.skipBlock();
        return null;
      }

      if (this.tok.type === 'keyword' && ['if', 'for', 'while', 'repeat', 'do'].includes(this.tok.value)) {
        this.skipBlock();
        return null;
      }

      if (this.tok.type === 'ident') {
        return this.parseAssignment(comment, false);
      }

      this.advance();
      return null;
    }

    skipName() {
      if (this.tok.type === 'ident') this.advance();
      while (this.accept('punct', '.') || this.accept('punct', ':')) {
        if (this.tok.type === 'ident') this.advance();
      }
    }

    skipBlock() {
      let depth = 1;
      if (this.tok.value === 'repeat') {
        while (this.tok.type !== 'eof') {
          const v = this.tok.value;
          this.advance();
          if (v === 'until') return;
        }
      }
      while (this.tok.type !== 'eof' && depth > 0) {
        const v = this.tok.value;
        const t = this.tok.type;
        if (t === 'keyword' && (v === 'function' || v === 'if' || v === 'for' || v === 'while' || v === 'do')) {
          depth += 1;
        } else if (t === 'keyword' && v === 'end') {
          depth -= 1;
        }
        this.advance();
      }
    }

    parseAssignment(comment) {
      const startTok = this.tok;
      const path = [];
      if (this.tok.type !== 'ident') return null;
      path.push(this.tok.value);
      this.advance();

      while (true) {
        if (this.accept('punct', '.')) {
          if (this.tok.type !== 'ident') break;
          path.push(this.tok.value);
          this.advance();
        } else if (this.accept('punct', '[')) {
          const key = this.parseValue();
          this.accept('punct', ']');
          path.push(key && key.value != null ? String(key.value) : '[]');
        } else {
          break;
        }
      }

      if (!this.accept('punct', '=')) {
        return null;
      }

      const node = this.parseValue();
      if (!node) return null;
      node.name = path[path.length - 1];
      node.path = path;
      node.comment = comment || node.comment;
      node.assignStart = startTok.start;
      return node;
    }

    parseValue() {
      const comment = this.pendingComments.join(' ').trim();
      const tok = this.tok;

      if (tok.type === 'number') {
        this.advance();
        const isInt = Number.isInteger(tok.value) && !String(tok.raw).includes('.');
        return leaf(isInt ? 'int' : 'float', tok.value, tok.start, tok.end, comment, tok.raw);
      }
      if (tok.type === 'string') {
        this.advance();
        return leaf('string', tok.value, tok.start, tok.end, comment, tok.raw);
      }
      if (tok.type === 'boolean') {
        this.advance();
        return leaf('boolean', tok.value, tok.start, tok.end, comment, tok.raw);
      }
      if (tok.type === 'nil') {
        this.advance();
        return leaf('nil', null, tok.start, tok.end, comment, tok.raw);
      }
      if (this.accept('punct', '{')) {
        return this.parseTable(tok.start, comment);
      }
      if (this.accept('punct', '-')) {
        const inner = this.parseValue();
        if (!inner) return null;
        if (inner.type === 'int' || inner.type === 'float' || inner.type === 'number') {
          inner.value = -Number(inner.value);
          inner.raw = '-' + (inner.raw || inner.value);
          inner.start = tok.start;
          return inner;
        }
        inner.raw = '-' + (inner.raw || '');
        inner.start = tok.start;
        inner.type = 'expression';
        return inner;
      }
      if (tok.type === 'ident') {
        if (VECTOR_NAMES[tok.value] && this.lex.src[this.lex.i] !== '.' ) {
          const name = tok.value;
          const start = tok.start;
          const identEnd = tok.end;
          this.advance();
          if (this.accept('punct', '(')) {
            return this.parseVector(name, start, comment);
          }
          return this.finishPrefix(start, identEnd, comment);
        }
        if (tok.value === 'function') {
          const start = tok.start;
          this.advance();
          this.skipBlock();
          return leaf('function', this.src.slice(start, this.tok.start), start, this.tok.start, comment);
        }
        return this.parsePrefixExp(comment);
      }
      if (tok.type === 'keyword' && tok.value === 'function') {
        const start = tok.start;
        this.advance();
        this.skipBlock();
        return leaf('function', this.src.slice(start, this.tok.start), start, this.tok.start, comment);
      }

      const start = tok.start;
      this.advance();
      return leaf('expression', this.src.slice(start, this.tok.start).trim(), start, this.tok.start, comment);
    }

    parsePrefixExp(comment) {
      const start = this.tok.start;
      let end = this.tok.end;
      if (this.tok.type === 'ident' || this.tok.type === 'keyword') this.advance();
      return this.finishPrefix(start, end, comment);
    }

    finishPrefix(start, end, comment) {
      while (true) {
        const dot = this.accept('punct', '.');
        if (dot) {
          end = dot.end;
          if (this.tok.type === 'ident') {
            end = this.tok.end;
            this.advance();
          }
          continue;
        }
        const br = this.accept('punct', '[');
        if (br) {
          const key = this.parseValue();
          if (key && key.end) end = key.end;
          const close = this.accept('punct', ']');
          if (close) end = close.end;
          continue;
        }
        const par = this.accept('punct', '(');
        if (par) {
          while (this.tok.type !== 'eof' && this.tok.value !== ')') {
            this.accept('punct', ',');
            if (this.tok.value === ')') break;
            const arg = this.parseValue();
            if (arg && arg.end) end = arg.end;
          }
          const close = this.accept('punct', ')');
          if (close) end = close.end;
          continue;
        }
        break;
      }
      const raw = this.src.slice(start, end).trim();
      return leaf('expression', raw, start, end, comment, raw);
    }

    parseVector(name, start, comment) {
      const nums = [];
      while (this.tok.type !== 'eof' && this.tok.value !== ')') {
        if (this.tok.type === 'number' || (this.tok.type === 'punct' && this.tok.value === '-')) {
          const n = this.parseValue();
          if (n) nums.push(Number(n.value));
        } else if (this.tok.value === ',') {
          this.advance();
        } else {
          this.advance();
        }
      }
      const endTok = this.accept('punct', ')');
      const end = endTok ? endTok.end : this.tok.start;
      const raw = this.src.slice(start, end);
      const dims = VECTOR_NAMES[name] || nums.length;
      const value = { x: nums[0] || 0, y: nums[1] || 0, z: nums[2] || 0, w: nums[3] || 0, dims };
      const node = leaf(dims === 4 ? 'vector4' : dims === 2 ? 'vector2' : 'vector3', value, start, end, comment, raw);
      node.ctor = name;
      return node;
    }

    parseTable(start, comment) {
      const children = [];
      let index = 1;
      while (this.tok.type !== 'eof' && this.tok.value !== '}') {
        this.accept('punct', ',');
        this.accept('punct', ';');
        if (this.tok.value === '}') break;

        const fieldComment = this.takeComment();
        let name;
        let explicitKey = false;
        let node = null;

        if (this.accept('punct', '[')) {
          const keyNode = this.parseValue();
          this.accept('punct', ']');
          this.accept('punct', '=');
          name = keyNode && keyNode.value != null ? String(keyNode.value) : String(index++);
          explicitKey = true;
          node = this.parseValue();
        } else if (this.tok.type === 'ident') {
          const identTok = this.tok;
          this.advance();
          if (this.accept('punct', '=')) {
            name = identTok.value;
            explicitKey = true;
            node = this.parseValue();
          } else {
            this.tok = identTok;
            this.lex.i = identTok.end;
            this.lex.line = identTok.line;
            name = String(index++);
            node = this.parseValue();
          }
        } else {
          name = String(index++);
          node = this.parseValue();
        }

        if (node) {
          node.name = name;
          node.comment = fieldComment || node.comment;
          if (!explicitKey) node.index = Number(name);
          children.push(node);
        }
        this.accept('punct', ',');
        this.accept('punct', ';');
      }
      const endTok = this.accept('punct', '}');
      const end = endTok ? endTok.end : this.tok.start;
      return {
        type: 'table',
        name: 'table',
        value: null,
        raw: this.src.slice(start, end),
        start,
        end,
        comment,
        children,
        expanded: false
      };
    }
  }

  function leaf(type, value, start, end, comment, raw) {
    return {
      type,
      name: '',
      value,
      raw: raw != null ? raw : String(value),
      start,
      end,
      comment: comment || '',
      children: [],
        original: (value && typeof value === 'object') ? JSON.parse(JSON.stringify(value)) : value
    };
  }

  function mergeAssignments(nodes) {
    const roots = [];
    const byName = {};

    function ensureRoot(name) {
      if (!byName[name]) {
        const node = {
          type: 'table',
          name,
          path: [name],
          children: [],
          expanded: true,
          comment: '',
          start: 0,
          end: 0
        };
        byName[name] = node;
        roots.push(node);
      }
      return byName[name];
    }

    function setPath(path, node) {
      if (!path || !path.length) {
        node.path = node.path || [node.name || 'Config'];
        roots.push(node);
        if (node.type === 'table') byName[node.name] = node;
        return;
      }
      let cur = ensureRoot(path[0]);
      if (path.length === 1) {
        if (node.type === 'table') {
          node.name = path[0];
          node.path = path;
          node.expanded = true;
          Object.assign(cur, node);
          byName[path[0]] = cur;
        } else {
          node.name = path[0];
          node.path = path;
          const idx = roots.indexOf(cur);
          if (idx >= 0) roots.splice(idx, 1);
          roots.push(node);
          byName[path[0]] = node;
        }
        return;
      }
      for (let i = 1; i < path.length - 1; i++) {
        let child = (cur.children || []).find((c) => c.name === path[i]);
        if (!child) {
          child = { type: 'table', name: path[i], path: path.slice(0, i + 1), children: [], expanded: false, comment: '' };
          cur.children = cur.children || [];
          cur.children.push(child);
        }
        cur = child;
      }
      const last = path[path.length - 1];
      node.name = last;
      node.path = path;
      cur.children = cur.children || [];
      const existing = cur.children.findIndex((c) => c.name === last);
      if (existing >= 0) cur.children[existing] = node;
      else cur.children.push(node);
    }

    nodes.forEach((n) => {
      if (!n) return;
      if (n.path && n.path.length) setPath(n.path, n);
      else {
        n.path = [n.name || 'Config'];
        roots.push(n);
      }
    });

    if (!roots.length) return [];
    stampPaths(roots, []);
    return roots;
  }

  function stampPaths(nodes, prefix) {
    nodes.forEach((n) => {
      n.path = prefix.concat([n.name]);
      n.id = n.path.join('.');
      if (n.children && n.children.length) stampPaths(n.children, n.path);
    });
  }

  function parseJsonFile(src) {
    const data = JSON.parse(src);
    const root = jsonToNode(data, 'Config', ['Config'], 0, src.length);
    root.expanded = true;
    return [root];
  }

  function jsonToNode(value, name, path, start, end) {
    const node = { name, path, id: path.join('.'), start, end, comment: '', children: [] };
    if (Array.isArray(value) || (value && typeof value === 'object')) {
      node.type = 'table';
      node.expanded = false;
      const entries = Array.isArray(value) ? value.map((v, i) => [String(i + 1), v]) : Object.entries(value);
      node.children = entries.map(([k, v]) => jsonToNode(v, k, path.concat([k]), start, end));
      return node;
    }
    if (typeof value === 'boolean') {
      node.type = 'boolean';
      node.value = value;
    } else if (typeof value === 'number') {
      node.type = Number.isInteger(value) ? 'int' : 'float';
      node.value = value;
    } else if (value === null) {
      node.type = 'nil';
      node.value = null;
    } else {
      node.type = 'string';
      node.value = String(value);
    }
    node.original = node.value;
    node.raw = JSON.stringify(value);
    return node;
  }

  function parseConfig(source, filename) {
    const name = (filename || '').toLowerCase();
    if (name.endsWith('.json')) {
      try {
        const roots = parseJsonFile(source);
        markCoordNodes(roots);
        return { ok: true, roots, kind: 'json' };
      } catch (err) {
        return { ok: false, error: err.message, roots: [], kind: 'json' };
      }
    }
    try {
      const parser = new Parser(source);
      const roots = parser.parseFile();
      markCoordNodes(roots);
      return { ok: true, roots, kind: 'lua' };
    } catch (err) {
      return { ok: false, error: err.message, roots: [], kind: 'lua' };
    }
  }

  function luaString(value) {
    return '"' + String(value)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t') + '"';
  }

  function formatNum(n) {
    if (typeof n !== 'number' || Number.isNaN(n)) return '0';
    if (Number.isInteger(n)) return String(n);
    return String(Math.round(n * 10000) / 10000);
  }

  function vectorCtor(node) {
    if (node && node.ctor) return node.ctor;
    if (node && node.type === 'vector4') return 'vector4';
    if (node && node.type === 'vector2') return 'vector2';
    return 'vector3';
  }

  function isNumericNode(n) {
    return n && (n.type === 'int' || n.type === 'float' || n.type === 'number');
  }

  function markCoordNodes(nodes) {
    (nodes || []).forEach(function (node) {
      if (node.type === 'table' && node.children && node.children.length) {
        const by = {};
        node.children.forEach(function (c) { by[String(c.name).toLowerCase()] = c; });
        if (isNumericNode(by.x) && isNumericNode(by.y)) {
          const wNode = by.w || by.h || by.heading || null;
          node.coordKind = wNode ? (by.z ? 'table4' : 'table2') : (by.z ? 'table3' : 'table2');
          node.coordMap = { x: by.x, y: by.y, z: by.z || null, w: wNode };
        } else {
          const nums = node.children.filter(function (c) {
            return /^\d+$/.test(String(c.name)) && isNumericNode(c);
          });
          if (nums.length >= 2 && nums.length <= 4 && /coord|pos|location|loc|spawn|xyz|dest|offset|marker/i.test(String(node.name || ''))) {
            node.coordKind = 'array' + nums.length;
            node.coordMap = { x: nums[0], y: nums[1], z: nums[2] || null, w: nums[3] || null };
          }
        }
        markCoordNodes(node.children);
      }
      if (isNumericNode(node) && /^(w|h|heading|yaw)$/i.test(String(node.name || ''))) {
        node.isHeading = true;
      }
    });
  }

  function toLua(node) {
    switch (node.type) {
      case 'boolean': return node.value ? 'true' : 'false';
      case 'int': return String(Math.trunc(Number(node.value) || 0));
      case 'float':
      case 'number': return formatNum(Number(node.value));
      case 'string': return luaString(node.value);
      case 'nil': return 'nil';
      case 'vector2':
        return vectorCtor(node) + '(' + formatNum(node.value.x) + ', ' + formatNum(node.value.y) + ')';
      case 'vector3':
        return vectorCtor(node) + '(' + formatNum(node.value.x) + ', ' + formatNum(node.value.y) + ', ' + formatNum(node.value.z) + ')';
      case 'vector4':
        return vectorCtor(node) + '(' + formatNum(node.value.x) + ', ' + formatNum(node.value.y) + ', ' + formatNum(node.value.z) + ', ' + formatNum(node.value.w) + ')';
      case 'expression':
      case 'function':
        return node.value != null ? String(node.value) : (node.raw || '');
      default:
        return node.raw != null ? node.raw : String(node.value);
    }
  }

  function collectLeaves(nodes, out) {
    (nodes || []).forEach((n) => {
      if (n.type === 'table' && n.children && n.children.length) collectLeaves(n.children, out);
      else out.push(n);
    });
    return out;
  }

  function applyTree(source, roots) {
    const leaves = collectLeaves(roots, []);
    const patches = leaves
      .filter((n) => typeof n.start === 'number' && typeof n.end === 'number' && n.type !== 'table')
      .filter((n) => {
        if (n.dirty) return true;
        if (n.type === 'vector2' || n.type === 'vector3' || n.type === 'vector4') {
          const o = n.original || {};
          const v = n.value || {};
          return v.x !== o.x || v.y !== o.y || v.z !== o.z || v.w !== o.w;
        }
        return n.value !== n.original;
      })
      .map((n) => ({ start: n.start, end: n.end, text: toLua(n) }))
      .sort((a, b) => b.start - a.start);

    let out = source;
    patches.forEach((p) => {
      if (p.start < 0 || p.end > out.length || p.start > p.end) return;
      out = out.slice(0, p.start) + p.text + out.slice(p.end);
    });
    return out;
  }

  function applyJsonTree(roots) {
    function fromNode(n) {
      if (n.type === 'table') {
        const isArray = n.children.length > 0 && n.children.every((c) => /^\d+$/.test(c.name));
        if (isArray) return n.children.map(fromNode);
        const obj = {};
        n.children.forEach((c) => { obj[c.name] = fromNode(c); });
        return obj;
      }
      if (n.type === 'int' || n.type === 'float' || n.type === 'number') return Number(n.value);
      if (n.type === 'boolean') return !!n.value;
      if (n.type === 'nil') return null;
      return n.value;
    }
    if (!roots.length) return '{}';
    const data = roots.length === 1 ? fromNode(roots[0]) : roots.map(fromNode);
    return JSON.stringify(data, null, 2);
  }

  function countFields(nodes) {
    let n = 0;
    (function walk(list) {
      (list || []).forEach((node) => {
        if (node.type === 'table') walk(node.children);
        else n += 1;
      });
    })(nodes);
    return n;
  }

  function highlightLua(src) {
    const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    let out = '';
    try {
      const lex = new Lexer(src);
      let t = lex.next();
      let cursor = 0;
      while (t.type !== 'eof') {
        if (t.start > cursor) out += esc(src.slice(cursor, t.start));
        const chunk = esc(src.slice(t.start, t.end));
        let cls = '';
        if (t.type === 'comment') cls = 'cm-comment';
        else if (t.type === 'string') cls = 'cm-string';
        else if (t.type === 'number') cls = 'cm-number';
        else if (t.type === 'boolean' || t.type === 'nil') cls = 'cm-atom';
        else if (t.type === 'keyword') cls = 'cm-keyword';
        else if (t.type === 'ident' && VECTOR_NAMES[t.value]) cls = 'cm-vector';
        else if (t.type === 'ident') cls = 'cm-ident';
        out += cls ? '<span class="' + cls + '">' + chunk + '</span>' : chunk;
        cursor = t.end;
        t = lex.next();
      }
      if (cursor < src.length) out += esc(src.slice(cursor));
    } catch (e) {
      return esc(src);
    }
    return out;
  }

  global.ConfigParser = {
    parseConfig,
    toLua,
    vectorCtor,
    applyTree,
    applyJsonTree,
    countFields,
    highlightLua,
    collectLeaves
  };
})(window);
