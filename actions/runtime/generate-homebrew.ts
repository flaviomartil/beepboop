#!/usr/bin/env bun
// @bun
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __toCommonJS = (from) => {
  var entry = (__moduleCache ??= new WeakMap).get(from), desc;
  if (entry)
    return entry;
  entry = __defProp({}, "__esModule", { value: true });
  if (from && typeof from === "object" || typeof from === "function") {
    for (var key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(entry, key))
        __defProp(entry, key, {
          get: __accessProp.bind(from, key),
          enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
        });
  }
  __moduleCache.set(from, entry);
  return entry;
};
var __moduleCache;
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
var __returnValue = (v) => v;
function __exportSetter(name, newValue) {
  this[name] = __returnValue.bind(null, newValue);
}
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, {
      get: all[name],
      enumerable: true,
      configurable: true,
      set: __exportSetter.bind(all, name)
    });
};
var __esm = (fn, res, err) => () => {
  if (fn)
    try {
      res = fn(fn = 0);
    } catch (e) {
      err = [e];
    }
  if (err)
    throw err[0];
  return res;
};
var __require = import.meta.require;

function r(e) {
  return `\x1B[${e}m`;
}
function c(e) {
  let t = e.replace(`#`, ``);
  t.length === 3 && (t = t.replace(/[\da-f]/gi, `$&$&`));
  let n = parseInt(t, 16);
  return `${n >> 16 & 255};${n >> 8 & 255};${n & 255}`;
}
function f(e) {
  return (`` + e).replace(d, ``);
}
function ee(e, t, n = e, r = e.length < t.length ? e.length : t.length) {
  let i = r + t.length;
  return (a) => {
    let o = `` + a;
    if (o.length >= i) {
      let e = o.indexOf(t, r);
      if (~e) {
        let r = ``, i = 0;
        do
          r += o.substring(i, e) + n, i = e + t.length, e = o.indexOf(t, i);
        while (~e);
        o = r + o.substring(i);
      }
    }
    return e + o + t;
  };
}
function m(e, t) {
  let n = e[0] ?? ``;
  for (let r = 0;r < t.length; r++)
    n += String(t[r]) + (e[r + 1] ?? ``);
  return n;
}
function h(e) {
  return (t, ...n) => {
    if (typeof t == `object` && `raw` in t) {
      let r = m(t, n);
      return e(r, r);
    }
    let r = String(t);
    return e(r, n[0] === undefined ? r : String(n[0]));
  };
}
function _(i) {
  let a = r(0), o = r(4), s = r(24), c = i(r(90), e);
  return { reset: i(a, a), bold: i(r(1), n, n + r(1)), dim: i(r(2), n, n + r(2)), italic: i(r(3), r(23)), underline: i(o, s), blink: i(r(5), r(25)), inverse: i(r(7), r(27)), hidden: i(r(8), r(28)), strikethrough: i(r(9), r(29)), doubleUnderline: i(r(21), s, undefined, o.length), overline: i(r(53), r(55)), black: i(r(30), e), blue: i(r(34), e), cyan: i(r(36), e), gray: c, grey: c, green: i(r(32), e), magenta: i(r(35), e), red: i(r(31), e), white: i(r(37), e), yellow: i(r(33), e), bgBlack: i(r(40), t), bgBlue: i(r(44), t), bgCyan: i(r(46), t), bgGreen: i(r(42), t), bgMagenta: i(r(45), t), bgRed: i(r(41), t), bgWhite: i(r(47), t), bgYellow: i(r(43), t), blackBright: i(r(90), e), blueBright: i(r(94), e), cyanBright: i(r(96), e), greenBright: i(r(92), e), magentaBright: i(r(95), e), redBright: i(r(91), e), whiteBright: i(r(97), e), yellowBright: i(r(93), e), bgBlackBright: i(r(100), t), bgBlueBright: i(r(104), t), bgCyanBright: i(r(106), t), bgGreenBright: i(r(102), t), bgMagentaBright: i(r(105), t), bgRedBright: i(r(101), t), bgWhiteBright: i(r(107), t), bgYellowBright: i(r(103), t) };
}
function w(e, t) {
  if (!Number.isSafeInteger(t) || t < 0)
    throw RangeError(`count must be a non-negative safe integer`);
  return e.repeat(t);
}
function O(n = x(), r = n) {
  let c = n ? ee : () => D;
  return { ..._(c), isColorSupported: n, isHyperlinkSupported: r, link: h(r ? g : (e, t) => t), space: T, tab: E, fg256: (t) => c(i(t), e), bg256: (e) => c(a(e), t), rgb: (t, n, r) => c(o(t, n, r), e), bgRgb: (e, n, r) => c(s(e, n, r), t), hex: (t) => c(l(t), e), bgHex: (e) => c(u(e), t) };
}
var e = `\x1B[39m`, t = `\x1B[49m`, n = `\x1B[22m`, i = (e) => `\x1B[38;5;${e}m`, a = (e) => `\x1B[48;5;${e}m`, o = (e, t, n) => `\x1B[38;2;${e};${t};${n}m`, s = (e, t, n) => `\x1B[48;2;${e};${t};${n}m`, l = (e) => `\x1B[38;2;${c(e)}m`, u = (e) => `\x1B[48;2;${c(e)}m`, d, p = (e) => `` + e, g = (e, t) => `\x1B]8;;` + e + `\x1B\\` + t + `\x1B]8;;\x1B\\`, v, y, b = ({ argv: e, env: t, isTTY: n, platform: r }) => t.FORCE_COLOR || e.includes(`--color`) ? true : t.NO_COLOR || e.includes(`--no-color`) ? false : !!(r === `win32` || t.CI || n && t.TERM !== `dumb`), x = () => b(y), S = ({ argv: e, env: t, isTTY: n }) => e.includes(`--no-hyperlinks`) ? false : e.includes(`--hyperlinks`) ? true : !t.NO_HYPERLINKS && !!(t.FORCE_HYPERLINKS || n && t.TERM !== `dumb`), C = () => S(y), T = (e = 1) => w(` `, e), E = (e = 1) => w(`	`, e), D, k, A, j, M, N, P, F, I, L, R, z, B, V, H, U, W, G, K, q, J, Y, X, Z, te, Q, ne, re, ie, ae, oe, se, ce, le, ue, de, fe, pe, me, he, ge, _e, ve, ye, be, $, xe, Se, Ce, we, Te, Ee, De, Oe, ke, Ae;
var init_internal = __esm(() => {
  d = RegExp(`\x1B\\[[0-?]*[ -/]*m|\x1B\\][\\s\\S]*?(?:\\x07|\x1B\\\\)`, `g`);
  v = globalThis.process;
  y = { argv: v?.argv ?? [], env: ((e, t) => new Proxy({}, { get: (n, r) => {
    if (typeof r == `string` && t(r))
      try {
        return e[r];
      } catch {
        return;
      }
  } }))(v?.env ?? {}, (e) => {
    let t = Reflect.get(globalThis, `Deno`);
    if (typeof t != `object` || !t)
      return true;
    let n = Reflect.get(t, `permissions`);
    if (typeof n != `object` || !n)
      return true;
    let r = Reflect.get(n, `querySync`);
    if (typeof r != `function`)
      return true;
    let i = Reflect.apply(r, n, [{ name: `env`, variable: e }]);
    return typeof i == `object` && !!i && Reflect.get(i, `state`) === `granted`;
  }), get isTTY() {
    return v?.stdout?.isTTY === true;
  }, platform: v?.platform };
  D = p;
  k = O(x(), C());
  A = k.bg256;
  j = k.bgBlack;
  M = k.bgBlackBright;
  N = k.bgBlue;
  P = k.bgBlueBright;
  F = k.bgCyan;
  I = k.bgCyanBright;
  L = k.bgGreen;
  R = k.bgGreenBright;
  z = k.bgHex;
  B = k.bgMagenta;
  V = k.bgMagentaBright;
  H = k.bgRed;
  U = k.bgRedBright;
  W = k.bgRgb;
  G = k.bgWhite;
  K = k.bgWhiteBright;
  q = k.bgYellow;
  J = k.bgYellowBright;
  Y = k.black;
  X = k.blackBright;
  Z = k.blink;
  te = k.blue;
  Q = k.blueBright;
  ne = k.bold;
  re = k.cyan;
  ie = k.cyanBright;
  ae = k.dim;
  oe = k.doubleUnderline;
  se = k.fg256;
  ce = k.gray;
  le = k.grey;
  ue = k.green;
  de = k.greenBright;
  fe = k.hex;
  pe = k.hidden;
  me = k.inverse;
  he = k.isColorSupported;
  ge = k.isHyperlinkSupported;
  _e = k.italic;
  ve = k.link;
  ye = k.magenta;
  be = k.magentaBright;
  $ = k.overline;
  xe = k.red;
  Se = k.redBright;
  Ce = k.reset;
  we = k.rgb;
  Te = k.strikethrough;
  Ee = k.underline;
  De = k.white;
  Oe = k.whiteBright;
  ke = k.yellow;
  Ae = k.yellowBright;
});

var init_dist = __esm(() => {
  init_internal();
});

function project(e, t) {
  switch (typeof e) {
    case `string`:
    case `number`:
    case `boolean`:
      return e;
    case `bigint`:
      return String(e);
    case `undefined`:
    case `function`:
    case `symbol`:
      return OMIT;
  }
  if (e === null)
    return null;
  if (t.has(e))
    return OMIT;
  try {
    let n = Reflect.get(e, `toJSON`);
    if (typeof n == `function`) {
      let r = Reflect.apply(n, e, []);
      return r === e ? projectStructure(e, t) : project(r, t);
    }
    return projectStructure(e, t);
  } catch {
    return OMIT;
  }
}
function projectStructure(e, t) {
  t.add(e);
  try {
    return Array.isArray(e) ? e.map((e) => {
      let n = project(e, t);
      return n === OMIT ? null : n;
    }) : projectRecord(e, t);
  } finally {
    t.delete(e);
  }
}
function projectRecord(e, t) {
  let n = {};
  for (let [r, i] of Object.entries(e)) {
    let e = project(i, t);
    e !== OMIT && (n[r] = e);
  }
  return n;
}
function toJsonSafeRecord(e) {
  return projectRecord(e, /* @__PURE__ */ new WeakSet);
}
function isValidationError(e) {
  return e instanceof ValidationError;
}
function builtinSpelling(e) {
  return BUILTIN_SPECS[e].long[0] ?? BUILTIN_SPECS[e].short[0] ?? e;
}
function builtinEnabled(e, t) {
  return (e?.[t] ?? `on`) === `on`;
}
function builtinFlagForms(e) {
  let t = BUILTIN_SPECS[e];
  return [...t.short, ...t.long].join(`, `);
}
function builtinTokens(e) {
  let t = BUILTIN_SPECS[e];
  return [...t.long, ...t.short].map((e) => e.replace(/^-+/, ``));
}
function readBuiltinMode(e, t) {
  let n = e[t];
  if (n === undefined || n === `on` || n === `off`)
    return n ?? `on`;
  throw new CLIError(`Built-in '${t}' must be 'on' or 'off'`, { code: `INVALID_SCHEMA`, details: { builtin: t, value: n }, suggest: `Pass { ${t}: 'off' } to release the flag, or omit the key to keep it on` });
}
function normalizeBuiltins(e) {
  return e === undefined ? DEFAULT_BUILTINS : { help: readBuiltinMode(e, `help`), json: readBuiltinMode(e, `json`), quiet: readBuiltinMode(e, `quiet`) };
}
function trackArgvToken(e, t) {
  let n = /* @__PURE__ */ new Map;
  for (let [r, i] of e.entries())
    i === t && n.set(r, r);
  if (n.size === 0)
    return e;
  let r = sliceArgv(e, 0);
  return sourceIndices.set(r, n), r;
}
function argvSourceIndex(e, t) {
  return sourceIndices.get(e)?.get(t);
}
function copyArgvSourceIndex(e, t, n) {
  let r = sourceIndices.get(e);
  r === undefined ? sourceIndices.set(e, /* @__PURE__ */ new Map([[t, n]])) : r.set(t, n);
}
function isHyphenOperand(e, t) {
  return operands.get(e)?.has(t) === true;
}
function includesBeforeSeparator(e, t) {
  for (let [n, r] of e.entries())
    if (!isHyphenOperand(e, n)) {
      if (r === `--`)
        return false;
      if (r === t)
        return true;
    }
  return false;
}
function markHyphenOperand(e, t) {
  let n = operands.get(e);
  n ? n.add(t) : operands.set(e, /* @__PURE__ */ new Set([t]));
}
function pushArgvToken(e, t, n, r) {
  isHyphenOperand(t, n) && markHyphenOperand(e, e.length);
  let i = argvSourceIndex(t, n);
  i !== undefined && copyArgvSourceIndex(e, e.length, i), e.push(r);
}
function markArgvBoundaries(e, t) {
  t.size > 0 && boundaries.set(e, t);
}
function hasArgvBoundary(e, t) {
  return boundaries.get(e)?.has(t) === true;
}
function adjacentArgvValue(e, t) {
  return hasArgvBoundary(e, t + 1) ? undefined : e[t + 1];
}
function sliceArgv(e, t, n) {
  let r = e.slice(t, n), i = t < 0 ? Math.max(0, e.length + t) : t, a = i + r.length, o = boundaries.get(e);
  if (o !== undefined) {
    let e = /* @__PURE__ */ new Set;
    for (let t of o)
      t >= i && t <= a && e.add(t - i);
    markArgvBoundaries(r, e);
  }
  for (let t of operands.get(e) ?? [])
    t >= i && t < a && markHyphenOperand(r, t - i);
  for (let [t, n] of sourceIndices.get(e) ?? [])
    t >= i && t < a && copyArgvSourceIndex(r, t - i, n);
  return r;
}
function sliceArgvHead(e, t) {
  return sliceArgv(e, 0, t);
}
function mapRetainedArgvEdges(e, t, n) {
  let r = 0, i = Math.min(e.length, t.length);
  for (;r < i && e[r] === t[r]; )
    r++;
  let a = r === e.length && r === t.length, o = e.length, s = t.length;
  for (;o > r && s > r && e[o - 1] === t[s - 1]; )
    o--, s--;
  let c = /* @__PURE__ */ new Map, l = /* @__PURE__ */ new Map;
  function u(e, t) {
    return JSON.stringify([e[t - 1], e[t]]);
  }
  for (let t of n)
    a || t < r ? c.set(t, t) : t > o ? c.set(t, t + s - o) : t > 0 && t < e.length && l.set(u(e, t), { original: [], rewritten: [] });
  if (l.size === 0)
    return c;
  function d(e, t, n) {
    for (let i = Math.max(1, r);i <= t && i < e.length; i++)
      l.get(u(e, i))?.[n].push(i);
  }
  d(e, o, `original`), d(t, s, `rewritten`);
  for (let e of l.values())
    if (e.original.length === e.rewritten.length)
      for (let [t, n] of e.rewritten.entries()) {
        let r = e.original[t];
        r !== undefined && c.set(r, n);
      }
  return c;
}
function copyTransformedArgv(e, t) {
  let n = [...t], r = boundaries.get(e), i = operands.get(e);
  if (r === undefined && i === undefined)
    return n;
  let a = mapRetainedArgvEdges(e, n, /* @__PURE__ */ new Set([...r ?? [], ...i ?? []])), o = /* @__PURE__ */ new Set;
  for (let e of r ?? []) {
    let t = a.get(e);
    t !== undefined && o.add(t);
  }
  markArgvBoundaries(n, o);
  for (let e of i ?? []) {
    let t = a.get(e);
    t !== undefined && markHyphenOperand(n, t);
  }
  return n;
}
function removeArgvToken(e, t) {
  let n = [...e.slice(0, t), ...e.slice(t + 1)], r = /* @__PURE__ */ new Set([t]);
  for (let n of boundaries.get(e) ?? [])
    r.add(n > t ? n - 1 : n);
  markArgvBoundaries(n, r);
  for (let r of operands.get(e) ?? [])
    r !== t && markHyphenOperand(n, r > t ? r - 1 : r);
  return n;
}
function extractConfigFlag(e, t = false) {
  let n = [], r = /* @__PURE__ */ new Set, i, a = false;
  for (let o = 0;o < e.length; o += 1) {
    hasArgvBoundary(e, o) && r.add(n.length);
    let s = e[o];
    if (s !== undefined) {
      if (isHyphenOperand(e, o))
        pushArgvToken(n, e, o, s);
      else {
        if (s === `--`) {
          n.push(...e.slice(o));
          break;
        }
        if (t && s === `--no-config`)
          r.add(n.length), a = true;
        else if (i === undefined && s.startsWith(`--config=`)) {
          let t = s.slice(9);
          if (t.length > 0) {
            i = t, r.add(n.length);
            continue;
          }
          pushArgvToken(n, e, o, s);
        } else if (i === undefined && s === `--config`) {
          let t = e[o + 1];
          if (t !== undefined && !t.startsWith(`-`) && t !== `--`) {
            i = t, r.add(n.length), o += 1;
            continue;
          }
          pushArgvToken(n, e, o, s);
        } else
          pushArgvToken(n, e, o, s);
      }
    }
  }
  return hasArgvBoundary(e, e.length) && r.add(n.length), markArgvBoundaries(n, r), { configPath: i, filteredArgv: n, ...a ? { skipDiscovery: true } : {}, ...a && i !== undefined ? { error: new ParseError(`Cannot use --config with --no-config`, { code: `INVALID_VALUE` }) } : {} };
}
function formatDiagnosticValue(e) {
  if (typeof e == `string`)
    return e;
  try {
    let t = JSON.stringify(e);
    if (t !== undefined)
      return t;
  } catch {}
  try {
    return String(e);
  } catch {
    return `<unprintable>`;
  }
}
function diagnosticValue(e, t) {
  return e ? { kind: `redacted`, text: `<redacted>` } : { kind: `visible`, value: t, text: formatDiagnosticValue(t) };
}
function validateNumberConstraints(e, t) {
  if (Number.isNaN(e) || (t?.finite ?? true) && !Number.isFinite(e))
    return { kind: `finite` };
  if (t?.int === true && !Number.isInteger(e))
    return { kind: `int` };
  if (t?.min !== undefined && e < t.min)
    return { kind: `min`, bound: t.min };
  if (t?.max !== undefined && e > t.max)
    return { kind: `max`, bound: t.max };
}
function describeNumberConstraintViolation(e) {
  switch (e.kind) {
    case `finite`:
      return `must be a finite number`;
    case `int`:
      return `must be an integer`;
    case `min`:
      return `must be >= ${e.bound}`;
    case `max`:
      return `must be <= ${e.bound}`;
  }
}
function assertNumberConstraints(e) {
  if (e.min !== undefined && !Number.isFinite(e.min))
    throw RangeError(`number constraint 'min' must be a finite number (got ${e.min}); omit it for no lower bound`);
  if (e.max !== undefined && !Number.isFinite(e.max))
    throw RangeError(`number constraint 'max' must be a finite number (got ${e.max}); omit it for no upper bound`);
  if (e.min !== undefined && e.max !== undefined && e.min > e.max)
    throw RangeError(`number constraint 'min' (${e.min}) must not exceed 'max' (${e.max})`);
}
function validateStringConstraints(e, t) {
  if (t !== undefined) {
    if (t.nonEmpty === true && e.length === 0)
      return { kind: `nonEmpty` };
    if (t.minLength !== undefined && e.length < t.minLength)
      return { kind: `minLength`, bound: t.minLength };
    if (t.maxLength !== undefined && e.length > t.maxLength)
      return { kind: `maxLength`, bound: t.maxLength };
    if (t.pattern !== undefined && (t.pattern.lastIndex = 0, !t.pattern.test(e)))
      return { kind: `pattern`, pattern: String(t.pattern) };
  }
}
function describeStringConstraintViolation(e) {
  switch (e.kind) {
    case `nonEmpty`:
      return `must not be empty`;
    case `minLength`:
      return `must be at least ${e.bound} characters`;
    case `maxLength`:
      return `must be at most ${e.bound} characters`;
    case `pattern`:
      return `must match ${e.pattern}`;
  }
}
function stringConstraintDetails(e) {
  return { constraint: e.kind, ...`bound` in e ? { bound: e.bound } : {}, ...`pattern` in e ? { pattern: e.pattern } : {} };
}
function assertStringConstraints(e) {
  for (let t of [`minLength`, `maxLength`]) {
    let n = e[t];
    if (n !== undefined && (!Number.isInteger(n) || n < 0))
      throw RangeError(`string constraint '${t}' must be a non-negative integer (got ${n}); omit it for no bound`);
  }
  if (e.minLength !== undefined && e.maxLength !== undefined && e.minLength > e.maxLength)
    throw RangeError(`string constraint 'minLength' (${e.minLength}) must not exceed 'maxLength' (${e.maxLength})`);
}
function parseDateValue(e, t) {
  if (e instanceof Date)
    return validateDateBounds(e, t);
  if (typeof e != `string`)
    throw Error(`Invalid date: expected an ISO-8601 string`);
  let n = ISO_DATE_PATTERN.exec(e);
  if (n === null)
    throw Error(`Invalid date: expected ISO-8601 (e.g. 2026-07-10 or 2026-07-10T14:30:00Z)`);
  let [, r, i, a, o, s, c] = n, l = Number(r), u = Number(i), d = Number(a);
  if (u < 1 || u > 12)
    throw Error(`Invalid date: month must be 01-12`);
  if (d < 1 || d > daysInMonth(l, u))
    throw Error(`Invalid date: not a real calendar date`);
  if (o !== undefined && Number(o) > 23)
    throw Error(`Invalid date: hours must be 00-23`);
  if (s !== undefined && Number(s) > 59)
    throw Error(`Invalid date: minutes must be 00-59`);
  if (c !== undefined && Number(c) > 59)
    throw Error(`Invalid date: seconds must be 00-59`);
  let f = n[4] !== undefined, p = n[8] !== undefined, m = new Date(f && !p ? `${e}Z` : e);
  if (Number.isNaN(m.getTime()))
    throw Error(`Invalid date`);
  return validateDateBounds(m, t);
}
function daysInMonth(e, t) {
  return new Date(Date.UTC(e, t, 0)).getUTCDate();
}
function validateDateBounds(e, t) {
  if (Number.isNaN(e.getTime()))
    throw Error(`Invalid date`);
  if (t?.min !== undefined && e.getTime() < t.min.getTime())
    throw Error(`Date is before the earliest allowed ${t.min.toISOString()}`);
  if (t?.max !== undefined && e.getTime() > t.max.getTime())
    throw Error(`Date is after the latest allowed ${t.max.toISOString()}`);
  return e;
}
function parseUrlValue(e, t) {
  if (typeof e != `string` && !(e instanceof URL))
    throw Error(`Invalid URL: expected a URL string`);
  let n;
  try {
    n = e instanceof URL ? e : new URL(e);
  } catch {
    throw Error(`Invalid URL`);
  }
  if (t?.protocols !== undefined) {
    let e = n.protocol.replace(/:$/, ``);
    if (!t.protocols.includes(e))
      throw Error(`URL protocol is not allowed. Allowed: ${t.protocols.join(`, `)}`);
  }
  return n;
}
function parseDurationValue(e) {
  if (typeof e == `number`) {
    if (!Number.isFinite(e) || e < 0)
      throw Error(`Invalid duration: must be a non-negative number`);
    return e;
  }
  if (typeof e != `string` || e.length === 0)
    throw Error(`Invalid duration: expected e.g. 30s, 5m, 1h30m, or 250ms`);
  if (/^\d+(?:\.\d+)?$/.test(e))
    return Number(e);
  let t = /(\d+(?:\.\d+)?)(ms|s|m|h|d)/gy, n = 0, r = 0;
  for (let i of e.matchAll(t)) {
    let [e, t, a] = i, o = a === undefined ? undefined : DURATION_UNITS[a];
    if (t === undefined || o === undefined)
      break;
    n += Number(t) * o, r += e.length;
  }
  if (r !== e.length || r === 0)
    throw Error(`Invalid duration: expected e.g. 30s, 5m, 1h30m, or 250ms`);
  return n;
}
function parseBytesValue(e) {
  if (typeof e == `number`) {
    if (!Number.isFinite(e) || e < 0)
      throw Error(`Invalid size: must be a non-negative number`);
    return e;
  }
  if (typeof e != `string` || e.length === 0)
    throw Error(`Invalid size: expected e.g. 512mb, 1.5gb, or 64kb`);
  let t = /^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb|tb)?$/i.exec(e);
  if (t === null || t[1] === undefined)
    throw Error(`Invalid size: expected e.g. 512mb, 1.5gb, or 64kb`);
  let n = (t[2] ?? `b`).toLowerCase(), r = BYTE_UNITS[n];
  if (r === undefined)
    throw Error(`Invalid size: unknown unit`);
  return Math.round(Number(t[1]) * r);
}
function buildPathChecks(e) {
  if (!(e === undefined || e.mustExist !== true && e.type === undefined))
    return { mustExist: e.mustExist ?? true, type: e.type, create: e.type === `directory` && e.create === true };
}
function enumCodec(e) {
  return { name: `enum`, enumValues: e, decode(t) {
    return typeof t == `string` && e?.includes(t) === true ? { ok: true, value: t } : { ok: false, failure: { kind: `enum`, enumValues: e } };
  } };
}
function parsedCodec(e) {
  return { name: `custom`, parseFn: e, decode(t) {
    try {
      return { ok: true, value: e(t) };
    } catch (e) {
      return { ok: false, failure: { kind: `thrown`, error: e } };
    }
  } };
}
function stringParsedCodec(e) {
  return { name: `custom`, parseFn: e, decode(t) {
    try {
      return { ok: true, value: e(typeof t == `string` ? t : String(t)) };
    } catch (e) {
      return { ok: false, failure: { kind: `thrown`, error: e } };
    }
  } };
}
function decodeValue(e, t, n) {
  let r = e.codec.decode(stdinDecodeInput(e, t, n), n);
  if (!r.ok)
    return r;
  let i = checkValueConstraints(e.constraints, r.value);
  return i === undefined ? r : { ok: false, failure: i };
}
function stdinDecodeInput(e, t, n) {
  return n !== `stdin` || keepsStdinTerminator(e) || typeof t != `string` ? t : stripTerminator(t);
}
function stripTerminator(e) {
  return e.endsWith(`\r
`) ? e.slice(0, -2) : e.endsWith(`
`) || e.endsWith(`\r`) ? e.slice(0, -1) : e;
}
function keepsStdinTerminator(e) {
  return e.codec.name === `string`;
}
function validateDecodedValue(e, t) {
  return checkValueDomain(e.codec, t) ?? checkValueConstraints(e.constraints, t);
}
function checkValueDomain(e, t) {
  switch (e.name) {
    case `string`:
      return typeof t == `string` ? undefined : { kind: `type`, expected: `string` };
    case `number`:
      return typeof t == `number` ? undefined : { kind: `type`, expected: `number` };
    case `boolean`:
      return typeof t == `boolean` ? undefined : { kind: `type`, expected: `boolean` };
    case `enum`:
      return typeof t == `string` && e.enumValues?.includes(t) === true ? undefined : { kind: `enum`, enumValues: e.enumValues };
    case `custom`:
      return;
  }
}
function describeValueFailure(e) {
  switch (e.kind) {
    case `type`:
      return `expected a ${e.expected}`;
    case `enum`:
      return `expected one of: ${(e.enumValues ?? []).join(`, `)}`;
    case `string-constraint`:
      return describeStringConstraintViolation(e.violation);
    case `number-constraint`:
      return describeNumberConstraintViolation(e.violation);
    case `thrown`:
      return e.error instanceof Error ? e.error.message : String(e.error);
  }
}
function checkValueConstraints(e, t) {
  if (e === undefined)
    return;
  if (e.kind === `string`) {
    if (typeof t != `string`)
      return;
    let n = validateStringConstraints(t, e.stringConstraints);
    return n === undefined ? undefined : { kind: `string-constraint`, value: t, violation: n };
  }
  if (typeof t != `number`)
    return;
  let n = validateNumberConstraints(t, e.numberConstraints);
  return n === undefined ? undefined : { kind: `number-constraint`, value: t, violation: n };
}
function makeValue(e, t) {
  return { codec: e, constraints: t?.constraints, standard: t?.standard, pathChecks: t?.pathChecks, valueHint: t?.valueHint };
}
function stringValue(e) {
  return makeValue(stringCodec, { constraints: { kind: `string`, stringConstraints: e } });
}
function strictStringValue() {
  return makeValue(strictStringCodec, { constraints: { kind: `string`, stringConstraints: undefined } });
}
function numberValue(e) {
  return makeValue(numberCodec, { constraints: { kind: `number`, numberConstraints: e } });
}
function booleanValue() {
  return makeValue(booleanCodec);
}
function enumValue(e) {
  return makeValue(enumCodec(e));
}
function customValue(e) {
  return makeValue(parsedCodec(e));
}
function stringParsedValue(e) {
  return makeValue(stringParsedCodec(e));
}
function standardValue(e) {
  return makeValue(passthroughCodec, { standard: e });
}
function passthroughValue() {
  return makeValue(passthroughCodec);
}
function urlValue(e) {
  return makeValue(parsedCodec((t) => parseUrlValue(t, e)), { valueHint: `url` });
}
function pathValue(e) {
  let t = buildPathChecks(e);
  return makeValue(stringCodec, { constraints: { kind: `string`, stringConstraints: undefined }, valueHint: `path`, ...t === undefined ? {} : { pathChecks: t } });
}
function dateValue(e) {
  return makeValue(parsedCodec((t) => parseDateValue(t, e)), { valueHint: `date` });
}
function durationValue() {
  return makeValue(parsedCodec(parseDurationValue), { valueHint: `duration` });
}
function bytesValue() {
  return makeValue(parsedCodec(parseBytesValue), { valueHint: `size` });
}
function valueDefinitionFields(e) {
  let { constraints: t, codec: n } = e;
  return { ...t?.kind === `string` && t.stringConstraints !== undefined ? { stringConstraints: t.stringConstraints } : {}, ...t?.kind === `number` && t.numberConstraints !== undefined ? { numberConstraints: t.numberConstraints } : {}, ...n.name === `custom` && n.parseFn !== undefined ? { parseFn: n.parseFn } : {}, ...e.standard === undefined ? {} : { standard: e.standard }, ...e.pathChecks === undefined ? {} : { pathChecks: e.pathChecks }, ...e.valueHint === undefined ? {} : { valueHint: e.valueHint } };
}
function flagValueSchema(e) {
  switch (e.kind) {
    case `string`:
      return scalarValue(e, stringValue(e.stringConstraints));
    case `number`:
      return scalarValue(e, numberValue(e.numberConstraints));
    case `boolean`:
      return scalarValue(e, booleanValue());
    case `enum`:
      return scalarValue(e, enumValue(e.enumValues));
    case `custom`:
      return scalarValue(e, e.parseFn === undefined ? passthroughValue() : customValue(e.parseFn));
    case `array`:
      return elementValue(e, passthroughValue);
    case `keyValue`:
      return elementValue(e, strictStringValue);
    case `count`:
      return scalarValue(e, numberValue({ int: true, min: 0 }));
  }
}
function flagAggregateStandard(e) {
  return e.aggregateStandard;
}
function argValueSchema(e) {
  switch (e.kind) {
    case `string`:
      return scalarValue(e, stringValue(e.stringConstraints));
    case `number`:
      return scalarValue(e, numberValue(e.numberConstraints));
    case `boolean`:
      return scalarValue(e, booleanValue());
    case `enum`:
      return scalarValue(e, enumValue(e.enumValues));
    case `custom`:
      return scalarValue(e, e.parseFn === undefined ? passthroughValue() : stringParsedValue(e.parseFn));
    case `keyValue`:
      return argElementValue(e);
  }
}
function argElementValue(e) {
  let t = e.elementSchema === undefined ? strictStringValue() : argValueSchema(e.elementSchema);
  return t.standard === undefined && e.standard !== undefined ? { ...t, standard: e.standard } : t;
}
function argAggregateStandard(e) {
  return e.aggregateStandard;
}
function scalarValue(e, t) {
  return { ...t, standard: e.standard, pathChecks: e.pathChecks, valueHint: e.valueHint };
}
function elementValue(e, t) {
  let n = e.elementSchema === undefined ? t() : flagValueSchema(e.elementSchema);
  return n.standard === undefined && e.standard !== undefined ? { ...n, standard: e.standard } : n;
}
function valueEnumValues(e) {
  return e?.codec.name === `enum` ? e.codec.enumValues : undefined;
}
function splitPolicyFromString(e) {
  return Object.hasOwn(NAMED_SPLIT_POLICIES, e) ? NAMED_SPLIT_POLICIES[e] ?? WHOLE : { format: `delimiter`, delimiter: e };
}
function normalizeSplitPolicy(e, t) {
  if (typeof t == `string`)
    return normalizeSplitPolicyObject(e, splitPolicyFromString(t));
  if (typeof t != `object` || !t)
    throw new CLIError(`Split policy for ${e} must be a string or object`, { code: `INVALID_SCHEMA`, details: { source: e, received: t === null ? `null` : typeof t }, suggest: `Pass a format name, delimiter string, or split-policy object` });
  return normalizeSplitPolicyObject(e, t);
}
function normalizeSplitPolicyObject(e, t) {
  let n = t;
  if (typeof n.format != `string`)
    throw new CLIError(`Split policy for ${e} requires a string format`, { code: `INVALID_SCHEMA`, details: { source: e, field: `format`, received: typeof n.format }, suggest: `Pass a supported split format` });
  let r = ALLOWED_SPLIT_FORMATS[e];
  if (!r.includes(n.format))
    throw new CLIError(`Split format '${String(n.format)}' is not available for ${e}`, { code: `INVALID_SCHEMA`, details: { source: e, format: n.format, allowed: [...r] }, suggest: `Use one of: ${r.filter((e) => e !== `delimiter`).join(`, `)}, or a delimiter string` });
  if (n.format !== `delimiter`)
    return { format: n.format };
  if (typeof n.delimiter != `string`)
    throw new CLIError(`Split delimiter for ${e} must be a string`, { code: `INVALID_SCHEMA`, details: { source: e, format: n.format, received: typeof n.delimiter }, suggest: `Pass a delimiter string, for example ','` });
  if (n.delimiter.length === 0)
    throw new CLIError(`Split delimiter for ${e} must not be empty`, { code: `INVALID_SCHEMA`, details: { source: e, format: n.format }, suggest: `Pass a non-empty delimiter, for example ','` });
  return { format: `delimiter`, delimiter: n.delimiter };
}
function normalizeSplitOptions(e, t) {
  let n = e.cli === undefined ? undefined : normalizeSplitPolicy(`cli`, e.cli), r = e.env === undefined ? t?.env : normalizeSplitPolicy(`env`, e.env), i = e.stdin === undefined ? t?.stdin : normalizeSplitPolicy(`stdin`, e.stdin);
  return { separator: n !== undefined && n.format === `delimiter` ? n.delimiter : undefined, setsSeparator: n !== undefined, split: r === undefined && i === undefined ? undefined : { env: r, stdin: i } };
}
function splitBindingOf(e, t) {
  return { cli: e === undefined ? WHOLE : { format: `delimiter`, delimiter: e }, env: t?.env ?? ENV_DEFAULT, stdin: t?.stdin ?? LINES };
}
function flagCardinality(e) {
  switch (e.kind) {
    case `array`:
      return { kind: `many`, unique: e.unique, cliSplit: splitBindingOf(e.separator, e.split).cli };
    case `keyValue`:
      return { kind: `entries`, duplicateKeys: e.duplicateKeys, cliSplit: splitBindingOf(e.separator, e.split).cli };
    case `count`:
      return COUNT;
    case `string`:
    case `number`:
    case `boolean`:
    case `enum`:
    case `custom`:
      return ONE;
  }
}
function argCardinality(e) {
  return e.kind === `keyValue` ? { kind: `entries`, duplicateKeys: e.duplicateKeys, cliSplit: splitBindingOf(e.separator, e.split).cli } : e.variadic ? { kind: `many`, unique: e.unique, cliSplit: splitBindingOf(e.separator, e.split).cli } : ONE;
}
function isCollection(e) {
  return e.kind === `many` || e.kind === `entries`;
}
function splitManyText(e, t) {
  switch (e.format) {
    case `whole`:
      return { ok: true, parts: t.length === 0 ? [] : [t] };
    case `delimiter`:
      return { ok: true, parts: splitDelimited(t, e.delimiter) };
    case `lines`:
      return { ok: true, parts: splitLines(t) };
    case `json`: {
      let e = parseJson(t);
      return e.ok ? Array.isArray(e.value) ? { ok: true, parts: e.value } : { ok: false, failure: { kind: `json-shape`, expected: `array` } } : e;
    }
  }
}
function splitEntriesText(e, t) {
  if (e.format === `json`) {
    let e = parseJson(t);
    if (!e.ok)
      return e;
    let n = e.value;
    return typeof n != `object` || !n || Array.isArray(n) ? { ok: false, failure: { kind: `json-shape`, expected: `object` } } : { ok: true, parts: Object.entries(n) };
  }
  let n = e.format === `whole` ? t.length === 0 ? [] : [t] : e.format === `lines` ? splitLines(t) : splitDelimited(t, e.delimiter), r = [];
  for (let e of n) {
    let t = splitEntryPair(e);
    if (t === undefined)
      return { ok: false, failure: { kind: `pair`, raw: e } };
    r.push(t);
  }
  return { ok: true, parts: r };
}
function splitEntryPair(e) {
  let t = e.indexOf(`=`);
  if (!(t <= 0))
    return [e.slice(0, t), e.slice(t + 1)];
}
function splitDelimited(e, t) {
  return e.split(t).filter((e) => e.length > 0);
}
function splitLines(e) {
  if (e.length === 0)
    return [];
  let t = e.split(/\r\n|\n|\r/);
  return t.length > 1 && t[t.length - 1] === `` && t.pop(), t;
}
function parseJson(e) {
  try {
    return { ok: true, value: JSON.parse(e) };
  } catch (e) {
    return { ok: false, failure: { kind: `json`, error: e } };
  }
}
function dedupe(e) {
  return [...new Set(e)];
}
function foldEntries(e, t) {
  let n = /* @__PURE__ */ new Map;
  for (let [r, [i, a]] of e.entries()) {
    if (n.has(i)) {
      if (t === `error`)
        return { ok: false, duplicateKey: i, at: r };
      if (t === `first`)
        continue;
    }
    n.set(i, a);
  }
  return { ok: true, value: Object.fromEntries(n) };
}
function validateDefault(e, t, n, r) {
  switch (t.kind) {
    case `one`:
      return validateDefaultElement(e, undefined, r);
    case `count`:
      return typeof r == `number` && Number.isInteger(r) && r >= 0 ? undefined : { kind: `shape`, expected: `count` };
    case `many`:
      if (!Array.isArray(r))
        return { kind: `shape`, expected: `array` };
      for (let [t, n] of r.entries()) {
        let r = validateDefaultElement(e, { kind: `index`, index: t }, n);
        if (r !== undefined)
          return r;
      }
      return validateDefaultStandard(n, undefined, r);
    case `entries`:
      if (typeof r != `object` || !r || Array.isArray(r))
        return { kind: `shape`, expected: `object` };
      for (let [t, n] of Object.entries(r)) {
        let r = validateDefaultElement(e, { kind: `key`, key: t }, n);
        if (r !== undefined)
          return r;
      }
      return validateDefaultStandard(n, undefined, r);
  }
}
function validateDefaultElement(e, t, n) {
  let r = validateDecodedValue(e, n);
  return r === undefined ? validateDefaultStandard(e.standard, t, n) : { kind: `element`, at: t, value: n, failure: r };
}
function validateDefaultStandard(e, t, n) {
  if (e === undefined)
    return;
  let r = e[`~standard`].validate(n);
  if (!(r instanceof Promise) && r.issues !== undefined)
    return { kind: `standard`, at: t, value: n, issues: r.issues.map((e) => e.message) };
}
function indefiniteArticle(e) {
  return VOWEL_INITIAL.test(e) ? `an` : `a`;
}
function reportableDefaultLocation(e, t) {
  if (`at` in e && e.at !== undefined)
    return e.at.kind === `index` ? String(e.at.index) : t ? undefined : e.at.key;
}
function defaultViolationError(e, t, n, r) {
  let i = reportableDefaultLocation(n, r), a = describeDefaultViolation(n);
  return new CLIError(`Default value for ${e}${i === undefined ? `` : ` at ${i}`} is invalid: ${a}`, { code: `INVALID_DEFAULT`, details: { ...t, ...i === undefined ? {} : { at: i }, reason: a }, suggest: `Change the default so it satisfies what ${e} accepts` });
}
function describeDefaultViolation(e) {
  switch (e.kind) {
    case `shape`:
      return e.expected === `count` ? `expected a non-negative integer` : `expected an ${e.expected}`;
    case `element`:
      return describeValueFailure(e.failure);
    case `standard`:
      return e.issues.join(`; `);
  }
}
function envNameFault(e, t) {
  if (typeof e != `string` || e.length === 0)
    return `must be a non-empty string`;
  if (e.includes(`=`) || e.includes(`\x00`))
    return `must not contain '=' or NUL`;
  let n = e.split(ENV_INDEX_PLACEHOLDER), r = n.length - 1;
  if (n.some((e) => e.includes(`{`) || e.includes(`}`)))
    return `must not contain braces other than the ${ENV_INDEX_PLACEHOLDER} placeholder`;
  if (t && r === 0)
    return `must contain the ${ENV_INDEX_PLACEHOLDER} placeholder`;
  if (!t && r > 0)
    return `must not contain the ${ENV_INDEX_PLACEHOLDER} placeholder`;
}
function invalidBindingError(e, t, n) {
  return new CLIError(`Indexed env binding '${e}' ${t}`, { code: `INVALID_SCHEMA`, details: { field: `envIndexed`, part: e }, suggest: n });
}
function normalizeIndexedEnvBinding(e) {
  if (typeof e != `object` || !e)
    throw new CLIError(`Indexed env binding must be an object`, { code: `INVALID_SCHEMA`, details: { field: `envIndexed` }, suggest: `Pass { count, value } or { count, fields } to '.env()'` });
  let t = envNameFault(e.count, false);
  if (t !== undefined)
    throw invalidBindingError(`count`, t, `Name the variable that holds the number of entries, such as ITEM_COUNT`);
  let n = Object.hasOwn(e, `value`) && e.value !== undefined;
  if (n === (Object.hasOwn(e, `fields`) && e.fields !== undefined))
    throw new CLIError(`Indexed env binding needs exactly one of 'value' and 'fields'`, { code: `INVALID_SCHEMA`, details: { field: `envIndexed` }, suggest: `Use 'value' for a list of values or 'fields' for a list of records` });
  if (n) {
    let t = envNameFault(e.value, true);
    if (t !== undefined)
      throw invalidBindingError(`value`, t, `Use a template such as ITEM_${ENV_INDEX_PLACEHOLDER}`);
    return Object.freeze({ count: e.count, value: e.value });
  }
  let r = e.fields;
  if (typeof r != `object` || !r || Array.isArray(r))
    throw invalidBindingError(`fields`, `must be an object mapping field names to templates`, `Use { key: 'KEY_${ENV_INDEX_PLACEHOLDER}', value: 'VALUE_${ENV_INDEX_PLACEHOLDER}' }`);
  let i = Object.entries(r);
  if (i.length === 0)
    throw invalidBindingError(`fields`, `must declare at least one field`, `Declare a field per variable, or use 'value' for a list of values`);
  let a = /* @__PURE__ */ new Map;
  for (let [e, t] of i) {
    if (e.length === 0)
      throw invalidBindingError(`fields`, `must not use an empty field name`, `Name every field`);
    let n = envNameFault(t, true);
    if (n !== undefined)
      throw invalidBindingError(`fields.${e}`, n, `Use a template such as ${e.toUpperCase()}_${ENV_INDEX_PLACEHOLDER}`);
    let r = a.get(t);
    if (r !== undefined)
      throw invalidBindingError(`fields.${e}`, `reuses the template of field '${r}'`, `Give every field its own variable template`);
    a.set(t, e);
  }
  return Object.freeze({ count: e.count, fields: Object.freeze(Object.fromEntries(i)) });
}
function normalizeEnvEmpty(e) {
  if (e === undefined || e === `missing`)
    return e;
  throw new CLIError(`Unknown empty environment value policy`, { code: `INVALID_SCHEMA`, details: { field: `envEmpty` }, suggest: `Use 'missing' or omit the empty policy` });
}
function envIdentifier(e) {
  return e.replace(/([a-z0-9])([A-Z])/g, `$1_$2`).replace(/([A-Z]+)([A-Z][a-z])/g, `$1_$2`).toUpperCase().replace(/[^A-Z0-9]+/g, `_`).replace(/^_+|_+$/g, ``);
}
function deriveEnvPrefix(e) {
  let t = envIdentifier(e);
  if (t === ``)
    throw new CLIError(`Cannot derive an env prefix from the CLI name '${e}'`, { code: `INVALID_SCHEMA`, details: { field: `envPrefix`, name: e }, suggest: `Pass the prefix explicitly, such as .envPrefix('ACME_')` });
  return `${t}_`;
}
function isIndexedEnvBinding(e) {
  return typeof e == `object` && !!e && (Object.hasOwn(e, `count`) || Object.hasOwn(e, `value`) || Object.hasOwn(e, `fields`));
}
function deriveEnvName(e) {
  let t = envIdentifier(e);
  if (t === ``)
    throw new CLIError(`Cannot derive an env variable name from the input name '${e}'`, { code: `INVALID_SCHEMA`, details: { field: `envFromName`, name: e }, suggest: `Name the variable explicitly, such as .env('TOKEN')` });
  return t;
}
function normalizeEnvPrefix(e) {
  let t = typeof e != `string` || e.length === 0 ? `must be a non-empty string` : /[={}\0]/.test(e) ? `must not contain '=', braces, or NUL` : undefined;
  if (t !== undefined)
    throw new CLIError(`Env prefix ${t}`, { code: `INVALID_SCHEMA`, details: { field: `envPrefix` }, suggest: `Use a prefix such as 'ACME_', or call .envPrefix() to derive one from the CLI name` });
  return e;
}
function effectiveEnvName(e, t, n) {
  return n || t === undefined ? e : `${t}${e}`;
}
function effectiveIndexedEnvBinding(e, t, n) {
  if (n || t === undefined)
    return e;
  let r = `${t}${e.count}`;
  return e.fields === undefined ? { count: r, value: `${t}${e.value}` } : { count: r, fields: Object.fromEntries(Object.entries(e.fields).map(([e, n]) => [e, `${t}${n}`])) };
}
function expandEnvTemplate(e, t) {
  return e.replaceAll(ENV_INDEX_PLACEHOLDER, String(t));
}
function indexedEnvMembers(e) {
  return e.fields === undefined ? [[undefined, e.value]] : Object.entries(e.fields);
}
function formatIndexedEnvBinding(e) {
  return `${indexedEnvMembers(e).map(([, e]) => e).join(` + `)}, count: ${e.count}`;
}
function isStandardSchemaV1(e) {
  if (e === null || typeof e != `object` && typeof e != `function` || !(`~standard` in e))
    return false;
  let t = e[`~standard`];
  return typeof t == `object` && !!t && `version` in t && t.version === 1 && `validate` in t && typeof t.validate == `function`;
}
function assertStdinOptions(e) {
  if (e.argv !== undefined && typeof e.argv != `boolean`)
    throw new CLIError(`Stdin argv must be a boolean`, { code: `INVALID_SCHEMA`, suggest: `Pass argv: true or argv: false` });
  if (e.argv === false && e.when === `dash`)
    throw new CLIError(`Stdin mode 'dash' requires a command-line form`, { code: `INVALID_SCHEMA`, suggest: `Use when: 'missing' or omit when with argv: false` });
  if (e.when !== undefined && !STDIN_WHENS.includes(e.when))
    throw new CLIError(`Unknown stdin mode '${String(e.when)}'`, { code: `INVALID_SCHEMA`, details: { when: e.when, allowed: [...STDIN_WHENS] }, suggest: `Use one of: ${STDIN_WHENS.join(`, `)}` });
  if (e.consume !== undefined && !STDIN_CONSUMES.includes(e.consume))
    throw new CLIError(`Unknown stdin consumption mode '${String(e.consume)}'`, { code: `INVALID_SCHEMA`, details: { consume: e.consume, allowed: [...STDIN_CONSUMES] }, suggest: `Use one of: ${STDIN_CONSUMES.join(`, `)}` });
  if (e.trim !== undefined && typeof e.trim != `boolean`)
    throw new CLIError(`Stdin trim must be a boolean, received '${String(e.trim)}'`, { code: `INVALID_SCHEMA`, details: { trim: e.trim }, suggest: `Pass trim: true or trim: false` });
}
function normalizeStdinBinding(e) {
  return e === undefined ? DEFAULT_STDIN_BINDING : (assertStdinOptions(e), { ...e.argv === false ? { argv: false } : {}, when: e.when ?? DEFAULT_STDIN_BINDING.when, consume: e.consume ?? DEFAULT_STDIN_BINDING.consume, trim: e.trim ?? DEFAULT_STDIN_BINDING.trim });
}
function stdinReadsOnDash(e) {
  return e.when === `dash` || e.when === `dash-or-missing`;
}
function stdinReadsWhenMissing(e) {
  return e.when === `missing` || e.when === `dash-or-missing`;
}
function acceptsArgv(e) {
  return e.stdin?.argv !== false;
}
function normalizeFlagAlias(e) {
  return typeof e == `string` ? { name: e, hidden: false } : { name: e.name, hidden: e.hidden };
}
function normalizeFlagAliases(e) {
  return e.map(normalizeFlagAlias);
}
function getFlagAliasNames(e, t) {
  let n = t?.includeHidden ?? false, r = t?.kind ?? `all`;
  return e.aliases.filter((e) => n || !e.hidden).filter((e) => r === `short` ? e.name.length === 1 : r !== `long` || e.name.length > 1).map((e) => e.name);
}
function getFlagNegatedName(e, t) {
  if (t.negation !== undefined)
    return t.negation.alias ?? `no-${e}`;
}
function getVisibleNegatedName(e, t) {
  return t.negation?.hidden ? undefined : getFlagNegatedName(e, t);
}
function isNormalizedFlagSchema(e) {
  return NORMALIZED_FLAG_SCHEMA_KEYS.every((t) => (t in e));
}
function assertEligibleFlagElementBuilder(e) {
  if (COLLECTION_FLAG_KINDS.includes(e.kind) || e.kind === `count`)
    throw new CLIError(`Flag element schema kind '${e.kind}' is not supported`, { code: `INVALID_SCHEMA`, details: { kind: e.kind, field: `kind` }, suggest: `Use a scalar value kind for the collection element` });
  let t = [[`sensitive`, false], [`defaultDescription`, undefined], [`presence`, e.kind === `boolean` ? `defaulted` : `optional`], [`defaultValue`, e.kind !== `boolean` && undefined], [`stdin`, undefined], [`envVar`, undefined], [`envIndexed`, undefined], [`envAbsolute`, false], [`envEmpty`, undefined], [`envFromName`, false], [`configPath`, undefined], [`description`, undefined], [`group`, undefined], [`advanced`, undefined], [`elementSchema`, undefined], [`separator`, undefined], [`split`, undefined], [`duplicateKeys`, `last`], [`unique`, false], [`prompt`, undefined], [`completion`, undefined], [`completionValues`, undefined], [`aggregateStandard`, undefined], [`deprecated`, undefined], [`propagate`, false], [`negation`, undefined], [`allowHyphenValues`, undefined], [`separateValue`, undefined], [`duplicates`, `last`]];
  for (let [n, r] of t)
    if (e[n] !== r)
      throw new CLIError(`Flag element schema field '${String(n)}' is not supported`, { code: `INVALID_SCHEMA`, details: { kind: e.kind, field: n }, suggest: `Drop '${String(n)}' from the collection element` });
  if (e.aliases.length !== 0)
    throw new CLIError(`Flag element schema field 'aliases' is not supported`, { code: `INVALID_SCHEMA`, details: { kind: e.kind, field: `aliases` }, suggest: `Drop 'aliases' from the collection element` });
}
function assertValidFlagElementSchema(e) {
  let t = e.allowHyphenValues ? `allowHyphenValues` : e.advanced === undefined ? e.group === undefined ? e.completionValues === undefined ? e.completion === undefined ? e.sensitive ? `sensitive` : e.defaultDescription === undefined ? undefined : `defaultDescription` : `completion` : `completionValues` : `group` : `advanced`;
  if (t !== undefined)
    throw new CLIError(`Flag element schema field '${t}' is not supported`, { code: `INVALID_SCHEMA`, details: { kind: e.kind, field: t }, suggest: `Drop '${t}' from the collection element` });
}
function normalizeFlagElementSchema(e) {
  if (isNormalizedFlagSchema(e))
    return assertValidFlagDefinition(e.kind, e), assertValidFlagElementSchema(e), e;
  let { kind: t, ...n } = e;
  assertValidFlagDefinition(t, n);
  let r = buildFlagSchema(t, normalizeFlagDefinitionFields(n));
  return assertValidFlagElementSchema(r), r;
}
function normalizeFlagDefinitionFields(e) {
  let { elementSchema: t, ...n } = e;
  return t === undefined ? n : { ...n, elementSchema: normalizeFlagElementSchema(t) };
}
function assertValidFlagDefinition(e, t) {
  if (assertKnownFlagKind(e), t.completion !== undefined && t.completionValues !== undefined)
    throw new CLIError(`Choose a static candidate list or a completion callback`, { code: `INVALID_SCHEMA` });
  for (let [n, r] of KIND_SPECIFIC_FLAG_FIELDS)
    if (!r.includes(e) && t[n] !== undefined)
      throw invalidFlagFieldError(e, n, r);
  if (e !== `array` && t.unique === true)
    throw invalidFlagFieldError(e, `unique`, [`array`]);
  if (e !== `keyValue` && t.duplicateKeys !== undefined && t.duplicateKeys !== `last`)
    throw invalidFlagFieldError(e, `duplicateKeys`, [`keyValue`]);
  if (t.duplicateKeys !== undefined && !DUPLICATE_KEYS.includes(t.duplicateKeys))
    throw new CLIError(`Unknown duplicate-key policy '${String(t.duplicateKeys)}'`, { code: `INVALID_SCHEMA`, details: { duplicateKeys: t.duplicateKeys, allowed: [...DUPLICATE_KEYS] }, suggest: `Use one of: ${DUPLICATE_KEYS.join(`, `)}` });
  if (e === `enum` && t.enumValues === undefined)
    throw new CLIError(`Flag schema kind 'enum' requires field 'enumValues'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `enumValues` }, suggest: `Pass the allowed values in 'enumValues'` });
  if ((e === `array` || e === `count` || e === `keyValue`) && t.duplicates !== undefined && t.duplicates !== `last`)
    throw new CLIError(`Flag schema field 'duplicates' is not supported on kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `duplicates` }, suggest: `Drop 'duplicates'; kind '${e}' accumulates every occurrence` });
  if ((e === `count` || e === `keyValue`) && t.prompt !== undefined)
    throw new CLIError(`Flag schema field 'prompt' is not available on kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `prompt` }, suggest: `Drop 'prompt' from the ${e} flag` });
  if (t.stdin !== undefined && assertStdinCapableKind(e), t.envIndexed !== undefined && assertIndexedEnvFlag(e, t), t.envFromName === true && (t.envVar !== undefined || t.envIndexed !== undefined))
    throw new CLIError(`Flag schema field 'envFromName' is mutually exclusive with 'envVar' and 'envIndexed'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envFromName` }, suggest: `Declare one env source: a derived name, a variable name, or an indexed family` });
  if ((t.envAbsolute === true || t.envEmpty !== undefined) && t.envVar === undefined && t.envIndexed === undefined && t.envFromName !== true) {
    let n = t.envEmpty === undefined ? `envAbsolute` : `envEmpty`;
    throw new CLIError(`Flag schema field '${n}' requires an env source`, { code: `INVALID_SCHEMA`, details: { kind: e, field: n }, suggest: `Bind an env source, or drop '${n}'` });
  }
}
function assertIndexedEnvFlag(e, t) {
  let n = t.envIndexed;
  if (n === undefined)
    return;
  if (normalizeIndexedEnvBinding(n), t.envVar !== undefined)
    throw new CLIError(`Flag schema fields 'envVar' and 'envIndexed' are mutually exclusive`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envIndexed` }, suggest: `Declare one env source: a variable name or an indexed family` });
  if (e === `custom`)
    return;
  if (e !== `array`)
    throw new CLIError(`Flag schema field 'envIndexed' requires kind 'array' or 'custom', received kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envIndexed`, requiredKinds: [`array`, `custom`] }, suggest: `Read an indexed family into flag.array(...) or flag.custom(...), or bind a single variable` });
  let r = t.elementSchema;
  if (n.fields !== undefined && r !== undefined && r.kind !== `custom`)
    throw new CLIError(`Indexed env records need a custom element, received element kind '${r.kind}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envIndexed`, elementKind: r.kind }, suggest: `Use flag.array(flag.custom(recordSchema)) to decode each record` });
}
function assertKnownFlagKind(e) {
  if (!FLAG_KINDS.includes(e))
    throw new CLIError(`Unknown flag kind '${String(e)}'`, { code: `INVALID_SCHEMA`, details: { kind: e, allowed: [...FLAG_KINDS] }, suggest: `Use one of: ${FLAG_KINDS.join(`, `)}` });
}
function assertStdinCapableKind(e) {
  if (!STDIN_CAPABLE_FLAG_KINDS.some((t) => t === e))
    throw new CLIError(`Flag schema field 'stdin' is not available on kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `stdin`, allowedKinds: [...STDIN_CAPABLE_FLAG_KINDS] }, suggest: `Drop 'stdin' or declare the flag as one of: ${STDIN_CAPABLE_FLAG_KINDS.join(`, `)}` });
}
function invalidFlagFieldError(e, t, n) {
  let r = n.map((e) => `'${e}'`).join(` or `);
  return new CLIError(`Flag schema field '${t}' requires kind ${r}, received kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: t, requiredKinds: [...n] }, suggest: `Drop '${t}' or declare the flag as kind ${r}` });
}
function buildFlagSchema(e, t) {
  let n = assembleFlagSchema(e, t);
  return assertValidFlagDefault(undefined, n), n;
}
function assembleFlagSchema(e, t) {
  let n = t?.aliases === undefined ? [] : normalizeFlagAliases(t.aliases), { aliases: r, presence: i, stdin: a, unique: o, envAbsolute: s, envEmpty: c, envFromName: l, sensitive: u, propagate: d, duplicates: f, duplicateKeys: p, ...m } = t ?? {};
  return { kind: e, completionValues: undefined, presence: i ?? `optional`, defaultValue: undefined, defaultDescription: undefined, sensitive: u === true || m.prompt?.kind === `password` || m.prompt?.sensitive === true, stdin: a === undefined ? undefined : normalizeStdinBinding(a), envVar: undefined, configPath: undefined, description: undefined, group: undefined, enumValues: undefined, numberConstraints: undefined, stringConstraints: undefined, elementSchema: undefined, separator: undefined, split: undefined, duplicateKeys: p ?? `last`, unique: o ?? false, envAbsolute: s ?? false, envEmpty: normalizeEnvEmpty(c), envFromName: l ?? false, pathChecks: undefined, valueHint: undefined, prompt: undefined, parseFn: undefined, standard: undefined, aggregateStandard: undefined, deprecated: undefined, propagate: d ?? false, negation: undefined, allowHyphenValues: undefined, separateValue: undefined, variadic: undefined, duplicates: f ?? `last`, ...m, envIndexed: m.envIndexed === undefined ? undefined : normalizeIndexedEnvBinding(m.envIndexed), aliases: n };
}
function assertValidFlagDefault(e, t) {
  if (t.defaultValue === undefined)
    return;
  let n = validateDefault(flagValueSchema(t), flagCardinality(t), flagAggregateStandard(t), t.defaultValue);
  if (n !== undefined)
    throw defaultViolationError(e === undefined ? `${indefiniteArticle(t.kind)} ${t.kind} flag` : `flag --${e}`, { kind: t.kind, ...e === undefined ? {} : { flag: e } }, n, t.sensitive);
}
function createFlagSchema(e, t) {
  if (typeof e == `string`) {
    let n = t ?? {};
    return assertValidFlagDefinition(e, n), buildFlagSchema(e, normalizeFlagDefinitionFields(n));
  }
  let { kind: n, ...r } = e;
  return assertValidFlagDefinition(n, r), buildFlagSchema(n, normalizeFlagDefinitionFields(r));
}
function nextFlag(e) {
  return assertValidFlagDefinition(e.kind, e), assertValidFlagDefault(undefined, e), new FlagBuilder(e);
}
function assertFlagElementBuilder(e, t) {
  if (t instanceof FlagBuilder)
    assertEligibleFlagElementBuilder(t.schema);
  else
    throw new CLIError(`flag.${e}() requires an element builder`, { code: `INVALID_SCHEMA`, details: { factory: e, field: `element`, received: typeof t }, suggest: `Pass an element builder, as in flag.${e}(flag.string())` });
}
function isNormalizedArgSchema(e) {
  return NORMALIZED_ARG_SCHEMA_KEYS.every((t) => Object.hasOwn(e, t));
}
function assertValidArgElementSchema(e) {
  if (e.kind === `keyValue`)
    throw new CLIError(`Arg element schema kind 'keyValue' is not supported`, { code: `INVALID_SCHEMA`, details: { kind: e.kind, field: `kind` }, suggest: `Use a scalar value kind for the key-value element` });
  for (let [t, n] of [[`sensitive`, false], [`defaultDescription`, undefined], [`presence`, `required`], [`variadic`, false], [`stdin`, undefined], [`defaultValue`, undefined], [`description`, undefined], [`group`, undefined], [`envVar`, undefined], [`envIndexed`, undefined], [`envAbsolute`, false], [`envEmpty`, undefined], [`envFromName`, false], [`configPath`, undefined], [`prompt`, undefined], [`completion`, undefined], [`elementSchema`, undefined], [`separator`, undefined], [`split`, undefined], [`duplicateKeys`, `last`], [`unique`, false], [`aggregateStandard`, undefined], [`deprecated`, undefined]])
    if (e[t] !== n)
      throw new CLIError(`Arg element schema field '${String(t)}' is not supported`, { code: `INVALID_SCHEMA`, details: { kind: e.kind, field: t }, suggest: `Drop '${String(t)}' from the key-value element` });
}
function normalizeArgElementSchema(e) {
  if (isNormalizedArgSchema(e))
    return assertValidArgDefinition(e.kind, e), assertValidArgElementSchema(e), e;
  let { kind: t, ...n } = e;
  assertValidArgDefinition(t, n);
  let r = buildArgSchema(t, normalizeArgDefinitionFields(n));
  return assertValidArgElementSchema(r), r;
}
function normalizeArgDefinitionFields(e) {
  let { elementSchema: t, ...n } = e;
  return t === undefined ? n : { ...n, elementSchema: normalizeArgElementSchema(t) };
}
function assertValidArgDefinition(e, t) {
  assertKnownArgKind(e);
  for (let [n, r] of KIND_SPECIFIC_ARG_FIELDS)
    if (e !== r && t[n] !== undefined && (n !== `duplicateKeys` || t[n] !== `last`))
      throw new CLIError(`Arg schema field '${n}' requires kind '${r}', received kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: n, requiredKind: r }, suggest: `Drop '${n}' or declare the arg as kind '${r}'` });
  if (e === `enum` && t.enumValues === undefined)
    throw new CLIError(`Arg schema kind 'enum' requires field 'enumValues'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `enumValues` }, suggest: `Pass the allowed values in 'enumValues'` });
  if (t.duplicateKeys !== undefined && !DUPLICATE_KEYS.includes(t.duplicateKeys))
    throw new CLIError(`Unknown duplicate-key policy '${String(t.duplicateKeys)}'`, { code: `INVALID_SCHEMA`, details: { duplicateKeys: t.duplicateKeys, allowed: [...DUPLICATE_KEYS] }, suggest: `Use one of: ${DUPLICATE_KEYS.join(`, `)}` });
  let n = e === `keyValue` || t.variadic === true;
  if (t.aggregateStandard !== undefined && !n)
    throw new CLIError(`Arg schema field 'aggregateStandard' requires a collection, received a non-variadic '${e}' arg`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `aggregateStandard` }, suggest: `Add 'variadic: true', declare the arg as kind 'keyValue', or use 'standard'` });
  if (e === `keyValue` && t.prompt !== undefined)
    throw new CLIError(`Arg schema field 'prompt' is not available on kind 'keyValue'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `prompt` }, suggest: `Drop 'prompt' from the keyValue argument` });
  for (let r of COLLECTION_ARG_FIELDS)
    if (!(t[r] === undefined || n))
      throw new CLIError(`Arg schema field '${r}' requires a collection, received a non-variadic '${e}' arg`, { code: `INVALID_SCHEMA`, details: { kind: e, field: r }, suggest: `Add 'variadic: true', declare the arg as kind 'keyValue', or drop '${r}'` });
  if (t.unique === true && (e === `keyValue` || t.variadic !== true))
    throw new CLIError(`Arg schema field 'unique' requires a variadic arg of a list kind`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `unique` }, suggest: `Add 'variadic: true' on a list kind, or drop 'unique'` });
  if (t.envIndexed !== undefined && assertIndexedEnvArg(e, t), t.envFromName === true && (t.envVar !== undefined || t.envIndexed !== undefined))
    throw new CLIError(`Arg schema field 'envFromName' is mutually exclusive with 'envVar' and 'envIndexed'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envFromName` }, suggest: `Declare one env source: a derived name, a variable name, or an indexed family` });
  if ((t.envAbsolute === true || t.envEmpty !== undefined) && t.envVar === undefined && t.envIndexed === undefined && t.envFromName !== true) {
    let n = t.envEmpty === undefined ? `envAbsolute` : `envEmpty`;
    throw new CLIError(`Arg schema field '${n}' requires an env source`, { code: `INVALID_SCHEMA`, details: { kind: e, field: n }, suggest: `Bind an env source, or drop '${n}'` });
  }
}
function assertIndexedEnvArg(e, t) {
  let n = t.envIndexed;
  if (n === undefined)
    return;
  if (normalizeIndexedEnvBinding(n), t.envVar !== undefined)
    throw new CLIError(`Arg schema fields 'envVar' and 'envIndexed' are mutually exclusive`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envIndexed` }, suggest: `Declare one env source: a variable name or an indexed family` });
  let r = e === `custom` && t.parseFn === undefined, i = t.variadic === true && e !== `keyValue`;
  if (!r && !(i && n.fields === undefined))
    throw i ? new CLIError(`Indexed env records need a custom arg without a parse function, received kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envIndexed` }, suggest: `Use arg.custom(recordSchema).variadic() with a Standard Schema validator` }) : new CLIError(`Arg schema field 'envIndexed' requires a variadic arg or a custom arg without a parse function, received ${t.variadic === true ? `variadic ` : ``}kind '${e}'`, { code: `INVALID_SCHEMA`, details: { kind: e, field: `envIndexed` }, suggest: `Call .variadic() before .env(), use arg.custom(schema) with a Standard Schema validator, or bind a single variable` });
}
function assertKnownArgKind(e) {
  if (!ARG_KINDS.includes(e))
    throw new CLIError(`Unknown arg kind '${String(e)}'`, { code: `INVALID_SCHEMA`, details: { kind: e, allowed: [...ARG_KINDS] }, suggest: `Use one of: ${ARG_KINDS.join(`, `)}` });
}
function buildArgSchema(e, t) {
  let n = assembleArgSchema(e, t);
  return assertValidArgDefault(undefined, n), n;
}
function assembleArgSchema(e, t) {
  let { presence: n, variadic: r, stdin: i, unique: a, sensitive: o, duplicateKeys: s, envAbsolute: c, envEmpty: l, envFromName: u, ...d } = t ?? {};
  return { kind: e, presence: n ?? `required`, variadic: r ?? false, stdin: i === undefined ? undefined : normalizeStdinBinding(i), defaultValue: undefined, defaultDescription: undefined, sensitive: o === true || d.prompt?.kind === `password` || d.prompt?.sensitive === true, description: undefined, group: undefined, envVar: undefined, configPath: undefined, prompt: undefined, enumValues: undefined, elementSchema: undefined, numberConstraints: undefined, stringConstraints: undefined, pathChecks: undefined, valueHint: undefined, parseFn: undefined, separator: undefined, split: undefined, duplicateKeys: s ?? `last`, unique: a ?? false, envAbsolute: c ?? false, envEmpty: normalizeEnvEmpty(l), envFromName: u ?? false, standard: undefined, aggregateStandard: undefined, deprecated: undefined, ...d, envIndexed: d.envIndexed === undefined ? undefined : normalizeIndexedEnvBinding(d.envIndexed) };
}
function assertValidArgDefault(e, t) {
  if (t.defaultValue === undefined)
    return;
  let n = validateDefault(argValueSchema(t), argCardinality(t), argAggregateStandard(t), t.defaultValue);
  if (n !== undefined)
    throw defaultViolationError(e === undefined ? `${indefiniteArticle(t.kind)} ${t.kind} argument` : `argument <${e}>`, { kind: t.kind, ...e === undefined ? {} : { arg: e } }, n, t.sensitive);
}
function createArgSchema(e, t) {
  if (typeof e == `string`)
    return assertValidArgDefinition(e, t ?? {}), buildArgSchema(e, normalizeArgDefinitionFields(t ?? {}));
  let { kind: n, ...r } = e;
  return assertValidArgDefinition(n, r), buildArgSchema(n, normalizeArgDefinitionFields(r));
}
function nextArg(e) {
  return assertValidArgDefinition(e.kind, e), assertValidArgDefault(undefined, e), new ArgBuilder(e);
}
function assertArgElementBuilder(e, t) {
  if (!(t instanceof ArgBuilder))
    throw new CLIError(`arg.${e}() requires an element builder`, { code: `INVALID_SCHEMA`, details: { factory: e, field: `element`, received: typeof t }, suggest: `Pass an element builder, as in arg.${e}(arg.string())` });
}
function excludesOtherInputs(e) {
  return e.kind === `conflicts` || e.kind === `atMostOne` || e.kind === `exactlyOne`;
}
function constraintBuilder(e) {
  let t = (t) => typeof t == `string` ? { kind: Object.hasOwn(e.flags, t) ? `flag` : `arg`, name: t } : t;
  return { flag: (e) => ({ kind: `flag`, name: e }), arg: (e) => ({ kind: `arg`, name: e }), conflicts: (e, n) => ({ kind: `conflicts`, inputs: [t(e), t(n)] }), requires: (e, n) => ({ kind: `requires`, inputs: [t(e), t(n)] }), exactlyOne: (e, n, ...r) => ({ kind: `exactlyOne`, inputs: [t(e), t(n), ...r.map(t)] }), atMostOne: (e, n, ...r) => ({ kind: `atMostOne`, inputs: [t(e), t(n), ...r.map(t)] }), allOrNone: (e, n, ...r) => ({ kind: `allOrNone`, inputs: [t(e), t(n), ...r.map(t)] }) };
}
function constraintInputLabel(e) {
  return e.kind === `flag` ? `--${e.name}` : `<${e.name}>`;
}
function describeConstraint(e) {
  let [t, n, ...r] = e.inputs.map(constraintInputLabel), i = [t, n, ...r].join(`, `);
  switch (e.kind) {
    case `conflicts`:
      return `${t} conflicts with ${n}`;
    case `requires`:
      return `${t} requires ${n}`;
    case `exactlyOne`:
      return `Supply exactly one of ${i}`;
    case `atMostOne`:
      return `Supply at most one of ${i}`;
    case `allOrNone`:
      return `Supply all or none of ${i}`;
  }
}
function checkCommandConstraints(e) {
  for (let t of e.constraints ?? []) {
    let { kind: n, inputs: r } = t;
    if (!CONSTRAINT_KINDS.includes(n) || !Array.isArray(r) || r.some((e) => typeof e != `object` || !e || typeof e.name != `string` || e.kind !== `flag` && e.kind !== `arg`))
      throw new CLIError(`Invalid command constraint`, { code: `INVALID_SCHEMA`, details: { command: e.name } });
    if (r.length < 2 || (n === `conflicts` || n === `requires`) && r.length !== 2 || new Set(r.map(constraintInputLabel)).size !== r.length)
      throw new CLIError(`A command constraint needs distinct inputs`, { code: `INVALID_SCHEMA`, details: { command: e.name, kind: n } });
    for (let t of r)
      if (!(t.kind === `flag` ? Object.hasOwn(e.flags, t.name) : e.args.some((e) => e.name === t.name)))
        throw new CLIError(`Constraint references undeclared input ${constraintInputLabel(t)}`, { code: `INVALID_SCHEMA`, details: { command: e.name, kind: n, input: t } });
  }
}
function stageRank(e) {
  return RESOLUTION_ORDER.indexOf(e);
}
function sourceBindings(e, t) {
  let n = splitBindingOf(e.separator, e.split), r = acceptsArgv(e) ? [{ stage: `cli`, split: n.cli }] : [], i = e.stdin;
  return i !== undefined && r.push({ stage: `stdin`, when: i.when, consume: i.consume, trim: i.trim, split: n.stdin }), e.envVar === undefined ? e.envIndexed !== undefined && r.push({ stage: `env`, ...e.envEmpty === undefined ? {} : { empty: e.envEmpty }, indexed: effectiveIndexedEnvBinding(e.envIndexed, t, e.envAbsolute) }) : r.push({ stage: `env`, ...e.envEmpty === undefined ? {} : { empty: e.envEmpty }, envVar: effectiveEnvName(e.envVar, t, e.envAbsolute), split: n.env }), e.configPath !== undefined && r.push({ stage: `config`, configPath: e.configPath, split: n.env }), e.prompt !== undefined && r.push({ stage: `prompt`, prompt: e.prompt, split: n.env }), e.defaultValue !== undefined && r.push({ stage: `default`, defaultValue: e.defaultValue }), r;
}
function stdinBindingOf(e) {
  for (let t of e)
    if (t.stage === `stdin`)
      return t;
}
function envBindingOf(e) {
  for (let t of e)
    if (t.stage === `env`)
      return t;
}
function bindingsBeforePrompt(e) {
  return e.filter((e) => stageRank(e.stage) < PROMPT_RANK);
}
function bindingsFromPrompt(e) {
  return e.filter((e) => stageRank(e.stage) >= PROMPT_RANK);
}
function withPromptBinding(e, t, n) {
  let r = t.filter((e) => e.stage !== `prompt`);
  if (n === undefined)
    return r;
  let i = r.findIndex((e) => stageRank(e.stage) > PROMPT_RANK), a = i === -1 ? r.length : i, o = splitBindingOf(e.separator, e.split).env;
  return [...r.slice(0, a), { stage: `prompt`, prompt: n, split: o }, ...r.slice(a)];
}
function stdinConsumers(e, t) {
  let n = [];
  for (let [t, r] of Object.entries(e))
    r.stdin !== undefined && n.push({ kind: `flag`, name: t, stdin: r.stdin });
  for (let { name: e, schema: r } of t)
    r.stdin !== undefined && n.push({ kind: `arg`, name: e, stdin: r.stdin });
  return n;
}
function stdinConsumerReference(e) {
  return e.kind === `flag` ? `--${e.name}` : `<${e.name}>`;
}
function invocationSelectsStdin(e, t, n) {
  for (let [t, r] of Object.entries(e)) {
    let e = acceptsArgv(r) && Object.hasOwn(n.flags, t);
    if (inputSelectsStdin(r.stdin, e, e ? n.flags[t] : undefined))
      return true;
  }
  for (let { name: e, schema: r } of t) {
    let t = acceptsArgv(r) && Object.hasOwn(n.args, e), i = t ? n.args[e] : undefined;
    if (inputSelectsStdin(r.stdin, t && !argCollectedNothing(r, i), i))
      return true;
  }
  return false;
}
function argCollectedNothing(e, t) {
  return e.variadic && Array.isArray(t) && t.length === 0;
}
function inputSelectsStdin(e, t, n) {
  return e === undefined ? false : !t || n === undefined ? stdinReadsWhenMissing(e) : stdinReadsOnDash(e) ? Array.isArray(n) ? n.includes(`-`) : n === `-` : false;
}
function resolveExampleCommand(e, t) {
  return typeof e == `function` ? e(t) : e;
}
function assertUsableFlagKey(e, t) {
  if (t === `__proto__`)
    throw new CLIError(`Flag name '__proto__' is not usable as a flag`, { code: `INVALID_SCHEMA`, details: { command: e, flag: `__proto__` }, suggest: `Rename the flag, for example to "proto"` });
}
function assertUsableFlagRecord(e, t) {
  if (Object.getOwnPropertySymbols(t).length > 0)
    throw new CLIError(`Command '${e}' flag names must be strings`, { code: `INVALID_SCHEMA`, details: { command: e } });
  let n = Object.getPrototypeOf(t);
  if (n !== Object.prototype && n !== null)
    throw new CLIError(`Command '${e}' flag record has a replaced prototype. A '__proto__' key sets the prototype instead of adding a flag, and an inherited flag is never read`, { code: `INVALID_SCHEMA`, details: { command: e }, suggest: `Pass a plain object with no '__proto__' key, or a record built with Object.create(null)` });
}
function declaredFlagNames(e) {
  return e.flagDeclarationOrder ?? Object.keys(e.flags);
}
function flagOrderOverride(e, t) {
  return Object.keys(e).some((e, n) => e !== t[n]) ? t : undefined;
}
function withCommandFlag(e, t, n) {
  if (assertUsableFlagKey(e.name, t), Object.hasOwn(e.flags, t))
    throw new CLIError(`Command '${e.name}' already defines flag --${t}`, { code: `FLAG_NAME_COLLISION`, details: { command: e.name, flag: t, surface: t, surfaceKind: `canonical` } });
  let r = withEnvFromName(t, n);
  validateFlagStdinEntry(e.name, t, r, e.flags, e.args);
  let i = { ...e.flags, [t]: r }, a = flagOrderOverride(i, [...declaredFlagNames(e), t]), o = { ...e, flags: i, ...a === undefined ? {} : { flagDeclarationOrder: a }, hasAction: false };
  return validateCommandFlagTree(o), o;
}
function assertUsableArgKey(e, t) {
  if (t === `__proto__`)
    throw new CLIError(`Argument name '${t}' is not usable as an argument`, { code: `INVALID_SCHEMA`, details: { command: e, arg: t }, suggest: `Rename the argument, for example to "proto"` });
}
function checkHelpTopic(e, t) {
  if (typeof e != `string` || e === `all` || !/^[a-z][a-z0-9-]*$/u.test(e))
    throw new CLIError(`Invalid help topic name '${e}'`, { code: `INVALID_SCHEMA`, suggest: `Use a lowercase name such as "runners". "all" is reserved for full help.` });
  if (typeof t != `string` || t.trim() === ``)
    throw new CLIError(`Help topic '${e}' requires a flag group name`, { code: `INVALID_SCHEMA` });
}
function buildCommandSchema(e) {
  if (e.name === `` || /\s/u.test(e.name))
    throw new CLIError(`Command schema requires a non-empty name without whitespace`, { code: `INVALID_SCHEMA`, details: { name: e.name }, suggest: `Pass a dispatch name such as { name: "deploy" }` });
  let t = e.flags ?? {};
  assertUsableFlagRecord(e.name, t);
  let n = {};
  for (let [r, i] of Object.entries(t)) {
    assertUsableFlagKey(e.name, r);
    let t = withEnvFromName(r, createFlagSchema(i));
    validateFlagStdinEntry(e.name, r, t, n, []), n[r] = t;
  }
  let r = [];
  for (let t of e.args ?? []) {
    let i = withEnvFromName(t.name, createArgSchema(t.schema));
    validateArgEntry(e.name, t.name, i, n, r), r.push({ name: t.name, schema: i });
  }
  let i = e.flagDeclarationOrder === undefined ? undefined : flagOrderOverride(n, [.../* @__PURE__ */ new Set([...e.flagDeclarationOrder.filter((e) => Object.hasOwn(n, e)), ...Object.keys(n)])]), a = Object.entries(e.helpTopics ?? {});
  for (let [e, t] of a)
    checkHelpTopic(e, t);
  let o = { name: e.name, description: e.description, details: e.details, aliases: e.aliases ?? [], hidden: e.hidden ?? false, examples: e.examples ?? [], flags: n, ...i === undefined ? {} : { flagDeclarationOrder: i }, ...a.length > 0 ? { helpTopics: Object.fromEntries(a) } : {}, args: r, ...e.constraints?.length ? { constraints: e.constraints } : {}, ...e.validators?.length ? { validators: e.validators } : {}, hasAction: e.hasAction ?? false, interactive: e.interactive, commands: (e.commands ?? []).map((e) => buildCommandSchema(e)) };
  return checkCommandConstraints(o), o;
}
function withEnvFromName(e, t) {
  return t.envFromName ? { ...t, envVar: deriveEnvName(e), envFromName: false } : t;
}
function createCommandSchema(e) {
  let t = buildCommandSchema(e);
  return validateCommandFlagTree(t), t;
}
function validateArgEntry(e, t, n, r, i) {
  assertUsableArgKey(e, t), acceptsArgv(n) && assertVariadicIsLast(e, t, i), assertStdinExclusivity(e, { kind: `arg`, name: t, stdin: n.stdin }, r, i);
}
function assertVariadicIsLast(e, t, n) {
  let r = n.find((e) => acceptsArgv(e.schema) && e.schema.variadic);
  if (r !== undefined)
    throw new CLIError(`Argument <${t}> comes after variadic argument <${r.name}>, which consumes every remaining positional`, { code: `INVALID_BUILDER_STATE`, details: { command: e, arg: t, variadicArg: r.name }, suggest: `Declare <${t}> before <${r.name}>, or drop .variadic() from <${r.name}>` });
}
function assertStdinExclusivity(e, t, n, r) {
  let i = t.stdin;
  if (i !== undefined) {
    for (let a of stdinConsumers(n, r))
      if ((a.kind !== t.kind || a.name !== t.name) && (i.consume !== `broadcast` || a.stdin.consume !== `broadcast`))
        throw new CLIError(`Only one input may consume stdin exclusively; ${stdinConsumerReference(a)} already consumes stdin`, { code: `DUPLICATE_STDIN_INPUT`, details: { command: e, ...t.kind === `flag` ? { flag: t.name } : { arg: t.name }, ...a.kind === `flag` ? { existingFlag: a.name } : { existingArg: a.name } }, suggest: `Keep .stdin() on a single input per command, or declare every stdin input with { consume: 'broadcast' }` });
  }
}
function validateFlagStdinEntry(e, t, n, r, i) {
  assertStdinExclusivity(e, { kind: `flag`, name: t, stdin: n.stdin }, r, i);
}
function formatFlagToken(e, t) {
  return t === `alias` && e.length === 1 ? `-${e}` : `--${e}`;
}
function describeFlagForm(e) {
  if (e.kind === `canonical`)
    return `canonical flag ${formatFlagToken(e.name, e.kind)}`;
  if (e.kind === `negation`)
    return `${e.hidden ? `hidden ` : ``}negated spelling ${formatFlagToken(e.name, e.kind)}`;
  let t = e.name.length === 1 ? `short alias` : `long alias`;
  return `${e.hidden ? `hidden ` : ``}${t} ${formatFlagToken(e.name, e.kind)}`;
}
function listFlagForms(e, t) {
  if (!acceptsArgv(t))
    return [];
  let n = getFlagNegatedName(e, t);
  return [{ owner: e, name: e, kind: `canonical`, hidden: false }, ...t.aliases.map((t) => ({ owner: e, name: t.name, kind: `alias`, hidden: t.hidden })), ...n !== undefined && t.negation !== undefined ? [{ owner: e, name: n, kind: `negation`, hidden: t.negation.hidden }] : []];
}
function throwFlagCollisionError(e, t, n, r) {
  let i = r?.inherited ?? false, a = `flag ${formatFlagToken(n.owner, `canonical`)}`, o = `Command '${e}' ${a}`;
  throw new CLIError(i ? `${o} propagates ${describeFlagForm(n)}, which collides with ${describeFlagForm(t)} on flag ${formatFlagToken(t.owner, `canonical`)}` : `Command '${e}' flag ${formatFlagToken(t.owner, `canonical`)} ${describeFlagForm(t)} collides with ${describeFlagForm(n)} on ${a}`, { code: i ? `PROPAGATED_FLAG_COLLISION` : `FLAG_NAME_COLLISION`, details: { command: e, flag: t.owner, surface: t.name, surfaceKind: t.kind, hidden: t.hidden, existingFlag: n.owner, existingSurface: n.name, existingSurfaceKind: n.kind, existingHidden: n.hidden, inherited: i } });
}
function validateLocalFlagCollisions(e, t) {
  let n = /* @__PURE__ */ new Map;
  for (let [r, i] of Object.entries(t))
    for (let t of listFlagForms(r, i)) {
      let r = n.get(t.name);
      r !== undefined && throwFlagCollisionError(e, t, r), n.set(t.name, t);
    }
}
function validateInheritedFlagCollisions(e, t, n) {
  let r = /* @__PURE__ */ new Map;
  for (let [e, n] of Object.entries(t))
    for (let t of listFlagForms(e, n))
      r.set(t.name, t);
  for (let [t, i] of Object.entries(n))
    for (let n of listFlagForms(t, i)) {
      let t = r.get(n.name);
      t !== undefined && throwFlagCollisionError(e, n, t, { inherited: true });
    }
}
function buildInheritedFlagsForChildren(e, t) {
  let n = { ...e };
  for (let e of Object.keys(t))
    delete n[e];
  for (let [e, r] of Object.entries(t))
    r.propagate && (n[e] = r);
  return n;
}
function validateCommandFlagTree(e, t = {}) {
  validateLocalFlagCollisions(e.name, e.flags);
  let n = { ...t };
  for (let t of Object.keys(e.flags))
    delete n[t];
  validateInheritedFlagCollisions(e.name, n, e.flags);
  let r = { ...n, ...e.flags };
  for (let [t, n] of Object.entries(r))
    validateFlagStdinEntry(e.name, t, n, r, e.args);
  let i = buildInheritedFlagsForChildren(t, e.flags);
  for (let t of e.commands)
    validateCommandFlagTree(t, i);
}
function eraseBuilder(e) {
  return e;
}
function command(e) {
  return new CommandBuilder(createCommandSchema({ name: e }));
}
function wasExplicit(e) {
  return e !== undefined && e.stage !== "default";
}
function createOccurrenceRecorder(e) {
  let t = /* @__PURE__ */ new Map;
  return { context: Object.freeze({ metadata: e, flag(e) {
    let n = t.get(e);
    return n ? Object.freeze({ present: true, count: n.length, occurrences: Object.freeze([...n]) }) : absent;
  } }), record(e, n, r, i) {
    let a = Object.freeze({ spelling: n, index: r, negated: i }), o = t.get(e);
    o ? o.push(a) : t.set(e, [a]);
  } };
}
function occurrenceValue(e) {
  switch (e.kind) {
    case `value`:
      return e.value;
    case `entry`:
      return [e.key, e.value];
    case `stdin`:
      return `-`;
    case `negated`:
      return false;
    case `increment`:
      return 1;
    case `aggregated`:
      return e.value;
  }
}
function projectOccurrences(e, t) {
  if (e.kind === `count`)
    return projectCount(t);
  if (e.kind === `one`) {
    let e = t[t.length - 1];
    return e === undefined ? undefined : occurrenceValue(e);
  }
  return t.map(occurrenceValue);
}
function projectCount(e) {
  let t;
  for (let n of e)
    t = n.kind === `increment` ? (typeof t == `number` ? t : 0) + 1 : occurrenceValue(n);
  return t;
}
function liftOccurrences(e, t, n) {
  return Array.isArray(t) ? t.map((t) => liftElement(e, t, n)) : [{ kind: `aggregated`, value: t }];
}
function liftElement(e, t, n) {
  if (n && t === `-`)
    return STDIN_OCCURRENCE;
  if (e.kind === `entries`) {
    let e = entryPairOf(t);
    if (e !== undefined)
      return { kind: `entry`, key: e[0], value: e[1] };
  }
  return { kind: `value`, value: t };
}
function entryPairOf(e) {
  if (!Array.isArray(e) || e.length !== 2)
    return;
  let t = e[0], n = e[1];
  return typeof t == `string` ? [t, n] : undefined;
}
function readAggregated(e) {
  let t = e.length === 1 ? e[0] : undefined;
  return t?.kind === `aggregated` ? { value: t.value } : undefined;
}
function entryPairsOf(e) {
  let t = [];
  for (let n of e)
    n.kind === `entry` && t.push([n.key, n.value]);
  return t;
}
function tokenize(e) {
  let t = [], n = false;
  for (let r of e)
    if (n)
      t.push({ kind: `positional`, value: r });
    else if (r === `--`)
      t.push({ kind: `separator` }), n = true;
    else if (r.startsWith(`--`)) {
      let e = r.indexOf(`=`);
      e === -1 ? t.push({ kind: `long-flag`, name: r.slice(2), value: undefined }) : t.push({ kind: `long-flag`, name: r.slice(2, e), value: r.slice(e + 1) });
    } else
      r.startsWith(`-`) && r.length > 1 ? t.push({ kind: `short-flags`, chars: r.slice(1) }) : t.push({ kind: `positional`, value: r });
  return t;
}
function helpFlagMode(e) {
  if (e === `--help=all`)
    return `all`;
  if (e === `--help` || e === `-h`)
    return `short`;
}
function requestedHelpMode(e, t) {
  for (let [n, r] of e.entries()) {
    if (isHyphenOperand(e, n))
      continue;
    if (r === `--`)
      break;
    let i = helpFlagMode(r);
    if (i !== undefined)
      return i;
    if (t !== undefined && r.startsWith(`--help=`)) {
      let e = r.slice(7), n = Object.hasOwn(t, e) ? t[e] : undefined;
      if (n !== undefined)
        return { name: e, group: n };
    }
  }
}
function requestsHelp(e, t) {
  return requestedHelpMode(e, t) !== undefined;
}
function pendingFlagReads(e) {
  return deferredCustomFlags.get(e);
}
function pendingFlagErrors(e) {
  return deferredFlagDiagnostics.get(e);
}
function redactFlagParseError(e) {
  return sensitiveFlagDiagnostics.get(e)?.() ?? e;
}
function flagDiagnostic(e, t) {
  let n = e(t);
  return sensitiveFlagDiagnostics.set(n, () => e(true)), n;
}
function retainFlagError(e, t, n) {
  let r = deferredFlagDiagnostics.get(e);
  if (!(n instanceof ParseError) || !sensitiveFlagDiagnostics.has(n) || r === undefined)
    throw n;
  r.has(t) || r.set(t, n);
}
function kebabToCamel(e) {
  return e.replace(/-+([a-z0-9])/g, (e, t) => t.toUpperCase());
}
function camelToKebab(e) {
  return e.replace(/([a-z0-9])([A-Z])/g, `$1-$2`).toLowerCase();
}
function counterpartSpelling(e) {
  if (e.length < 2)
    return;
  if (e.includes(`-`)) {
    let t = kebabToCamel(e);
    return t === e ? undefined : t;
  }
  let t = camelToKebab(e);
  return t === e ? undefined : t;
}
function negationCounterpart(e) {
  if (!e.negated || e.schema.negation?.alias !== undefined)
    return;
  let t = counterpartSpelling(e.name);
  return t === undefined ? undefined : `no-${t}`;
}
function buildFlagLookup(e, t) {
  let n = /* @__PURE__ */ new Map;
  for (let [t, r] of Object.entries(e)) {
    if (!acceptsArgv(r))
      continue;
    n.set(t, { name: t, schema: r, negated: false, parity: false });
    for (let e of getFlagAliasNames(r, { includeHidden: true }))
      n.set(e, { name: t, schema: r, negated: false, parity: false });
    let e = getFlagNegatedName(t, r);
    e !== undefined && n.set(e, { name: t, schema: r, negated: true, parity: false });
  }
  if (t?.caseParity !== false) {
    let e = [...n];
    for (let [t, r] of e) {
      let e = counterpartSpelling(t);
      e !== undefined && !n.has(e) && n.set(e, { ...r, parity: true });
    }
    for (let [, t] of e) {
      let e = negationCounterpart(t);
      e !== undefined && !n.has(e) && n.set(e, { ...t, parity: true });
    }
  }
  return n;
}
function occurrencesOf(e, t, n) {
  let r = e.get(t);
  if (r !== undefined)
    return r;
  let i = { schema: n, occurrences: [], counted: 0 };
  return e.set(t, i), i;
}
function recordFlagOccurrence(e, t, n, r, i, a) {
  let o = deferredCustomFlags.get(e);
  if (o !== undefined && deferredFlagDiagnostics.get(e)?.size && flagValueSchema(n).codec.name === `custom`) {
    let s = o.get(t);
    o.set(t, (o = true) => {
      if (s?.(false), recordFlagValue(e, t, n, r, i, a), o) {
        let r = occurrencesOf(e, t, n);
        return projectOccurrences(flagCardinality(n), r.occurrences.flatMap((e) => e.items));
      }
    });
  } else
    try {
      recordFlagValue(e, t, n, r, i, a);
    } catch (n) {
      retainFlagError(e, t, n);
    }
}
function recordFlagValue(e, t, n, r, i, a) {
  let o = occurrencesOf(e, t, n);
  if (o.counted += 1, o.counted > 1 && n.duplicates === `error`) {
    let e = o.counted, a = [...o.occurrences.filter((e) => e.policed).map((e) => e.reported), r];
    throw flagDiagnostic((n) => {
      let r = diagnosticValue(n, a);
      return new ParseError(`Flag --${t} may only be specified once`, { code: `DUPLICATE_FLAG`, details: { flag: t, input: i, count: e, ...r.kind === `visible` ? { values: r.value } : {} } });
    }, n.sensitive);
  }
  o.counted > 1 && n.duplicates === `first` || o.occurrences.push({ policed: true, reported: r, items: a() });
}
function recordCountIncrement(e, t, n) {
  occurrencesOf(e, t, n).occurrences.push({ policed: false, reported: undefined, items: [INCREMENT_OCCURRENCE] });
}
function projectFlags(e) {
  let t = {};
  for (let [n, r] of e)
    t[n] = projectOccurrences(flagCardinality(r.schema), r.occurrences.flatMap((e) => e.items));
  return t;
}
function flagExpectsValue(e) {
  return e.kind !== `boolean` && e.kind !== `count`;
}
function consumesSeparateBoolean(e, t) {
  return !e.negated && e.schema.separateValue === true && (t === `true` || t === `false` || t === `1` || t === `0`);
}
function withHyphenOperands(e, t, n, r = false) {
  if (!Object.values(t).some((e) => e.allowHyphenValues))
    return e;
  let i = buildFlagLookup(t, n), a;
  for (let t = 0;t < e.length; t++) {
    let n = e[t];
    if (n === `--`)
      break;
    let o = adjacentArgvValue(e, t);
    if (!n?.startsWith(`-`) || !o?.startsWith(`-`) || o === `--` || o === `-`)
      continue;
    let s = followingValueFlag(n, i, r);
    s?.schema.allowHyphenValues ? (a ??= sliceArgvHead(e, e.length), markHyphenOperand(a, ++t)) : s?.schema.variadic && n.startsWith(`--`) && variadicLongValueCount(e, t, i, false) > 0 && t++;
  }
  return a ?? e;
}
function followingValueFlag(e, t, n = false) {
  if (e.startsWith(`--`))
    return e.includes(`=`) ? undefined : t.get(e.slice(2));
  for (let r = 1;r < e.length; r++) {
    let i = t.get(e.charAt(r));
    if (!i) {
      if (n)
        continue;
      return;
    }
    if (flagExpectsValue(i.schema))
      return r === e.length - 1 ? i : undefined;
  }
}
function separateFlagValue(e, t, n, r) {
  let i = t === e.length ? r : e[t];
  if (i !== undefined && i !== `--`)
    return isPositionalValue(i) || n.allowHyphenValues && !hasArgvBoundary(e, t) ? i : undefined;
}
function isPositionalValue(e) {
  return e === `-` || !e.startsWith(`-`);
}
function acceptsVariadicValue(e, t, n, r) {
  if (e === `--`)
    return false;
  if (isPositionalValue(e))
    return true;
  if (!n)
    return false;
  if (r)
    return true;
  if (helpFlagMode(e) !== undefined)
    return false;
  let i = e.startsWith(`--`) ? e.slice(2).split(`=`, 1)[0] : e.charAt(1);
  return i === undefined || !t.has(i);
}
function variadicLongValueCount(e, t, n, r, i) {
  let a = e[t]?.slice(2), o = a !== undefined && n.get(a)?.schema.allowHyphenValues === true, s = 0;
  for (let a = t + 1;!hasArgvBoundary(e, a); a++) {
    let t = a === e.length ? i : e[a];
    if (t === undefined || !acceptsVariadicValue(t, n, !r && s === 0, o))
      break;
    s++;
  }
  return s;
}
function isStdinSentinel(e, t) {
  return e === `-` && t !== undefined && stdinReadsOnDash(t);
}
function coerceFlagValue(e, t, n, r = `--${e}`) {
  return occurrenceValue(flagTokenOccurrence(e, t, n, r));
}
function flagTokenOccurrence(e, t, n, r) {
  if (isStdinSentinel(t, n.stdin))
    return STDIN_OCCURRENCE;
  let i = flagCardinality(n);
  if (i.kind === `count`)
    return { kind: `value`, value: coerceCountToken(e, t, r, n.sensitive) };
  if (i.kind === `entries`) {
    let [i, a] = coerceEntryToken(e, t, n, r);
    return { kind: `entry`, key: i, value: a };
  }
  return { kind: `value`, value: coerceElementToken(e, t, n, r) };
}
function coerceElementToken(e, t, n, r) {
  let i = decodeValue(flagValueSchema(n), t, `token`);
  if (i.ok)
    return i.value;
  throw flagValueError(e, r, t, i.failure, n.sensitive);
}
function coerceCountToken(e, t, n, r) {
  let i = t.trim() === `` ? NaN : Number(t);
  if (!Number.isInteger(i) || i < 0)
    throw flagDiagnostic((r) => {
      let i = diagnosticValue(r, t);
      return new ParseError(`Invalid count value '${i.text}' for flag ${n}. Use a non-negative integer`, { code: `INVALID_VALUE`, details: { flag: e, input: n, ...i.kind === `visible` ? { value: i.value } : {}, expected: `count` } });
    }, r);
  return i;
}
function coerceEntryToken(e, t, n, r) {
  let i = splitEntryPair(t);
  if (i === undefined)
    throw flagDiagnostic((n) => {
      let i = diagnosticValue(n, t);
      return new ParseError(`Invalid value '${i.text}' for flag ${r}. Use KEY=VALUE`, { code: `INVALID_VALUE`, details: { flag: e, input: r, ...i.kind === `visible` ? { value: i.value } : {}, expected: `key=value` } });
    }, n.sensitive);
  return [i[0], coerceElementToken(e, i[1], n, r)];
}
function valueParseError(e, t, n) {
  let r = diagnosticValue(e.sensitive, t), i = { ...e.details, ...r.kind === `visible` ? { value: r.value } : {} };
  switch (n.kind) {
    case `type`:
      return n.expected === `number` ? new ParseError(`Invalid number value '${r.text}' for ${e.label}`, { code: `INVALID_VALUE`, details: { ...i, expected: `number` } }) : n.expected === `boolean` ? new ParseError(`Invalid boolean value '${r.text}' for ${e.label}. Use true/false or 1/0`, { code: `INVALID_VALUE`, details: { ...i, expected: `boolean` } }) : new ParseError(`Invalid value '${r.text}' for ${e.label}`, { code: `INVALID_VALUE`, details: { ...i, expected: `string` } });
    case `enum`: {
      let t = n.enumValues;
      return t === undefined ? new ParseError(`${e.enumLabel} is misconfigured: no allowed values declared`, { code: `INVALID_SCHEMA`, details: e.enumDetails }) : new ParseError(`Invalid value '${r.text}' for ${e.label}. Allowed: ${t.join(`, `)}`, { code: `INVALID_VALUE`, details: { ...i, allowed: t } });
    }
    case `string-constraint`:
      return new ParseError(`Invalid value '${r.text}' for ${e.label}: ${describeStringConstraintViolation(n.violation)}`, { code: `INVALID_VALUE`, details: { ...i, expected: `string`, ...stringConstraintDetails(n.violation) } });
    case `number-constraint`:
      return new ParseError(`Invalid number value '${r.text}' for ${e.label}: ${describeNumberConstraintViolation(n.violation)}`, { code: `INVALID_VALUE`, details: { ...i, expected: `number`, constraint: n.violation.kind, ...`bound` in n.violation ? { bound: n.violation.bound } : {} } });
    case `thrown`: {
      if (n.error instanceof ParseError)
        return e.sensitive ? new ParseError(n.error.message, { code: n.error.code, exitCode: n.error.exitCode, details: e.details, ...n.error.suggest === undefined ? {} : { suggest: n.error.suggest } }) : n.error;
      let t = n.error instanceof Error ? n.error.message : String(n.error);
      return new ParseError(`Failed to parse ${e.label} value '${r.text}': ${t}`, { code: `INVALID_VALUE`, details: i, ...r.kind === `visible` ? { cause: n.error } : {} });
    }
  }
}
function flagValueError(e, t, n, r, i) {
  return flagDiagnostic((i) => valueParseError({ details: { flag: e, input: t }, label: `flag ${t}`, enumDetails: { flag: e, kind: `enum`, missing: `enumValues` }, enumLabel: `Enum flag --${e}`, sensitive: i }, n, r), i);
}
function argTokenOccurrence(e, t, n) {
  if (isStdinSentinel(t, n.stdin))
    return STDIN_OCCURRENCE;
  if (argCardinality(n).kind === `entries`) {
    let r = splitEntryPair(t);
    if (r === undefined) {
      let r = diagnosticValue(n.sensitive, t);
      throw new ParseError(`Invalid value '${r.text}' for argument <${e}>. Use KEY=VALUE`, { code: `INVALID_VALUE`, details: { arg: e, ...r.kind === `visible` ? { value: r.value } : {}, expected: `key=value` } });
    }
    return { kind: `entry`, key: r[0], value: decodeArgToken(e, r[1], n) };
  }
  return { kind: `value`, value: decodeArgToken(e, t, n) };
}
function decodeArgToken(e, t, n) {
  let r = decodeValue(argValueSchema(n), t, `token`);
  if (r.ok)
    return r.value;
  throw argValueError(e, t, r.failure, n.sensitive);
}
function argValueError(e, t, n, r) {
  return valueParseError({ details: { arg: e }, label: `argument <${e}>`, enumDetails: { arg: e, kind: `enum`, missing: `enumValues` }, enumLabel: `Enum argument <${e}>`, sensitive: r }, t, n);
}
function parse(e, t, n) {
  return parseCommand(e, t, n, /* @__PURE__ */ new Map);
}
function parseForExecution(e, t, n, r) {
  let i = /* @__PURE__ */ new Map;
  e.interactive !== undefined && (deferredFlagDiagnostics.set(i, /* @__PURE__ */ new Map), deferredCustomFlags.set(i, /* @__PURE__ */ new Map));
  let { record: a, context: o } = createOccurrenceRecorder(n);
  return { parsed: parseCommand(e, t, r, i, a), context: o };
}
function parseCommand(e, t, n, r, i) {
  let a = tokenize(t), o = buildFlagLookup(e.flags, n), s = [], c = 0;
  for (;c < a.length; ) {
    let e = a[c];
    if (e === undefined)
      break;
    if (e.kind === `separator`)
      c++;
    else if (e.kind === `positional`)
      s.push(e.value), c++;
    else
      try {
        c = e.kind === `long-flag` ? parseLongFlag(e, t, c, o, r, i) : parseShortFlags(e, t, c, o, r, i);
      } catch (e) {
        if (!(e instanceof ParseError) || !deferredFlagDiagnostics.get(r)?.size)
          throw e;
        c++;
      }
  }
  let l = deferredFlagDiagnostics.get(r), u = l?.size ? {} : mapPositionals(e.args.filter((e) => acceptsArgv(e.schema)), s), d = projectFlags(r);
  l !== undefined && deferredFlagDiagnostics.set(d, l);
  let f = deferredCustomFlags.get(r);
  return f?.size && deferredCustomFlags.set(d, f), { flags: d, args: u };
}
function parseLongFlag(e, t, n, r, i, a) {
  let o = r.get(e.name);
  if (!o) {
    let t = suggestFlag(e.name, r);
    throw new ParseError(`Unknown flag --${e.name}${t ? `. Did you mean --${t}?` : ``}`, { code: `UNKNOWN_FLAG`, details: { flag: e.name, ...t ? { suggestion: t } : {} }, ...t ? { suggest: `--${t}` } : {} });
  }
  let { name: s, schema: c, negated: l } = o, u = `--${e.name}`;
  if (a?.(s, u, n, l), l)
    return e.value === undefined ? (recordFlagOccurrence(i, s, c, false, u, () => [NEGATED_OCCURRENCE]), n + 1) : (retainFlagError(i, s, flagDiagnostic((t) => {
      let n = diagnosticValue(t, e.value);
      return new ParseError(`Flag ${u} does not take a value`, { code: `INVALID_VALUE`, details: { flag: s, input: e.name, ...n.kind === `visible` ? { value: n.value } : {} } });
    }, c.sensitive)), n + 1);
  if (!flagExpectsValue(c)) {
    let r = adjacentArgvValue(t, n), a = e.value === undefined && consumesSeparateBoolean(o, r) ? r : undefined, l = e.value ?? a;
    if (l !== undefined)
      try {
        let e = flagTokenOccurrence(s, l, c, u);
        recordFlagOccurrence(i, s, c, occurrenceValue(e), u, () => [e]);
      } catch (e) {
        retainFlagError(i, s, e);
      }
    else
      c.kind === `count` ? recordCountIncrement(i, s, c) : recordFlagOccurrence(i, s, c, true, u, () => [{ kind: `value`, value: true }]);
    return n + (a === undefined ? 1 : 2);
  }
  if (c.variadic === true) {
    let a = variadicLongValueCount(t, n, r, e.value !== undefined), o = t.slice(n + 1, n + a + 1), l = e.value === undefined ? o : [e.value, ...o];
    if (l.length === 0)
      throw missingValue(s, e.name, c.kind);
    return recordFlagOccurrence(i, s, c, l, u, () => l.flatMap((e) => flagTokenOccurrences(s, c, e, u))), n + 1 + a;
  }
  if (e.value !== undefined) {
    let t = e.value;
    return recordFlagOccurrence(i, s, c, t, u, () => flagTokenOccurrences(s, c, t, u)), n + 1;
  }
  let d = separateFlagValue(t, n + 1, c);
  if (d === undefined)
    throw missingValue(s, e.name, c.kind);
  return recordFlagOccurrence(i, s, c, d, u, () => flagTokenOccurrences(s, c, d, u)), n + 2;
}
function missingValue(e, t, n) {
  return new ParseError(`Flag --${t} requires a value`, { code: `MISSING_VALUE`, details: { flag: e, input: t, kind: n } });
}
function parseShortFlags(e, t, n, r, i, a) {
  let { chars: o } = e, s = n + 1;
  for (let e = 0;e < o.length; e++) {
    let c = o.charAt(e), l = r.get(c);
    if (!l)
      throw new ParseError(`Unknown flag -${c}`, { code: `UNKNOWN_FLAG`, details: { flag: c } });
    let { name: u, schema: d } = l, f = `-${c}`;
    if (a?.(u, f, n, l.negated), !flagExpectsValue(d)) {
      d.kind === `count` ? recordCountIncrement(i, u, d) : recordFlagOccurrence(i, u, d, true, f, () => [{ kind: `value`, value: true }]);
      continue;
    }
    if (e < o.length - 1) {
      let t = o.slice(e + 1);
      recordFlagOccurrence(i, u, d, t, f, () => flagTokenOccurrences(u, d, t, f));
      break;
    }
    let p = separateFlagValue(t, s, d);
    if (p === undefined)
      throw new ParseError(`Flag -${c} requires a value`, { code: `MISSING_VALUE`, details: { flag: u, input: c, kind: d.kind } });
    recordFlagOccurrence(i, u, d, p, f, () => flagTokenOccurrences(u, d, p, f)), s++;
  }
  return s;
}
function flagTokenOccurrences(e, t, n, r = `--${e}`) {
  let i = flagCardinality(t);
  return isCollection(i) ? splitCliToken(i.cliSplit, n, t).map((n) => flagTokenOccurrence(e, n, t, r)) : [flagTokenOccurrence(e, n, t, r)];
}
function splitCliToken(e, t, n) {
  return isStdinSentinel(t, n.stdin) ? [t] : e.format === `delimiter` ? t.split(e.delimiter).filter((e) => e.length > 0) : [t];
}
function cliSplitOf(e) {
  return e.kind === `many` || e.kind === `entries` ? e.cliSplit : WHOLE_TOKEN;
}
function mapPositionals(e, t) {
  let n = {}, r = 0;
  for (let i of e) {
    let e = argCardinality(i.schema), a = cliSplitOf(e);
    if (i.schema.variadic) {
      let o = t.slice(r).flatMap((e) => splitCliToken(a, e, { stdin: i.schema.stdin }).map((e) => argTokenOccurrence(i.name, e, i.schema)));
      n[i.name] = projectOccurrences(e, o), r = t.length;
      break;
    }
    let o = t[r];
    if (o !== undefined) {
      let t = splitCliToken(a, o, { stdin: i.schema.stdin }).map((e) => argTokenOccurrence(i.name, e, i.schema));
      n[i.name] = projectOccurrences(e, t), r++;
    }
  }
  if (r < t.length) {
    let n = t.slice(r);
    throw new ParseError(`Unexpected positional argument${n.length > 1 ? `s` : ``}: ${n.join(`, `)}`, { code: `UNEXPECTED_POSITIONAL`, details: { excess: n, expected: e.length } });
  }
  return n;
}
function suggestFlag(e, t) {
  let n, r = 1 / 0, i = Math.max(2, Math.floor(e.length / 2));
  for (let [a, o] of t) {
    if (a.length < 2 || o.parity || o.negated && o.schema.negation?.hidden === true)
      continue;
    let t = o.schema.aliases.find((e) => e.name === a);
    if (a !== o.name && !o.negated && t?.hidden)
      continue;
    let s = levenshtein$1(e, a);
    s < r && s <= i && (r = s, n = a);
  }
  return n;
}
function levenshtein$1(e, t) {
  if (e === t)
    return 0;
  if (e.length === 0)
    return t.length;
  if (t.length === 0)
    return e.length;
  let n = e.length <= t.length ? e : t, r = e.length <= t.length ? t : e, i = n.length, a = r.length, o = Array.from({ length: i + 1 }, (e, t) => t);
  for (let e = 1;e <= a; e++) {
    let t = o[0] ?? 0;
    o[0] = e;
    for (let a = 1;a <= i; a++) {
      let i = n.charAt(a - 1) === r.charAt(e - 1) ? 0 : 1, s = Math.min((o[a] ?? 0) + 1, (o[a - 1] ?? 0) + 1, t + i);
      t = o[a] ?? 0, o[a] = s;
    }
  }
  return o[i] ?? 0;
}
function collectPropagatedFlags(e) {
  return Object.fromEntries(collectPropagatedFlagEntries(e));
}
function collectPropagatedFlagEntries(e) {
  let t = /* @__PURE__ */ new Map;
  for (let n = 0;n < e.length - 1; n++) {
    let r = e[n];
    if (r !== undefined)
      for (let i of declaredFlagNames(r)) {
        let a = r.flags[i];
        if (a?.propagate) {
          let r = false;
          for (let t = n + 1;t < e.length - 1; t++) {
            let n = e[t];
            if (n !== undefined && Object.hasOwn(n.flags, i)) {
              r = true;
              break;
            }
          }
          r || t.set(i, a);
        }
      }
  }
  let n = e[e.length - 1];
  if (n !== undefined)
    for (let e of Object.keys(n.flags))
      t.delete(e);
  return t;
}
function dispatch(e, t, n = [], r = /* @__PURE__ */ new Map, i) {
  let a = -1;
  for (let t = 0;t < e.length; t++) {
    let n = e[t];
    if (!(n === undefined || isHyphenOperand(e, t))) {
      if (n === `--`) {
        t + 1 < e.length && (a = t + 1);
        break;
      }
      if (n.startsWith(`-`))
        t += followingDispatchValueCount(e, t, n, r);
      else {
        a = t;
        break;
      }
    }
  }
  if (a === -1)
    return { kind: `unknown`, input: ``, candidates: uniqueCommands(t), parentPath: n };
  let o = e[a];
  if (o === undefined)
    return { kind: `unknown`, input: ``, candidates: uniqueCommands(t), parentPath: n };
  let s = t.get(o);
  if (s === undefined)
    return { kind: `unknown`, input: o, candidates: uniqueCommands(t), parentPath: n };
  let c = removeArgvToken(e, a), l = [...n, s.schema];
  if (s.subcommands.size > 0) {
    let e = collectPropagatedFlagEntries(l), t = e.size === 0 ? s.schema.flags : { ...Object.fromEntries(e), ...s.schema.flags }, n = dispatch(c, s.subcommands, l, buildFlagLookup(t, i), i);
    switch (n.kind) {
      case `match`:
        return n;
      case `unknown`:
        return n.input === `` ? s.schema.hasAction ? { kind: `match`, command: s, commandPath: l, remainingArgv: c } : { kind: `needs-subcommand`, command: s, commandPath: l, remainingArgv: c } : s.schema.hasAction ? { kind: `match`, command: s, commandPath: l, remainingArgv: c } : n;
      default:
        return n;
    }
  }
  return { kind: `match`, command: s, commandPath: l, remainingArgv: c };
}
function consumesFollowingToken(e, t, n) {
  let r = followingValueFlag(e, t);
  return r !== undefined && (flagExpectsValue(r.schema) || consumesSeparateBoolean(r, n));
}
function followingDispatchValueCount(e, t, n, r) {
  if (r === undefined)
    return 0;
  if (n.startsWith(`--`)) {
    let i = n.indexOf(`=`), a = n.slice(2, i === -1 ? undefined : i);
    if (r.get(a)?.schema.variadic === true)
      return isHyphenOperand(e, t + 1) ? 1 + variadicLongValueCount(e, t + 1, r, true) : variadicLongValueCount(e, t, r, i !== -1);
  }
  return +!!consumesFollowingToken(n, r, adjacentArgvValue(e, t));
}
function levenshtein(e, t) {
  let n = e.length, r = t.length, i = r + 1, a = new Uint16Array(i), o = new Uint16Array(i);
  for (let e = 0;e <= r; e++)
    a[e] = e;
  for (let i = 1;i <= n; i++) {
    o[0] = i;
    for (let n = 1;n <= r; n++) {
      let r = e.charAt(i - 1) === t.charAt(n - 1) ? 0 : 1, s = a[n] ?? 0, c = o[n - 1] ?? 0, l = a[n - 1] ?? 0;
      o[n] = Math.min(s + 1, c + 1, l + r);
    }
    [a, o] = [o, a];
  }
  return a[r] ?? Math.max(n, r);
}
function findClosestCommand(e, t) {
  let n, r = 4;
  for (let i of t) {
    let t = levenshtein(e, i.schema.name);
    t < r && (r = t, n = i.schema.name);
    for (let t of i.schema.aliases) {
      let a = levenshtein(e, t);
      a < r && (r = a, n = i.schema.name);
    }
  }
  return r <= 3 ? n : undefined;
}
function uniqueCommands(e) {
  let t = /* @__PURE__ */ new Set, n = [];
  for (let r of e.values())
    t.has(r) || (t.add(r), n.push(r));
  return n;
}
function normalizeShell(e) {
  let t = e.split(/[\\/]/), n = (t[t.length - 1] ?? e).replace(/\.(?:exe|cmd|bat)$/i, ``);
  return n === `pwsh` ? `powershell` : SHELLS.includes(n) ? n : undefined;
}
function detectShell(e) {
  let t = e.SHELL, n = t !== undefined && t !== `` ? normalizeShell(t) : undefined;
  if (n !== undefined)
    return n;
  if (e.PSModulePath !== undefined)
    return `powershell`;
}
function readHelpOutputFlags(e, t) {
  let n = [], r = [], i = /* @__PURE__ */ new Set, a = /* @__PURE__ */ new Set, o, s, c = false;
  for (let l = 0;l < e.length; l += 1) {
    hasArgvBoundary(e, l) && (i.add(n.length), a.add(r.length));
    let u = e[l];
    if (u === undefined)
      continue;
    if (u === `--`) {
      n.push(...e.slice(l)), r.push(...e.slice(l));
      break;
    }
    let d = u.indexOf(`=`), f = u.startsWith(`--`) ? u.slice(2, d < 0 ? undefined : d) : ``, p = d < 0 ? adjacentArgvValue(e, l) : u.slice(d + 1);
    isHyphenOperand(e, l) || f.length === 0 || f !== t.color && f !== t.hyperlinks || p !== `always` && p !== `never` && p !== `auto` ? (pushArgvToken(n, e, l, u), pushArgvToken(r, e, l, u)) : (f === t.color && (o = p), f === t.hyperlinks && (s = p), n.push(`--${f}=${p}`), a.add(r.length), d < 0 && (l += 1, c = true));
  }
  return hasArgvBoundary(e, e.length) && (i.add(n.length), a.add(r.length)), markArgvBoundaries(n, i), markArgvBoundaries(r, a), { argv: c ? n : e, fallbackArgv: r, color: o, hyperlinks: s };
}
function spellingIndex(e) {
  let t = /* @__PURE__ */ new Map;
  for (let n of ROOT_OUTPUT_NAMES)
    for (let r of BUILTIN_SPECS[n][e])
      t.set(r, n);
  return t;
}
function coerceRootValue(e, t, n) {
  try {
    return rootBooleanSchema ??= flag.boolean().schema, { kind: `flag`, name: e, selection: coerceFlagValue(e, n, rootBooleanSchema, t) === true ? `on` : `off` };
  } catch (t) {
    if (t instanceof ParseError)
      return { kind: `invalid`, name: e, error: t };
    throw t;
  }
}
function ownedName(e, t, n) {
  let r = e.get(t);
  if (r !== undefined && builtinEnabled(n, r))
    return r;
}
function matchRootToken(e, t) {
  let n = ownedName(ROOT_SHORT_SPELLINGS, e, t);
  if (n !== undefined)
    return { kind: `flag`, name: n, selection: `on` };
  let r = ownedName(ROOT_LONG_SPELLINGS, e, t);
  if (r !== undefined)
    return { kind: `flag`, name: r, selection: `on` };
  let i = e.indexOf(`=`);
  if (i === -1)
    return { kind: `unrelated` };
  let a = e.slice(0, i), o = ownedName(ROOT_LONG_SPELLINGS, a, t);
  return o === undefined ? { kind: `unrelated` } : coerceRootValue(o, a, e.slice(i + 1));
}
function readRootOutputFlags(e, t) {
  let n = e.indexOf(`--`), r = n === -1 ? e : e.slice(0, n), i = { json: `absent`, quiet: `absent` }, a = [], o = /* @__PURE__ */ new Set, s = /* @__PURE__ */ new Map, c = false;
  for (let [n, l] of r.entries()) {
    if (hasArgvBoundary(e, n) && o.add(a.length), isHyphenOperand(e, n)) {
      pushArgvToken(a, e, n, l);
      continue;
    }
    let r = matchRootToken(l, t);
    r.kind === `unrelated` ? pushArgvToken(a, e, n, l) : (c = true, o.add(a.length), r.kind === `invalid` ? (s.delete(r.name), s.set(r.name, r.error)) : (i[r.name] = r.selection, s.delete(r.name)));
  }
  hasArgvBoundary(e, r.length) && o.add(a.length), c && n !== -1 && a.push(...e.slice(n));
  let l = c ? a : e, u = { json: i.json, quiet: i.quiet, argv: l };
  c && markArgvBoundaries(l, o);
  let d = s.values().next().value;
  return d === undefined ? { kind: `ok`, ...u } : { kind: `failed`, ...u, error: d };
}
function resolveRootJsonMode(e, t) {
  return e.json === `absent` ? t === true : e.json === `on`;
}
function resolveRootVerbosity(e, t) {
  return e.quiet === `on` ? `quiet` : e.quiet === `off` ? `normal` : t;
}
function buildMeta(e, t, n) {
  return { name: e.name, bin: t.binName ?? e.name, version: e.version, command: n };
}
function buildRootCommandMap(e) {
  let t = /* @__PURE__ */ new Map, n = (e, n) => {
    let r = t.get(e);
    if (r !== undefined)
      throw new CLIError(`Duplicate root command route '${e}' (${r.schema.name} and ${n.schema.name})`, { code: `DUPLICATE_COMMAND`, suggest: `Ensure root command names and aliases are unique` });
    t.set(e, n);
  };
  for (let t of e) {
    n(t.schema.name, t);
    for (let e of t.schema.aliases)
      n(e, t);
  }
  return t;
}
function mergeCommandSchema(e, t) {
  let n = collectPropagatedFlagEntries(t);
  if (n.size === 0)
    return e.schema;
  let r = { ...Object.fromEntries(n), ...e.schema.flags };
  return { ...e.schema, flags: r, flagDeclarationOrder: flagOrderOverride(r, [...n.keys(), ...declaredFlagNames(e.schema)]) };
}
function buildCommandExecutionPlan(e) {
  return { command: e.command, commandPath: e.commandPath, mergedSchema: mergeCommandSchema(e.command, e.commandPath), argv: e.argv, meta: e.meta, plugins: e.plugins, output: e.output, help: e.help };
}
function scopeHelpToCommandPath(e, t) {
  let n = t.slice(0, -1).map((e) => e.name);
  return n.length === 0 ? e.help : { ...e.help, binName: [e.help.binName ?? e.schema.name, ...n].join(` `) };
}
function buildPlannerMatchOutcome(e, t, n, r) {
  return { kind: `match`, plan: buildCommandExecutionPlan({ command: t, commandPath: n, argv: r, meta: buildMeta(e.schema, e.help, t.schema.name), plugins: e.compiled.plugins, output: e.output, help: scopeHelpToCommandPath(e, n) }) };
}
function canDelegateUnknownRootToDefault(e, t) {
  return t === `` || e.schema.args.some((e) => acceptsArgv(e.schema));
}
function selectsDefaultCommand(e, t) {
  if (e.kind !== `unknown` || e.parentPath.length !== 0)
    return false;
  let { input: n, candidates: r } = e, i = n === `.` || n === `..` || n.includes(`/`) || n.includes(`\\`);
  return canDelegateUnknownRootToDefault(t, n) && (n === `` || i || findClosestCommand(n, r) === undefined);
}
function findUnknownFlagBeforePositional(e, t, n) {
  let r = buildFlagLookup(t, n);
  for (let t = 0;t < e.length; t++) {
    let n = e[t];
    if (n === undefined || n === `--` || n === `-` || !n.startsWith(`-`))
      return;
    if (n.startsWith(`--`)) {
      let i = n.indexOf(`=`), a = n.slice(2, i === -1 ? undefined : i), o = r.get(a);
      if (o === undefined)
        return i === -1 ? n : `--${a}`;
      o.schema.variadic === true ? t += variadicLongValueCount(e, t, r, i !== -1) : i === -1 && (flagExpectsValue(o.schema) || consumesSeparateBoolean(o, adjacentArgvValue(e, t))) && t++;
      continue;
    }
    let i = n.slice(1);
    for (let e = 0;e < i.length; e++) {
      let n = i.charAt(e), a = r.get(n);
      if (a === undefined)
        return `-${n}`;
      if (flagExpectsValue(a.schema)) {
        e === i.length - 1 && t++;
        break;
      }
    }
  }
}
function scanRootHead(e, t, n) {
  for (let r = 0;r < e.length; r++) {
    let i = e[r];
    if (i === undefined || isHyphenOperand(e, r))
      continue;
    let a = n ? helpFlagMode(i) : undefined;
    if (a !== undefined)
      return { helpBeforeCommand: a, firstCommandToken: undefined, commandTokenIndex: -1 };
    if (i === `-` || !i.startsWith(`-`))
      return { helpBeforeCommand: undefined, firstCommandToken: i, commandTokenIndex: r };
    if (i.startsWith(`--`)) {
      r += followingDispatchValueCount(e, r, i, t);
      continue;
    }
    let o = i.slice(1);
    for (let e = 0;e < o.length; e++) {
      let n = t?.get(o.charAt(e));
      if (n !== undefined && flagExpectsValue(n.schema)) {
        e === o.length - 1 && r++;
        break;
      }
    }
  }
  return { helpBeforeCommand: undefined, firstCommandToken: undefined, commandTokenIndex: -1 };
}
function helpHint(e, t) {
  return t ? { suggest: `Run '${e} --help' for available commands` } : {};
}
function planCompletionsFlag(e, t) {
  let n = e.indexOf(`--`), r = n === -1 ? e.length : n;
  for (let n = 0;n < r; n++) {
    let i = e[n];
    if (i === undefined || isHyphenOperand(e, n))
      continue;
    let a;
    if (i === `--completions`) {
      let t = n + 1 < r ? e[n + 1] : undefined;
      a = t !== undefined && !t.startsWith(`-`) ? t : undefined;
    } else if (i.startsWith(`--completions=`))
      a = i.slice(14);
    else
      continue;
    if (a === undefined || a === ``)
      return { kind: `root-completions`, shell: undefined, options: t.options };
    let o = normalizeShell(a);
    return o === undefined || !t.shells.includes(o) ? { kind: `dispatch-error`, error: new ParseError(`Unknown shell '${a}'`, { code: `INVALID_VALUE`, suggest: `Valid shells: ${t.shells.join(`, `)}` }) } : { kind: `root-completions`, shell: o, options: t.options };
  }
}
function rootCommandMap(e, t) {
  let n = e.defaultCommand;
  return buildRootCommandMap(n !== undefined && t.defaultCommandRouted ? [...e.commands, n] : e.commands);
}
function rootArgvHead(e) {
  let t = e.indexOf(`--`);
  return t === -1 ? e : sliceArgvHead(e, t);
}
function hasAdjacentHyphenTokens(e) {
  for (let [t, n] of e.entries()) {
    if (n === `--`)
      return false;
    if (!n.startsWith(`-`))
      continue;
    let r = adjacentArgvValue(e, t);
    if (r?.startsWith(`-`) && r !== `--` && r !== `-`)
      return true;
  }
  return false;
}
function findOperandRoute(e, t, n, r = [], i = 0) {
  if (t.size === 0)
    return;
  let a = /* @__PURE__ */ new Set;
  for (let o = i;o < e.length; o++) {
    let i = t.get(e[o] ?? ``);
    if (i === undefined || a.has(i))
      continue;
    a.add(i);
    let s = [...r, i.schema], c = findOperandRoute(e, i.subcommands, n, s, o + 1) ?? n(i, s);
    if (c !== undefined)
      return c;
  }
}
function invocationArgv(e, t, n, r, i = false) {
  if (!hasAdjacentHyphenTokens(e))
    return e;
  let a = n.flagSettings, o = t.defaultCommand, s = rootCommandMap(t, n), c = o === undefined ? undefined : buildFlagLookup(o.schema.flags, a), l = builtinEnabled(n.builtins, `help`), u = l && !s.has(`help`), d = u ? trackArgvToken(e, `help`) : e, f = (e) => {
    let o = i && n.configSettings !== undefined ? extractConfigFlag(e, n.configSettings.noConfigFlag).filteredArgv : e, d = l && r !== undefined ? helpOutputArgv(o, readHelpOutputFlags(o, r)) : o, f = readRootOutputFlags(d !== o && isPlannedHelp(planInvocation({ schema: n, compiled: t, argv: d, help: { binName: n.name }, output: { jsonMode: false, isTTY: false, verbosity: `normal` } }), n.builtins) ? d : o, n.builtins).argv, p;
    for (;u; ) {
      let e = scanRootHead(rootArgvHead(f), c, false);
      if (e.firstCommandToken !== `help`)
        break;
      p = argvSourceIndex(f, e.commandTokenIndex), f = sliceArgv(f, e.commandTokenIndex + 1);
    }
    return { result: dispatch(f, s, [], c, a), ...p === undefined ? {} : { helpIndex: p } };
  }, p = (e, t) => {
    let n = withHyphenOperands(d, e, a);
    if (n === d)
      return;
    let { result: r, helpIndex: i } = f(n);
    if (!t(r))
      return;
    if (i === undefined)
      return n;
    let o = i + 1, s = sliceArgv(d, o), c = withHyphenOperands(s, e, a);
    if (c === s)
      return;
    let l = sliceArgv(d, 0);
    for (let e = 0;e < c.length; e++)
      isHyphenOperand(c, e) && markHyphenOperand(l, o + e);
    let u = f(l);
    return u.helpIndex === i && t(u.result) ? l : undefined;
  }, m = findOperandRoute(e, s, (e, t) => p(mergeCommandSchema(e, t).flags, (t) => t.kind !== `unknown` && t.command === e));
  if (m !== undefined)
    return m;
  if (o !== undefined) {
    let e = p(o.schema.flags, (e) => selectsDefaultCommand(e, o));
    if (e !== undefined)
      return e;
  }
  let { result: h } = f(d);
  if (h.kind !== `unknown`)
    return e;
  let g = h.parentPath.at(-1);
  if (g === undefined)
    return e;
  let _ = collectPropagatedFlagEntries(h.parentPath);
  return p({ ...Object.fromEntries(_), ...g.flags }, (e) => e.kind === `unknown` && e.parentPath.at(-1) === g) ?? e;
}
function forwardHelpArgv(e) {
  let t = [], n = /* @__PURE__ */ new Set([e.length]);
  for (let [r, i] of e.entries())
    hasArgvBoundary(e, r) && n.add(r), pushArgvToken(t, e, r, i);
  return t.push(`--help`), markArgvBoundaries(t, n), t;
}
function planInvocation(e) {
  let t = builtinEnabled(e.schema.builtins, `help`), n = readRootOutputFlags(e.argv, e.schema.builtins), r = n.argv, i = rootArgvHead(r), a = e.compiled.defaultCommand, o = rootCommandMap(e.compiled, e.schema), s = a === undefined ? undefined : buildFlagLookup(a.schema.flags, e.schema.flagSettings);
  if (e.schema.version !== undefined && (includesBeforeSeparator(e.argv, `--version`) || includesBeforeSeparator(e.argv, `-${e.schema.versionAlias ?? `V`}`)))
    return { kind: `root-version`, version: e.schema.version };
  if (e.schema.completionsFlag !== undefined) {
    let t = planCompletionsFlag(e.argv, e.schema.completionsFlag);
    if (t !== undefined)
      return t;
  }
  let c = scanRootHead(i, s, t);
  if (c.helpBeforeCommand !== undefined)
    return { kind: `root-help`, help: c.helpBeforeCommand === `all` ? { ...e.help, showAdvanced: true } : e.help };
  if (t && c.firstCommandToken === `help` && !o.has(`help`)) {
    let t = sliceArgv(r, c.commandTokenIndex + 1);
    return t.length === 0 ? { kind: `root-help`, help: e.help } : planInvocation({ ...e, argv: forwardHelpArgv(t) });
  }
  let l = dispatch(r, o, [], s, e.schema.flagSettings), u = a !== undefined && selectsDefaultCommand(l, a) ? a : undefined, d = (l.kind === `unknown` ? u : l.command)?.schema.helpTopics;
  if (n.kind === `failed` && !(t && requestsHelp(r, d)))
    return { kind: `dispatch-error`, error: n.error };
  if (u !== undefined)
    return buildPlannerMatchOutcome(e, u, [u.schema], r);
  if (e.compiled.commands.length === 0 && a === undefined)
    return { kind: `dispatch-error`, error: new CLIError(`No commands registered`, { code: `NO_ACTION`, suggest: `Add commands via .command() or .default() before calling .run()` }) };
  if (r.length === 0 && a === undefined)
    return { kind: `root-help`, help: e.help };
  switch (l.kind) {
    case `unknown`: {
      if (a !== undefined && l.parentPath.length === 0) {
        let n = findUnknownFlagBeforePositional(r, a.schema.flags, e.schema.flagSettings);
        if (n !== undefined)
          return { kind: `dispatch-error`, error: new ParseError(`Unknown flag ${n}`, { code: `UNKNOWN_FLAG`, ...helpHint(e.schema.name, t) }) };
      }
      if (l.input === ``) {
        let n = r.find((e) => e.startsWith(`-`));
        return n === undefined ? { kind: `root-help`, help: e.help } : { kind: `dispatch-error`, error: new ParseError(`Unknown flag ${n}`, { code: `UNKNOWN_FLAG`, ...helpHint(e.schema.name, t) }) };
      }
      let n = findClosestCommand(l.input, l.candidates), i = l.parentPath.length > 0 ? `${e.schema.name} ${l.parentPath.map((e) => e.name).join(` `)}` : e.schema.name;
      return { kind: `dispatch-error`, error: new ParseError(`Unknown command: ${l.input}`, { code: `UNKNOWN_COMMAND`, ...n === undefined ? helpHint(i, t) : { suggest: `Did you mean '${n}'?` } }) };
    }
    case `needs-subcommand`: {
      let n = t ? requestedHelpMode(l.remainingArgv, l.command.schema.helpTopics) : undefined;
      return typeof n == `object` && !e.output.jsonMode ? buildPlannerMatchOutcome(e, l.command, l.commandPath, l.remainingArgv) : { kind: `needs-subcommand`, command: l.command, commandPath: l.commandPath, help: { ...scopeHelpToCommandPath(e, l.commandPath), ...n === `all` ? { showAdvanced: true } : {} } };
    }
    case `match`:
      return buildPlannerMatchOutcome(e, l.command, l.commandPath, l.remainingArgv);
  }
}
function isPlannedHelp(e, t) {
  return e.kind === `root-help` || e.kind === `needs-subcommand` || e.kind === `match` && builtinEnabled(t, `help`) && requestsHelp(e.plan.argv, e.plan.mergedSchema.helpTopics);
}
function helpOutputArgv(e, t) {
  return t.argv !== e && e.some((t, n) => !isHyphenOperand(e, n) && (t === `-h` || t === `help` || t === `--help` || t.startsWith(`--help=`))) ? t.argv : e;
}
function planInvocationWithHelpOutput(e, t) {
  let { argv: n, schema: r } = e, i = t !== undefined && builtinEnabled(r.builtins, `help`) ? readHelpOutputFlags(n, t) : undefined, a = i === undefined ? n : helpOutputArgv(n, i), o = planInvocation({ ...e, argv: a });
  return { plan: a !== n && !isPlannedHelp(o, r.builtins) ? planInvocation(e) : o, helpOutput: i };
}
function resolveRootSurface(e) {
  let t = e.commands.filter((e) => !e.hidden), n = e.defaultCommand, r = n !== undefined && !n.hidden ? n : undefined, i = r === undefined ? t : t.filter((e) => e.name !== r.name);
  return { visibleCommands: t, visibleSubcommands: i, visibleDefaultCommand: r, hasVisibleDefault: r !== undefined, hasVisibleSubcommands: i.length > 0, defaultRouted: r !== undefined && e.defaultCommandRouted === true };
}
function stripAnsi(e) {
  return f(e).replace(CSI, ``);
}
function visibleWidth(e) {
  return stripAnsi(e).length;
}
function osc8(e, t) {
  return emitLink ??= O(false, true).link, emitLink(e, t);
}
function padEnd(e, t) {
  let n = visibleWidth(e);
  return n >= t ? e : e + ` `.repeat(t - n);
}
function splitWord(e, t) {
  let n = [], r = ``, i = 0;
  for (let [a] of e.matchAll(ESCAPE_OR_CHARACTER)) {
    let e = a.startsWith(`\x1B`) && a.length > 1 ? 0 : a.length;
    i > 0 && i + e > t && (n.push(r), r = ``, i = 0), r += a, i += e;
  }
  return n.push(r), n;
}
function wrapText(e, t, n, r = false) {
  if (visibleWidth(e) + n <= t)
    return e;
  let i = t - n;
  if (i <= 0)
    return e;
  let a = e.split(` `), o = r ? a.flatMap((e) => visibleWidth(e) > i ? splitWord(e, i) : [e]) : a, s = [], c = ``, l = 0;
  for (let e of o) {
    let t = visibleWidth(e);
    c.length === 0 ? (c = e, l = t) : l + 1 + t <= i ? (c += ` ${e}`, l += 1 + t) : (s.push(c), c = e, l = t);
  }
  c.length > 0 && s.push(c);
  let u = ` `.repeat(n);
  return s.map((e, t) => t === 0 ? e : `${u}${e}`).join(`
`);
}
function defaultHelpTheme(e) {
  return { sectionTitle: (t) => e.bold(e.underline(t)), usageBin: e.bold, flag: e.cyan, placeholder: e.dim, command: e.cyan, arg: e.cyan, defaultValue: e.dim, annotation: e.dim, deprecated: e.yellow, headerName: e.bold, headerVersion: e.dim, examplePrompt: e.dim };
}
function resolveHelpTheme(e, t) {
  let n = e ?? O(false);
  return n.bold(`x`) === `x` || t === undefined ? defaultHelpTheme(n) : { ...defaultHelpTheme(n), ...t(n) };
}
function extendHelpTheme(e, t, n) {
  let r = t ?? O(false);
  return r.bold(`x`) !== `x` && n !== undefined ? { ...e, ...n(r) } : e;
}
function resolveHelpDescription(e, t) {
  return typeof e == `function` ? e(t) : e;
}
function resolvePlainHelpDescription(e) {
  return stripAnsi(resolveHelpDescription(e, defaultHelpTheme(O(false))));
}
function stripTrailing(e, t) {
  let n = e.length;
  for (;n > 0 && t.includes(e.charCodeAt(n - 1)); )
    --n;
  return n === e.length ? e : e.slice(0, n);
}
function stripGitSuffix(e) {
  return e.endsWith(`.git`) ? e.slice(0, -4) : e;
}
function packageRepositoryUrl(e, t) {
  let n = resolveRepositoryUrl(e);
  if (n === undefined && t?.require === true)
    throw new CLIError(e.repository === undefined ? `manifest has no 'repository' field` : `manifest 'repository' is not a recognisable locator: ${JSON.stringify(e.repository)}`, { code: `INVALID_REPOSITORY`, suggest: `Set 'repository' to a supported locator (e.g. 'github:user/repo' or 'git+https://github.com/user/repo.git'), or drop { require: true } and handle undefined` });
  return n;
}
function resolveRepositoryUrl(e) {
  let t = typeof e.repository == `string` ? e.repository : e.repository?.url;
  if (t === undefined)
    return;
  let n = t.trim();
  if (n.length === 0)
    return;
  let r = /^(github|gitlab|bitbucket):([^/]+\/[^/]+)$/.exec(n);
  if (r !== null && r[1] !== undefined && r[2] !== undefined) {
    let e = SHORTHAND_HOSTS[r[1]];
    if (e !== undefined)
      return `${e}/${stripGitSuffix(r[2])}`;
  }
  if (/^[\w.-]+\/[\w.-]+$/.test(n))
    return `https://github.com/${stripGitSuffix(n)}`;
  n.startsWith(`git+`) && (n = n.slice(4));
  let i = /^git@([^:/]+):(.+)$/.exec(n);
  if (i !== null && i[1] !== undefined && i[2] !== undefined)
    return `https://${i[1]}/${stripGitSuffix(stripTrailing(i[2], [47]))}`;
  if (/^(?:https?|git|ssh):\/\//.test(n))
    try {
      let e = new URL(n), t = stripGitSuffix(stripTrailing(e.pathname, [47]));
      return `https://${e.hostname}${t}`;
    } catch {
      return;
    }
}
function resolvePromptConfig(e, t) {
  if (e.kind === `confirm` || e.kind === `input` || e.kind === `password`)
    return e;
  let n = e.choices ?? t?.map((e) => ({ value: e })) ?? [];
  if (n.length === 0)
    throw Error(`Prompt config (${e.kind}) requires choices but none were provided and no enum values are available`);
  let r = n;
  return e.kind === `select` ? { ...e, choices: r } : { ...e, choices: r, ...e.min === undefined ? {} : { min: e.min }, ...e.max === undefined ? {} : { max: e.max } };
}
async function prepareTextAnswer(e, t) {
  let n = e.kind === `input` && e.trim !== false ? t.trim() : t;
  if (n === ``) {
    if (e.kind === `input` && e.default !== undefined)
      return { ok: true, value: e.default };
    if ((e.empty ?? (e.kind === `password` ? `retry` : `skip`)) === `retry`)
      return { ok: false, message: `Please enter a value.`, reason: `empty` };
    if (e.kind === `input` && (e.empty ?? `skip`) === `skip`)
      return { ok: true, value: n };
  }
  let r = await e.validate?.(n);
  return r === undefined || r === true ? { ok: true, value: n } : { ok: false, message: r, reason: `validation` };
}
function formatDisplayValue(e) {
  if (e == null)
    return ``;
  if (typeof e == `string` || typeof e == `number` || typeof e == `boolean` || typeof e == `bigint` || typeof e == `symbol`)
    return String(e);
  if (e instanceof Date)
    return Number.isNaN(e.getTime()) ? `Invalid Date` : e.toISOString();
  if (typeof e == `function`)
    return e.name.length > 0 ? `[Function: ${e.name}]` : `[Function]`;
  try {
    return JSON.stringify(e) ?? `[unserializable]`;
  } catch {
    return `[unserializable]`;
  }
}
function formatProgramHeader(e, t, n) {
  let r = t ? e.helpLinks : undefined, i = n.headerName(e.name), a = r?.name === undefined ? i : osc8(r.name, i);
  if (e.version === undefined)
    return a;
  let o = n.headerVersion(`v${e.version}`);
  return `${a} ${r?.version === undefined ? o : osc8(r.version, o)}`;
}
function resolveOptions$1(e) {
  let t = resolveHelpTheme(e?.colors, e?.theme);
  return { width: e?.width ?? 80, binName: e?.binName, version: e?.version, flagOrder: e?.flagOrder ?? `alphabetical`, sortFlags: e?.sortFlags, groupOrder: e?.groupOrder ?? [], showAdvanced: e?.showAdvanced ?? false, flagSpelling: e?.flagSpelling ?? `declared`, caseParity: e?.caseParity ?? true, isDefaultHelp: e?.isDefaultHelp ?? false, envPrefix: e?.envPrefix, theme: t, descriptionTheme: extendHelpTheme(t, e?.colors, e?.descriptionTheme) };
}
function formatDeprecated(e) {
  return typeof e == `string` ? `[deprecated: ${e}]` : `[deprecated]`;
}
function formatHelpDefaultValue(e) {
  return e === undefined ? `undefined` : e === null ? `null` : formatDisplayValue(e);
}
function formatDefaultAnnotation(e, t, n) {
  if (e.defaultDescription !== false) {
    if (typeof e.defaultDescription == `string`)
      return t.defaultValue(`(default: ${e.defaultDescription})`);
    if (!(e.sensitive || n) && (e.presence === `defaulted` || e.defaultValue !== undefined))
      return t.defaultValue(`(default: ${formatHelpDefaultValue(e.defaultValue)})`);
  }
}
function spellingCheck(e, t) {
  if (t.flagSpelling === `declared`)
    return;
  let n = buildFlagLookup(e, { caseParity: t.caseParity });
  return (e, t, r) => {
    let i = n.get(e);
    return i?.name === t && i.negated === r;
  };
}
function kebabSpelling(e) {
  if (e.includes(`-`))
    return;
  let t = camelToKebab(e);
  return t.includes(`-`) ? t : undefined;
}
function formatFlagLeft(e, t, n, r) {
  let { theme: i } = n, a = getFlagAliasNames(t, { kind: `short` }), o = getFlagAliasNames(t, { kind: `long` }), s = (t, n) => {
    let i = r === undefined ? undefined : kebabSpelling(t);
    return i !== undefined && r?.(i, e, n) === true ? i : t;
  }, c = t.negation !== undefined && !t.negation.hidden ? t.negation : undefined, l = c !== undefined && c.alias === undefined, u = s(e, false), d = l && u !== e && r?.(`no-${u}`, e, true) !== true ? e : u, f = [...a.map((e) => `-${e}`), l ? `--[no-]${d}` : `--${d}`, ...o.map((e) => `--${s(e, false)}`), ...c?.alias === undefined ? [] : [`--${s(c.alias, true)}`]], p = i.flag(f.join(`, `));
  if (t.kind === `boolean` && t.separateValue !== true || t.kind === `count`)
    return { left: p };
  let m = formatValueHint(t), h = `${p} ${i.placeholder(m)}`, g = t.kind === `array` ? t.elementSchema : t, _ = g?.kind === `enum` && g.valueHint === undefined ? g.enumValues : undefined;
  if (t.valueHint !== undefined || _ === undefined || visibleWidth(h) + 2 <= n.width * 2 / 3)
    return { left: h };
  let v = t.kind === `array` ? `<value>...` : `<value>`;
  return { left: `${p} ${i.placeholder(v)}`, choices: _.map((e) => i.arg(e)) };
}
function formatValueHint(e) {
  if (e.valueHint !== undefined)
    return `<${e.valueHint}>`;
  switch (e.kind) {
    case `string`:
      return `<string>`;
    case `number`:
      return `<number>`;
    case `enum`:
      return `<${(e.enumValues ?? []).join(`|`)}>`;
    case `array`:
      return `<${e.elementSchema === undefined ? `value` : formatValueHint(e.elementSchema).slice(1, -1)}>...`;
    case `boolean`:
      return e.separateValue === true ? `[boolean]` : ``;
    case `count`:
      return ``;
    case `custom`:
      return `<value>`;
    case `keyValue`:
      return `<key=value>`;
  }
}
function formatStdinAnnotation(e) {
  switch (e.when) {
    case `dash`:
      return `[stdin: '-']`;
    case `missing`:
      return `[stdin: when omitted]`;
    case `dash-or-missing`:
      return `[stdin]`;
  }
}
function formatEnvAnnotation(e, t) {
  if (e.envVar !== undefined)
    return `[env: ${effectiveEnvName(e.envVar, t, e.envAbsolute)}]`;
  if (e.envIndexed !== undefined)
    return `[env: ${formatIndexedEnvBinding(effectiveIndexedEnvBinding(e.envIndexed, t, e.envAbsolute))}]`;
}
function formatFlagDescription(e, t, n, r) {
  let i = [];
  e.description !== undefined && i.push(resolveHelpDescription(e.description, n).replace(/[^\S\r\n]*\r?\n\s*/gu, ` `)), e.deprecated !== undefined && i.push(t.deprecated(formatDeprecated(e.deprecated))), e.stdin !== undefined && i.push(t.annotation(formatStdinAnnotation(e.stdin)));
  let a = formatEnvAnnotation(e, r);
  if (a !== undefined && i.push(t.annotation(a)), e.configPath !== undefined && i.push(t.annotation(`[config: ${e.configPath}]`)), e.prompt !== undefined && i.push(t.annotation(`[prompt]`)), e.presence === `required` && e.defaultValue === undefined)
    i.push(t.annotation(`[required]`));
  else {
    let n = formatDefaultAnnotation(e, t, e.kind === `boolean` || e.kind === `count`);
    n !== undefined && i.push(n);
  }
  return i.join(` `);
}
function defaultFlagOrder(e, t, n) {
  let r = n[e], i = n[t];
  if (r === undefined || i === undefined)
    return 0;
  let a = getFlagAliasNames(r, { kind: `short` }).length > 0, o = getFlagAliasNames(i, { kind: `short` }).length > 0;
  return a && !o ? -1 : !a && o ? 1 : e.localeCompare(t);
}
function orderFlagNames(e, t, n) {
  return n.sortFlags === undefined ? n.flagOrder === `declaration` ? e : [...e].sort((e, n) => defaultFlagOrder(e, n, t)) : [...e].sort(n.sortFlags);
}
function showsFlag(e, t) {
  return acceptsArgv(e) && (t.showAdvanced || !e.advanced);
}
function buildFlagEntries(e, t, n, r) {
  let i = [];
  for (let a of orderFlagNames(e, t, n)) {
    let e = t[a];
    e !== undefined && showsFlag(e, n) && i.push({ ...formatFlagLeft(a, e, n, r), description: formatFlagDescription(e, n.theme, n.descriptionTheme, n.envPrefix) });
  }
  return i;
}
function groupEntries(e, t, n) {
  let r = /* @__PURE__ */ new Map;
  for (let n of e) {
    let e = t(n), i = r.get(e);
    i === undefined ? r.set(e, [n]) : i.push(n);
  }
  let i = /* @__PURE__ */ new Map;
  for (let e of [...n, ...r.keys()]) {
    if (e === undefined)
      continue;
    let t = r.get(e);
    t !== undefined && i.set(e, t);
  }
  let a = r.get(undefined);
  return a !== undefined && i.set(undefined, a), i;
}
function formatArgUsage(e, t = 1 / 0) {
  let { name: n, schema: r } = e, i = r.kind === `enum` && r.enumValues !== undefined ? r.enumValues.join(`|`) : n, a = r.variadic ? `...` : ``;
  return visibleWidth(i) + 2 + a.length > t && (i = n), r.presence === `required` && r.defaultValue === undefined ? `<${i}>${a}` : `[${i}]${a}`;
}
function formatArgDescription(e, t, n, r) {
  let i = [];
  e.description !== undefined && i.push(resolveHelpDescription(e.description, n)), e.deprecated !== undefined && i.push(t.deprecated(formatDeprecated(e.deprecated))), e.stdin !== undefined && i.push(t.annotation(formatStdinAnnotation(e.stdin)));
  let a = formatEnvAnnotation(e, r);
  a !== undefined && i.push(t.annotation(a)), e.configPath !== undefined && i.push(t.annotation(`[config: ${e.configPath}]`)), e.prompt !== undefined && i.push(t.annotation(`[prompt]`));
  let o = formatDefaultAnnotation(e, t, false);
  return o !== undefined && i.push(o), i.join(` `);
}
function formatHelpSections(e, t) {
  let n = resolveOptions$1(t), r = [];
  if (t?.programHeader !== undefined && t.isDefaultHelp !== true && r.push(formatProgramHeader(t.programHeader, t.hyperlinks === true, n.theme)), r.push(formatUsageLine(e, n)), e.description !== undefined && r.push(e.description), e.details !== undefined) {
    let t = resolveHelpDescription(e.details, n.descriptionTheme);
    r.push(t.split(/\r?\n/).map((e) => wrapText(e, n.width, 0)).join(`
`));
  }
  let i = e.commands.filter((e) => !e.hidden);
  i.length > 0 && r.push(formatCommandsSection(i, n));
  let a = e.args.filter((e) => acceptsArgv(e.schema));
  for (let [e, t] of groupEntries(a, (e) => e.schema.group, n.groupOrder)) {
    let i = e === undefined ? `Arguments:` : `${e} arguments:`;
    r.push(formatArgsSection(i, t, n));
  }
  r.push(...formatFlagSections(e, n));
  let o = e.constraints?.filter((t) => t.inputs.every((t) => t.kind === `arg` || n.showAdvanced || !e.flags[t.name]?.advanced));
  if (o?.length && r.push([n.theme.sectionTitle(`Constraints:`), ...o.map((e) => `  ${wrapText(describeConstraint(e), n.width, 2)}`)].join(`
`)), e.examples.length > 0) {
    let t = { name: n.binName ?? e.name, version: n.version };
    r.push(formatExamplesSection(e.examples, n.theme, t));
  }
  return r;
}
function formatHelp(e, t) {
  return `${formatHelpSections(e, t).join(`

`)}
`;
}
function formatHelpTopic(e, t, n) {
  let r = resolveOptions$1({ ...n, showAdvanced: true }), [i] = formatFlagSections(e, r, t);
  return i === undefined || n?.programHeader === undefined ? i : `${formatProgramHeader(n.programHeader, n.hyperlinks === true, r.theme)}

${i}`;
}
function formatUsageLine(e, t) {
  let { theme: n } = t, r = [n.sectionTitle(`Usage:`)], i = t.binName === undefined ? e.name : t.isDefaultHelp ? t.binName : `${t.binName} ${e.name}`;
  r.push(n.usageBin(i)), e.commands.length > 0 && r.push(n.placeholder(`<command>`)), Object.values(e.flags).some((e) => showsFlag(e, t)) && r.push(n.placeholder(`[flags]`));
  for (let i of e.args)
    acceptsArgv(i.schema) && r.push(n.arg(formatArgUsage(i, t.width - 7)));
  return `${r[0]} ${wrapText(r.slice(1).join(` `), t.width, 7)}`;
}
function formatArgsSection(e, t, n) {
  let { theme: r } = n, i = [r.sectionTitle(e)], a = 0, o = [];
  for (let e of t) {
    let t = formatArgUsage(e, Math.floor(n.width / 2) - 4), i = `  ${r.arg(t)}`, s = formatArgDescription(e.schema, r, n.descriptionTheme, n.envPrefix);
    o.push({ left: i, desc: s, ...t !== formatArgUsage(e) && e.schema.enumValues !== undefined ? { choices: e.schema.enumValues } : {} });
    let c = visibleWidth(i);
    c > a && (a = c);
  }
  let s = a + 2;
  for (let { left: e, desc: t, choices: a } of o) {
    if (t.length === 0)
      i.push(e);
    else if (s >= n.width / 2 || t.split(` `).some((e) => visibleWidth(e) > n.width - s))
      i.push(e, `    ${wrapText(t, n.width, 4)}`);
    else {
      let r = padEnd(e, s), a = wrapText(t, n.width, s);
      i.push(`${r}${a}`);
    }
    a !== undefined && i.push(`    ${wrapText(`Choices: ${a.map((e) => r.arg(e)).join(`, `)}`, n.width, 4)}`);
  }
  return i.join(`
`);
}
function formatFlagSections(e, t, n) {
  let { flags: r } = e, i = declaredFlagNames(e).filter((e) => {
    let i = r[e];
    return i !== undefined && showsFlag(i, t) && (n === undefined || i.group === n);
  });
  if (i.length === 0)
    return [];
  let a = spellingCheck(r, t), o = groupEntries(i, (e) => r[e]?.group, t.groupOrder);
  return Array.from(o, ([e, n]) => formatFlagEntriesBlock(t.theme.sectionTitle(e === undefined ? `Flags:` : `${e} options:`), buildFlagEntries(n, r, t, a), t.width));
}
function formatFlagEntriesBlock(e, t, n) {
  if (t.length === 0)
    return ``;
  let r = [e], i = 0;
  for (let e of t) {
    let t = visibleWidth(e.left) + 2;
    t + 2 < n / 2 && t > i && (i = t);
  }
  let a = i + 2;
  for (let e of t) {
    let t = `  ${wrapText(e.left, n, 2, true)}`;
    if (e.description.length === 0)
      r.push(t);
    else if (visibleWidth(t) > i || e.description.split(` `).some((e) => visibleWidth(e) > n - a))
      r.push(t, `    ${wrapText(e.description, n, 4, true)}`);
    else {
      let i = padEnd(t, a), o = wrapText(e.description, n, a, true);
      r.push(`${i}${o}`);
    }
    e.choices !== undefined && r.push(`    ${wrapText(`Choices: ${e.choices.join(`, `)}`, n, 4, true)}`);
  }
  return r.join(`
`);
}
function formatCommandsSection(e, t) {
  let { theme: n } = t, r = [n.sectionTitle(`Commands:`)], i = 0;
  for (let t of e)
    t.name.length > i && (i = t.name.length);
  let a = 2 + i + 2;
  for (let i of e) {
    let e = `  ${n.command(i.name)}`, o = i.description ?? ``;
    if (o.length === 0)
      r.push(e);
    else {
      let n = padEnd(e, a), i = wrapText(o, t.width, a);
      r.push(`${n}${i}`);
    }
  }
  return r.join(`
`);
}
function highlightExampleCommand(e, t) {
  let n = 0;
  return e.replace(EXAMPLE_TOKEN, (e) => {
    let r = n === 0 ? t.usageBin(e) : e.startsWith(`-`) ? t.flag(e) : e;
    return n += 1, r;
  });
}
function formatExamplesSection(e, t, n) {
  let r = [t.sectionTitle(`Examples:`)], i = t.examplePrompt(`$`);
  for (let a of e) {
    let e = highlightExampleCommand(resolveExampleCommand(a.command, n), t);
    a.description === undefined ? r.push(`  ${i} ${e}`) : (r.push(`  ${a.description}:`), r.push(`    ${i} ${e}`));
  }
  return r.join(`
`);
}
function bindMethods(e) {
  let t = e, n = /* @__PURE__ */ new Set, r = Object.getPrototypeOf(e);
  for (;r !== null && r !== Object.prototype; ) {
    for (let i of Object.getOwnPropertyNames(r)) {
      if (i === `constructor` || n.has(i))
        continue;
      n.add(i);
      let a = Object.getOwnPropertyDescriptor(r, i);
      a !== undefined && typeof a.value == `function` && Object.defineProperty(t, i, { value: a.value.bind(e), writable: true, enumerable: false, configurable: true });
    }
    r = Object.getPrototypeOf(r);
  }
}
function writeLine(e, t) {
  e(`${t}
`);
}
function resolveOutputPolicy(e) {
  return { jsonMode: e.jsonMode, isTTY: e.isTTY, verbosity: e.verbosity };
}
function resolveTextStream(e) {
  return e.jsonMode ? `stderr` : `stdout`;
}
function shouldEmitInfo(e) {
  return e.verbosity !== `quiet`;
}
function resolveTableFormat(e, t) {
  switch (t?.format) {
    case `json`:
      return `json`;
    case `text`:
      return `text`;
    case `auto`:
    case undefined:
      return e.jsonMode ? `json` : `text`;
  }
}
function resolveTableTextStream(e, t) {
  return t?.format === `text` && `stream` in t && t.stream !== undefined ? t.stream : resolveTextStream(e);
}
function resolveActivityRenderMode(e, t) {
  return e.jsonMode || e.verbosity === `quiet` ? `noop` : e.isTTY ? `tty` : t === `static` ? `static` : `noop`;
}
function resolveSpinnerPolicy(e, t) {
  let n = resolveActivityRenderMode(e, t);
  return { mode: n, stream: `stderr`, cleanup: n === `noop` ? `none` : `stop` };
}
function resolveProgressPolicy(e, t) {
  let n = resolveActivityRenderMode(e, t);
  return { mode: n, stream: `stderr`, cleanup: n === `noop` ? `none` : `done` };
}
function colorJson(e, t) {
  let n = [], r = 0, i = 0;
  for (;i < e.length; ) {
    let a = i, o = e.charAt(i), s;
    if (o === `"`) {
      for (i++;i < e.length && e[i] !== `"`; )
        i += e[i] === `\\` ? 2 : 1;
      if (i >= e.length)
        break;
      i++;
      let n = i;
      for (;e.charCodeAt(n) <= 32; )
        n++;
      s = e[n] === `:` ? t.cyan : t.green;
    } else if (o === `-` || o >= `0` && o <= `9`) {
      for (i++;i < e.length && `0123456789.eE+-`.includes(e.charAt(i)); )
        i++;
      s = t.yellow;
    } else if (o === `t` || o === `f` || o === `n`)
      i += o === `f` ? 5 : 4, s = t.magenta;
    else {
      i++;
      continue;
    }
    n.push(e.slice(r, a), s(e.slice(a, i))), r = i;
  }
  return n.push(e.slice(r)), n.join(``);
}
function resolveWriterForStream(e, t) {
  return t === `stderr` ? e.stderr : e.stdout;
}
function createSpinnerHandleFromPolicy(e, t, n, r, i) {
  if (e.mode === `noop`)
    return { handle: noopSpinnerHandle, cleanup: undefined };
  if (e.mode === `tty`) {
    let e = new TTYSpinnerHandle(t, n, r, i);
    return { handle: e, cleanup: () => e.stop() };
  }
  let a = new StaticSpinnerHandle(t, n, r);
  return { handle: a, cleanup: () => a.stop() };
}
function createProgressHandleFromPolicy(e, t, n, r, i) {
  if (e.mode === `noop`)
    return { handle: noopProgressHandle, cleanup: undefined };
  if (e.mode === `tty`) {
    let e = new TTYProgressHandle(t, n, r, i);
    return { handle: e, cleanup: () => e.done() };
  }
  let a = new StaticProgressHandle(t.label, n, r);
  return { handle: a, cleanup: () => a.done() };
}
function validateExitCode(e) {
  if (!Number.isInteger(e) || e < 0 || e > 255)
    throw RangeError(`Exit code must be an integer from 0 to 255`);
  return e;
}
function setRequestedExitCode(e, t) {
  requestedExitCodes.set(e, validateExitCode(t));
}
function getRequestedExitCode(e) {
  return requestedExitCodes.get(e);
}
function clearRequestedExitCode(e) {
  requestedExitCodes.delete(e);
}
function resolveHyperlinkOverride(e, t) {
  if (includesBeforeSeparator(t, `--no-hyperlinks`))
    return false;
  if (includesBeforeSeparator(t, `--hyperlinks`))
    return true;
  if (e.NO_HYPERLINKS)
    return false;
  if (e.FORCE_HYPERLINKS)
    return true;
}
function resolveOptions(e) {
  let t = e?.isTTY ?? false, n = e?.jsonMode ?? false, r = e?.terminalSize === undefined ? undefined : { ...e.terminalSize };
  return { ...e?.getTerminalSize === undefined ? {} : { getTerminalSize: e.getTerminalSize }, ...r === undefined ? {} : { terminalSize: r }, stdout: e?.stdout ?? noopWrite$1, stderr: e?.stderr ?? noopWrite$1, isTTY: t, verbosity: e?.verbosity ?? `normal`, jsonMode: n, color: e?.color ?? (t && !n && he), isHyperlinkSupported: e?.hyperlinks ?? t };
}
function inferColumns(e) {
  let t = e[0];
  return t === undefined ? [] : Object.keys(t).map((e) => ({ key: e }));
}
function isTableColumns(e) {
  return Array.isArray(e);
}
function resolveTableArgs(e, t) {
  return t === undefined ? isTableColumns(e) ? { columns: e, options: t } : { columns: undefined, options: e } : { columns: isTableColumns(e) ? e : undefined, options: t };
}
function cellKeyHolder(e, t) {
  for (let n = e;n !== null; n = Object.getPrototypeOf(n))
    if (Object.hasOwn(n, t))
      return n;
  return null;
}
function cellValue(e, t) {
  let n = cellKeyHolder(e, t);
  return n === null || n === Object.prototype ? undefined : e[t];
}
function projectTableRows(e, t) {
  return e.map((e) => Object.fromEntries(t.map((t) => [t.key, cellValue(e, t.key)])));
}
function resolveTextTableWriter(e, t, n, r) {
  return n === `json` ? e.stdout : resolveWriterForStream(e, resolveTableTextStream(t, r));
}
function cellToString(e) {
  return formatDisplayValue(e);
}
function formatTable(e, t) {
  if (e.length === 0 || t.length === 0)
    return ``;
  let n = t.map((e) => e.header ?? e.key), r = e.map((e) => t.map((t) => cellToString(cellValue(e, t.key)))), i = n.map((e, t) => {
    let n = visibleWidth(e);
    for (let e of r) {
      let r = e[t];
      r !== undefined && (n = Math.max(n, visibleWidth(r)));
    }
    return n;
  });
  return [n.map((e, t) => padEnd(e, i[t] ?? 0)).join(`  `), i.map((e) => `-`.repeat(e)).join(`  `), ...r.map((e) => e.map((e, t) => padEnd(e, i[t] ?? 0)).join(`  `))].join(`
`);
}
function createOutput(e) {
  return new OutputChannel(resolveOptions(e));
}
function createCaptureOutput(e) {
  let t = { stdout: [], stderr: [], activity: [] };
  return [new CaptureOutputChannel(resolveOptions({ ...e, stdout: (e) => t.stdout.push(e), stderr: (e) => t.stderr.push(e) }), t.activity), t];
}
function sensitivityError(e, t) {
  let n = t(e);
  return e || sensitiveDiagnostics.set(n, () => t(true)), n;
}
function redactCoercionError(e) {
  return sensitiveDiagnostics.get(e)?.() ?? e;
}
function sourceLabel(e) {
  switch (e.kind) {
    case `stdin`:
      return `from stdin`;
    case `env`:
      return `from env ${e.envVar}`;
    case `env-indexed`:
      return e.index === undefined ? `from env entries counted by ${e.count}` : `from env entry ${e.index} (${e.envVars.join(`, `)})`;
    case `config`:
      return `from config ${e.configPath}`;
    case `prompt`:
      return `from prompt`;
  }
}
function indexedEnvSubject(e) {
  return e.index === undefined ? `the entries counted by ${e.count}` : e.envVars.join(` and `);
}
function sourceDetails(e) {
  switch (e.kind) {
    case `stdin`:
      return { source: `stdin` };
    case `env`:
      return { source: `env`, envVar: e.envVar };
    case `env-indexed`:
      return { source: `env`, countVar: e.count, ...e.index === undefined ? {} : { index: e.index }, envVars: [...e.envVars] };
    case `config`:
      return { source: `config`, configPath: e.configPath };
    case `prompt`:
      return { source: `prompt` };
  }
}
function suggestBySource(e, t) {
  switch (e.kind) {
    case `stdin`:
      return t.stdin;
    case `env`:
      return t.env(e.envVar);
    case `env-indexed`:
      return t.env(indexedEnvSubject(e));
    case `config`:
      return t.config(e.configPath);
    case `prompt`:
      return t.prompt;
  }
}
function coercionError(e, t, n, r, i, a, o, s) {
  return new ValidationError(`${a(i.text)} ${sourceLabel(t)} for flag --${e}`, { code: n, details: { flag: e, ...sourceDetails(t), ...i.kind === `visible` ? { value: i.value } : {}, expected: r, ...s }, suggest: o });
}
function diagnosticSourceOf(e) {
  switch (e.stage) {
    case `stdin`:
      return { kind: `stdin` };
    case `env`:
      return { kind: `env`, envVar: e.envVar };
    case `config`:
      return { kind: `config`, configPath: e.configPath };
    case `prompt`:
      return { kind: `prompt` };
  }
}
function coerceValue(e, t, n, r) {
  let i = diagnosticSourceOf(t), a = flagCardinality(r);
  if (a.kind === `count`)
    return coerceCount(e, i, n, r.sensitive);
  if (a.kind === `one`) {
    let a = flagValueSchema(r);
    return coerceValueSchema(e, i, trimmedStdinValue(t, n, a), a, r.sensitive);
  }
  return coerceCollection(a, i, t.split, n, (t) => coerceValueSchema(e, i, t, flagValueSchema(r), r.sensitive), (t) => sensitivityError(r.sensitive, (n) => flagCollectionErrors(e, i, n)(t)), (t, n) => sensitivityError(r.sensitive, (r) => flagAggregationErrors(e, r)(t, n)));
}
function trimmedStdinValue(e, t, n) {
  return e.stage !== `stdin` || !e.trim || typeof t != `string` ? t : keepsStdinTerminator(n) ? stripTerminator(t) : t;
}
function coerceCount(e, t, n, r) {
  let i = typeof n == `string` ? n.trim() === `` ? NaN : Number(n) : n;
  return typeof i == `number` && Number.isInteger(i) && i >= 0 ? { ok: true, value: i } : { ok: false, error: sensitivityError(r, (r) => coercionError(e, t, `TYPE_MISMATCH`, `count`, diagnosticValue(r, n), (e) => `Invalid count value '${e}'`, suggestBySource(t, { stdin: `Pipe a non-negative integer to stdin for --${e}`, env: (e) => `Set ${e} to a non-negative integer`, config: (e) => `Set ${e} to a non-negative integer in your config`, prompt: `Enter a non-negative integer for --${e}` }))) };
}
function sourceClause(e) {
  return e.kind === `cli` ? `` : `${sourceLabel(e)} `;
}
function aggregationSourceDetails(e) {
  return e.kind === `cli` ? {} : sourceDetails(e);
}
function duplicateKeyReport(e, t) {
  let n = diagnosticValue(e, t);
  return n.kind === `visible` ? { quoted: `'${n.text}'`, details: { key: n.value }, subject: `'${n.text}'` } : { quoted: `'${n.text}'`, details: {}, subject: `the repeated key` };
}
function coerceCollection(e, t, n, r, i, a, o) {
  if (e.kind === `many`) {
    let e = readManyParts(t, r, n);
    if (!e.ok)
      return { ok: false, error: a(e.fault) };
    let o = [];
    for (let t of e.parts) {
      let e = i(t);
      if (!e.ok)
        return e;
      o.push(e.value);
    }
    return { ok: true, value: o };
  }
  let s = readEntryPairs(r, n);
  if (!s.ok)
    return { ok: false, error: a(s.fault) };
  let c = [];
  for (let [e, t] of s.pairs) {
    let n = i(t);
    if (!n.ok)
      return n;
    c.push([e, n.value]);
  }
  let l = foldEntries(c, e.duplicateKeys);
  return l.ok ? { ok: true, value: l.value } : { ok: false, error: o({ kind: `duplicate-key`, key: l.duplicateKey }, t) };
}
function splitFault(e, t) {
  switch (e.kind) {
    case `json`:
      return { kind: `json`, error: e.error, raw: t };
    case `json-shape`:
      return { kind: `json-shape`, expected: e.expected, raw: t };
    case `pair`:
      return { kind: `pair`, segment: e.raw };
  }
}
function readManyParts(e, t, n) {
  if (Array.isArray(t))
    return { ok: true, parts: t };
  if (typeof t != `string`)
    return { ok: false, fault: { kind: `shape`, expected: `array`, raw: t } };
  let r = splitManyText(n, t);
  return r.ok ? { ok: true, parts: e.kind === `prompt` ? r.parts.map(trimStringPart) : r.parts } : { ok: false, fault: splitFault(r.failure, t) };
}
function readEntryPairs(e, t) {
  if (isPairList(e))
    return { ok: true, pairs: e };
  if (typeof e == `object` && e && !Array.isArray(e))
    return { ok: true, pairs: Object.entries(e) };
  if (typeof e != `string`)
    return { ok: false, fault: { kind: `shape`, expected: `object`, raw: e } };
  let n = splitEntriesText(t, e);
  return n.ok ? { ok: true, pairs: n.parts } : { ok: false, fault: splitFault(n.failure, e) };
}
function isPairList(e) {
  return Array.isArray(e) && e.every((e) => Array.isArray(e) && e.length === 2 && typeof e[0] == `string`);
}
function trimStringPart(e) {
  return typeof e == `string` ? e.trim() : e;
}
function thrownMessage(e) {
  return e instanceof Error ? e.message : String(e);
}
function flagCollectionErrors(e, t, n) {
  return (r) => {
    switch (r.kind) {
      case `shape`: {
        let i = r.expected === `array` ? `values` : `KEY=VALUE pairs`, a = diagnosticValue(n, r.raw);
        return coercionError(e, t, `TYPE_MISMATCH`, r.expected, a, (e) => `Invalid ${r.expected} value '${e}'`, suggestBySource(t, { stdin: `Pipe ${i} to stdin for --${e}`, env: (e) => `Set ${e} to comma-separated ${i}`, config: (e) => `Set ${e} to an ${r.expected} in your config`, prompt: `Provide valid ${i} for --${e}` }));
      }
      case `pair`: {
        let i = diagnosticValue(n, r.segment);
        return new ValidationError(`Invalid key-value pair '${i.text}' ${sourceLabel(t)} for flag --${e}`, { code: `TYPE_MISMATCH`, details: { flag: e, ...sourceDetails(t), ...i.kind === `visible` ? { segment: i.value } : {}, expected: `key=value` }, suggest: suggestBySource(t, { stdin: `Pipe KEY=VALUE pairs to stdin for --${e}`, env: (e) => `Set ${e} to comma-separated KEY=VALUE pairs`, config: (e) => `Set ${e} to an object with string values`, prompt: `Use KEY=VALUE for --${e}` }) });
      }
      case `json`: {
        let i = diagnosticValue(n, r.raw), a = i.kind === `visible` ? thrownMessage(r.error) : undefined;
        return new ValidationError(`Invalid JSON value '${i.text}' ${sourceLabel(t)} for flag --${e}${a === undefined ? `` : `: ${a}`}`, { code: `TYPE_MISMATCH`, details: { flag: e, ...sourceDetails(t), ...i.kind === `visible` ? { value: i.value, cause: thrownMessage(r.error) } : {}, expected: `json` }, suggest: `Provide valid JSON for --${e}` });
      }
      case `json-shape`: {
        let i = diagnosticValue(n, r.raw);
        return new ValidationError(`Invalid JSON value '${i.text}' ${sourceLabel(t)} for flag --${e}, expected an ${r.expected}`, { code: `TYPE_MISMATCH`, details: { flag: e, ...sourceDetails(t), ...i.kind === `visible` ? { value: i.value } : {}, expected: r.expected }, suggest: `Provide a JSON ${r.expected} for --${e}` });
      }
    }
  };
}
function flagAggregationErrors(e, t) {
  return (n, r) => {
    if (n.kind === `dash-without-stdin`)
      return new ValidationError(`No piped stdin for the '-' occurrence of flag --${e}`, { code: `MISSING_STDIN`, details: { flag: e, source: `stdin` }, suggest: `Pipe a value to stdin, or drop the '-' occurrence of --${e}` });
    if (n.kind === `shape`) {
      let i = n.expected === `array` ? `values` : `KEY=VALUE pairs`, a = diagnosticValue(t, n.raw);
      return new ValidationError(`Invalid ${n.expected} value '${a.text}' ${sourceClause(r)}for flag --${e}`, { code: `TYPE_MISMATCH`, details: { flag: e, ...aggregationSourceDetails(r), ...a.kind === `visible` ? { value: a.value } : {}, expected: n.expected }, suggest: `Provide ${i} for --${e}` });
    }
    let i = duplicateKeyReport(t, n.key);
    return new ValidationError(`Duplicate key ${i.quoted} ${sourceClause(r)}for flag --${e}`, { code: `CONSTRAINT_VIOLATED`, details: { flag: e, ...aggregationSourceDetails(r), ...i.details }, suggest: `Set ${i.subject} once for --${e}` });
  };
}
function argCollectionErrors(e, t, n) {
  return (r) => {
    switch (r.kind) {
      case `shape`: {
        let i = diagnosticValue(n, r.raw);
        return new ValidationError(`Invalid ${r.expected} value '${i.text}' ${argSourceLabel(t)} for argument <${e}>`, { code: `TYPE_MISMATCH`, details: { arg: e, ...argSourceDetails(t), ...i.kind === `visible` ? { value: i.value } : {}, expected: r.expected }, suggest: r.expected === `object` ? `Use KEY=VALUE for <${e}>` : `Provide values for <${e}>` });
      }
      case `pair`: {
        let i = diagnosticValue(n, r.segment);
        return new ValidationError(`Invalid key-value pair '${i.text}' ${argSourceLabel(t)} for argument <${e}>`, { code: `TYPE_MISMATCH`, details: { arg: e, ...argSourceDetails(t), ...i.kind === `visible` ? { segment: i.value } : {}, expected: `key=value` }, suggest: `Use KEY=VALUE for <${e}>` });
      }
      case `json`: {
        let i = diagnosticValue(n, r.raw), a = i.kind === `visible` ? thrownMessage(r.error) : undefined;
        return new ValidationError(`Invalid JSON value '${i.text}' ${argSourceLabel(t)} for argument <${e}>${a === undefined ? `` : `: ${a}`}`, { code: `TYPE_MISMATCH`, details: { arg: e, ...argSourceDetails(t), ...i.kind === `visible` ? { value: i.value, cause: thrownMessage(r.error) } : {}, expected: `json` }, suggest: `Provide valid JSON for <${e}>` });
      }
      case `json-shape`: {
        let i = diagnosticValue(n, r.raw);
        return new ValidationError(`Invalid JSON value '${i.text}' ${argSourceLabel(t)} for argument <${e}>, expected an ${r.expected}`, { code: `TYPE_MISMATCH`, details: { arg: e, ...argSourceDetails(t), ...i.kind === `visible` ? { value: i.value } : {}, expected: r.expected }, suggest: `Provide a JSON ${r.expected} for <${e}>` });
      }
    }
  };
}
function argAggregationErrors(e, t) {
  return (n, r) => {
    if (n.kind === `dash-without-stdin`)
      return new ValidationError(`No piped stdin for the '-' occurrence of argument <${e}>`, { code: `MISSING_STDIN`, details: { arg: e, source: `stdin` }, suggest: `Pipe a value to stdin, or drop the '-' from <${e}>` });
    if (n.kind === `shape`) {
      let i = diagnosticValue(t, n.raw);
      return new ValidationError(`Invalid ${n.expected} value '${i.text}' ${sourceClause(r)}for argument <${e}>`, { code: `TYPE_MISMATCH`, details: { arg: e, ...aggregationSourceDetails(r), ...i.kind === `visible` ? { value: i.value } : {}, expected: n.expected }, suggest: `Provide KEY=VALUE pairs for <${e}>` });
    }
    let i = duplicateKeyReport(t, n.key);
    return new ValidationError(`Duplicate key ${i.quoted} ${sourceClause(r)}for argument <${e}>`, { code: `CONSTRAINT_VIOLATED`, details: { arg: e, ...aggregationSourceDetails(r), ...i.details }, suggest: `Set ${i.subject} once for <${e}>` });
  };
}
function coerceValueSchema(e, t, n, r, i) {
  let a = decodeValue(r, n, valueInputOf(t));
  return a.ok ? { ok: true, value: a.value } : { ok: false, error: sensitivityError(i, (r) => valueCoercionError(e, t, n, a.failure, r)) };
}
function valueInputOf(e) {
  return e.kind === `env-indexed` ? `env` : e.kind;
}
function valueCoercionError(e, t, n, r, i) {
  let a = diagnosticValue(i, n);
  switch (r.kind) {
    case `type`:
      return typeCoercionError(e, t, r.expected, a);
    case `enum`: {
      let n = r.enumValues ?? [];
      return new ValidationError(`Invalid value '${a.text}' ${sourceLabel(t)} for flag --${e}. Allowed: ${n.join(`, `)}`, { code: `INVALID_ENUM`, details: { flag: e, ...sourceDetails(t), ...a.kind === `visible` ? { value: a.value } : {}, allowed: n }, suggest: suggestBySource(t, { stdin: `Pipe one of: ${n.join(`, `)}`, env: (e) => `Set ${e} to one of: ${n.join(`, `)}`, config: (e) => `Set ${e} to one of: ${n.join(`, `)}`, prompt: `Select one of: ${n.join(`, `)}` }) });
    }
    case `string-constraint`:
      return new ValidationError(`Invalid value '${a.text}' ${sourceLabel(t)} for flag --${e}: ${describeStringConstraintViolation(r.violation)}`, { code: `CONSTRAINT_VIOLATED`, details: { flag: e, ...sourceDetails(t), ...a.kind === `visible` ? { value: a.value } : {}, expected: `string`, ...stringConstraintDetails(r.violation) }, suggest: suggestBySource(t, { stdin: `Pipe a valid string to stdin for --${e}`, env: (e) => `Set ${e} to a valid string`, config: (e) => `Set ${e} to a valid string in your config`, prompt: `Enter a valid value for --${e}` }) });
    case `number-constraint`:
      return new ValidationError(`Invalid number value '${a.text}' ${sourceLabel(t)} for flag --${e}: ${describeNumberConstraintViolation(r.violation)}`, { code: `CONSTRAINT_VIOLATED`, details: { flag: e, ...sourceDetails(t), ...a.kind === `visible` ? { value: a.value } : {}, expected: `number`, constraint: r.violation.kind, ...`bound` in r.violation ? { bound: r.violation.bound } : {} }, suggest: suggestBySource(t, { stdin: `Pipe a valid number to stdin for --${e}`, env: (e) => `Set ${e} to a valid number`, config: (e) => `Set ${e} to a valid number in your config`, prompt: `Enter a valid number for --${e}` }) });
    case `thrown`: {
      let n = thrownMessage(r.error);
      return new ValidationError(`Failed to parse ${suggestBySource(t, { stdin: `stdin`, env: (e) => `env ${e}`, config: (e) => `config ${e}`, prompt: `prompt` })} for flag --${e} value '${a.text}': ${n}`, { code: `TYPE_MISMATCH`, details: { flag: e, ...sourceDetails(t), ...a.kind === `visible` ? { value: a.value } : {}, expected: `custom` }, suggest: suggestBySource(t, { stdin: `Pipe a valid value to stdin for --${e}`, env: (t) => `Set ${t} to a valid value for --${e}`, config: (t) => `Set ${t} to a valid value for --${e} in your config`, prompt: `Enter a valid value for --${e}` }) });
    }
  }
}
function typeCoercionError(e, t, n, r) {
  return n === `string` ? coercionError(e, t, `TYPE_MISMATCH`, `string`, r, (e) => `Invalid string value '${e}'`, suggestBySource(t, { stdin: `Pipe a valid string to stdin for --${e}`, env: (e) => `Set ${e} to a valid string`, config: (e) => `Set ${e} to a string in your config`, prompt: `Enter a valid string for --${e}` })) : n === `number` ? coercionError(e, t, `TYPE_MISMATCH`, `number`, r, (e) => `Invalid number value '${e}'`, suggestBySource(t, { stdin: `Pipe a valid number to stdin for --${e}`, env: (e) => `Set ${e} to a valid number`, config: (e) => `Set ${e} to a valid number in your config`, prompt: `Enter a valid number for --${e}` })) : coercionError(e, t, `TYPE_MISMATCH`, `boolean`, r, (e) => `Invalid boolean value '${e}'`, suggestBySource(t, { stdin: `Pipe true/false, 1/0, or yes/no to stdin for --${e}`, env: (e) => `Set ${e} to true/false, 1/0, or yes/no`, config: (e) => `Set ${e} to true or false in your config`, prompt: `Answer yes or no for --${e}` }));
}
function argSourceLabel(e) {
  return sourceLabel(e);
}
function argSourceDetails(e) {
  return sourceDetails(e);
}
function buildArgCoercionSuggest(e, t, n) {
  let r = n === `custom` ? `value` : n;
  return suggestBySource(t, { stdin: `Pipe a valid ${r} to stdin for <${e}>`, env: (t) => n === `custom` ? `Set ${t} to a valid value for <${e}>` : `Set ${t} to a valid ${n}`, config: (t) => `Set ${t} to a valid ${r} for <${e}>`, prompt: `Enter a valid ${r} for <${e}>` });
}
function argBooleanSuggest(e, t) {
  return suggestBySource(t, { stdin: `Pipe true/false, 1/0, or yes/no to stdin for <${e}>`, env: (e) => `Set ${e} to true/false, 1/0, or yes/no`, config: (e) => `Set ${e} to true or false in your config`, prompt: `Answer yes or no for <${e}>` });
}
function argValueCoercionError(e, t, n, r, i) {
  let a = `${argSourceLabel(t)} for argument <${e}>`, o = diagnosticValue(i, n);
  switch (r.kind) {
    case `type`:
      return argTypeCoercionError(e, t, r.expected, o);
    case `enum`: {
      let n = r.enumValues ?? [], i = n.join(`, `);
      return new ValidationError(`Invalid value '${o.text}' ${a}. Allowed: ${i}`, { code: `INVALID_ENUM`, details: { arg: e, ...argSourceDetails(t), ...o.kind === `visible` ? { value: o.value } : {}, allowed: n }, suggest: suggestBySource(t, { stdin: `Provide one of: ${i}`, env: (e) => `Set ${e} to one of: ${i}`, config: (e) => `Set ${e} to one of: ${i}`, prompt: `Provide one of: ${i}` }) });
    }
    case `string-constraint`:
      return new ValidationError(`Invalid value '${o.text}' ${a}: ${describeStringConstraintViolation(r.violation)}`, { code: `CONSTRAINT_VIOLATED`, details: { arg: e, ...argSourceDetails(t), ...o.kind === `visible` ? { value: o.value } : {}, expected: `string`, ...stringConstraintDetails(r.violation) }, suggest: buildArgCoercionSuggest(e, t, `string`) });
    case `number-constraint`:
      return new ValidationError(`Invalid number value '${o.text}' ${a}: ${describeNumberConstraintViolation(r.violation)}`, { code: `CONSTRAINT_VIOLATED`, details: { arg: e, ...argSourceDetails(t), ...o.kind === `visible` ? { value: o.value } : {}, expected: `number`, constraint: r.violation.kind, ...`bound` in r.violation ? { bound: r.violation.bound } : {} }, suggest: buildArgCoercionSuggest(e, t, `number`) });
    case `thrown`: {
      let n = thrownMessage(r.error);
      return new ValidationError(`Failed to parse ${suggestBySource(t, { stdin: `stdin`, env: (e) => `env ${e}`, config: (e) => `config ${e}`, prompt: `prompt` })} for argument <${e}> value '${o.text}': ${n}`, { code: `TYPE_MISMATCH`, details: { arg: e, ...argSourceDetails(t), ...o.kind === `visible` ? { value: o.value } : {}, expected: `custom` }, suggest: buildArgCoercionSuggest(e, t, `custom`) });
    }
  }
}
function argTypeCoercionError(e, t, n, r) {
  let i = `${argSourceLabel(t)} for argument <${e}>`, a = { arg: e, ...argSourceDetails(t), ...r.kind === `visible` ? { value: r.value } : {}, expected: n };
  return n === `string` ? new ValidationError(`Invalid string value '${r.text}' ${i}`, { code: `TYPE_MISMATCH`, details: a, suggest: buildArgCoercionSuggest(e, t, `string`) }) : n === `number` ? new ValidationError(`Invalid number value '${r.text}' ${i}`, { code: `TYPE_MISMATCH`, details: a, suggest: buildArgCoercionSuggest(e, t, `number`) }) : new ValidationError(`Invalid boolean value '${r.text}' ${i}`, { code: `TYPE_MISMATCH`, details: a, suggest: argBooleanSuggest(e, t) });
}
function coerceArgValue(e, t, n, r) {
  let i = diagnosticSourceOf(t), a = argCardinality(r);
  return isCollection(a) ? coerceCollection(a, i, t.split, n, (t) => coerceArgElement(e, i, t, r), argCollectionErrors(e, i, r.sensitive), argAggregationErrors(e, r.sensitive)) : coerceArgElement(e, i, trimmedStdinValue(t, n, argValueSchema(r)), r);
}
function coerceArgElement(e, t, n, r) {
  let i = decodeValue(argValueSchema(r), n, valueInputOf(t));
  return i.ok ? { ok: true, value: i.value } : { ok: false, error: argValueCoercionError(e, t, n, i.failure, r.sensitive) };
}
function indexedEnvFaultError(e, t, n) {
  let r = e.kind === `flag` ? `flag --${e.name}` : `argument <${e.name}>`, i = e.kind === `flag` ? { flag: e.name } : { arg: e.name };
  switch (t.kind) {
    case `count`: {
      let e = diagnosticValue(n, t.raw);
      return new ValidationError(`Invalid indexed env count '${e.text}' from env ${t.countVar} for ${r}`, { code: `TYPE_MISMATCH`, details: { ...i, source: `env`, envVar: t.countVar, ...e.kind === `visible` ? { value: e.value } : {}, expected: `count` }, suggest: `Set ${t.countVar} to a non-negative integer without a sign or leading zeros` });
    }
    case `limit`: {
      let e = diagnosticValue(n, t.raw);
      return new ValidationError(`Indexed env count '${e.text}' from env ${t.countVar} for ${r} exceeds the limit of ${t.max}`, { code: `CONSTRAINT_VIOLATED`, details: { ...i, source: `env`, envVar: t.countVar, ...e.kind === `visible` ? { value: e.value } : {}, constraint: `maxCount`, max: t.max }, suggest: `Set ${t.countVar} to at most ${t.max}` });
    }
    case `member`: {
      let e = t.count === 1 ? `entry` : `entries`;
      return new ValidationError(`Env ${t.countVar} declares ${t.count} ${e} for ${r}, but ${t.envVar} is not set`, { code: `CONSTRAINT_VIOLATED`, details: { ...i, source: `env`, envVar: t.envVar, countVar: t.countVar, count: t.count, index: t.index, ...t.field === undefined ? {} : { field: t.field }, constraint: `indexedMember` }, suggest: `Set ${t.envVar}, or set ${t.countVar} to ${t.index}` });
    }
  }
}
function coerceIndexedEntries(e, t, n, r) {
  if (!e)
    return r({ kind: `env-indexed`, count: t.count, index: undefined, envVars: n.entries.flatMap((e) => e.envVars) }, n.entries.map((e) => e.raw));
  let i = [];
  for (let e of n.entries) {
    let n = r(t.fields === undefined ? { kind: `env`, envVar: e.envVars[0] ?? t.count } : { kind: `env-indexed`, count: t.count, index: e.index, envVars: e.envVars }, e.raw);
    if (!n.ok)
      return n;
    i.push(n.value);
  }
  return { ok: true, value: i };
}
function coerceIndexedFlagValue(e, t, n, r) {
  if (n.kind === `fault`)
    return { ok: false, error: sensitivityError(r.sensitive, (t) => indexedEnvFaultError({ kind: `flag`, name: e }, n.fault, t)) };
  let i = flagValueSchema(r);
  return coerceIndexedEntries(flagCardinality(r).kind === `many`, t.indexed, n, (t, n) => coerceValueSchema(e, t, n, i, r.sensitive));
}
function coerceIndexedArgValue(e, t, n, r) {
  return n.kind === `fault` ? { ok: false, error: indexedEnvFaultError({ kind: `arg`, name: e }, n.fault, r.sensitive) } : coerceIndexedEntries(argCardinality(r).kind === `many`, t.indexed, n, (t, n) => coerceArgElement(e, t, n, r));
}
function finishCliFlagValue(e, t, n, r, i) {
  let a = flagCardinality(t);
  return isCollection(a) ? spliceCliCollection(a, n, r, i, (n) => coerceValueSchema(e, { kind: `stdin` }, n, flagValueSchema(t), t.sensitive), (n) => sensitivityError(t.sensitive, (t) => flagCollectionErrors(e, { kind: `stdin` }, t)(n)), (n, r) => sensitivityError(t.sensitive, (t) => flagAggregationErrors(e, t)(n, r))) : { kind: `value`, value: n, viaStdin: false };
}
function finishCliArgValue(e, t, n, r, i) {
  let a = argCardinality(t);
  return isCollection(a) ? spliceCliCollection(a, n, r, i, (n) => coerceArgElement(e, { kind: `stdin` }, n, t), argCollectionErrors(e, { kind: `stdin` }, t.sensitive), argAggregationErrors(e, t.sensitive)) : { kind: `value`, value: n, viaStdin: false };
}
function spliceCliCollection(e, t, n, r, i, a, o) {
  let s = liftOccurrences(e, t, r !== undefined && stdinReadsOnDash(r)), c = readAggregated(s);
  if (c !== undefined)
    return { kind: `value`, value: c.value, viaStdin: false };
  let l = [], u = 0, d = false;
  for (let t of s) {
    if (t.kind !== `stdin`) {
      l.push({ occurrence: t, source: CLI_SOURCE });
      continue;
    }
    if (u += 1, r === undefined || typeof n != `string`)
      continue;
    let o = readStdinOccurrence(e, r.split, n, i, a);
    if (o.kind !== `value`)
      return o;
    d = true;
    for (let e of o.occurrences)
      l.push({ occurrence: e, source: STDIN_SOURCE });
  }
  if (u > 0 && typeof n != `string`)
    return u === s.length ? { kind: `absent` } : { kind: `error`, error: o({ kind: `dash-without-stdin` }, CLI_SOURCE) };
  if (e.kind === `many`)
    return { kind: `value`, value: l.map((e) => occurrenceValue(e.occurrence)), viaStdin: d };
  let f = [];
  for (let e of l) {
    if (e.occurrence.kind !== `entry`)
      return { kind: `error`, error: o({ kind: `shape`, expected: `object`, raw: occurrenceValue(e.occurrence) }, e.source) };
    f.push(e);
  }
  let p = foldEntries(entryPairsOf(f.map((e) => e.occurrence)), e.duplicateKeys);
  return p.ok ? { kind: `value`, value: p.value, viaStdin: d } : { kind: `error`, error: o({ kind: `duplicate-key`, key: p.duplicateKey }, f[p.at]?.source ?? CLI_SOURCE) };
}
function readStdinOccurrence(e, t, n, r, i) {
  let a = { kind: `stdin` };
  if (e.kind === `many`) {
    let e = readManyParts(a, n, t);
    if (!e.ok)
      return { kind: `error`, error: i(e.fault) };
    let o = [];
    for (let t of e.parts) {
      let e = r(t);
      if (!e.ok)
        return { kind: `error`, error: e.error };
      o.push({ kind: `value`, value: e.value });
    }
    return { kind: `value`, occurrences: o };
  }
  let o = readEntryPairs(n, t);
  if (!o.ok)
    return { kind: `error`, error: i(o.fault) };
  let s = [];
  for (let [e, t] of o.pairs) {
    let n = r(t);
    if (!n.ok)
      return { kind: `error`, error: n.error };
    s.push({ kind: `entry`, key: e, value: n.value });
  }
  return { kind: `value`, occurrences: s };
}
function envAccessHint(e, t) {
  let n = Reflect.get(e, ENV_ACCESS_HINT);
  if (typeof n != `function`)
    return;
  let r = n(t);
  return typeof r == `string` ? r : undefined;
}
function isRecord(e) {
  return typeof e == `object` && !!e && !Array.isArray(e);
}
function readStringProperty(e, t) {
  let n = Reflect.get(e, t);
  return typeof n == `string` ? n : undefined;
}
function describeIssueSource(e) {
  switch (readStringProperty(e, `source`)) {
    case `stdin`:
      return { kind: `stdin`, label: `stdin` };
    case `prompt`:
      return { kind: `prompt`, label: `prompt` };
    case `env`: {
      let t = readStringProperty(e, `envVar`);
      if (t !== undefined)
        return { kind: `env`, label: `env ${t}` };
      let n = readStringProperty(e, `countVar`);
      if (n === undefined)
        return;
      let r = Reflect.get(e, `index`);
      return { kind: `env`, label: typeof r == `number` ? `env ${n}[${r}]` : `env ${n}` };
    }
    case `config`: {
      let t = readStringProperty(e, `configPath`);
      return t === undefined ? undefined : { kind: `config`, label: `config ${t}` };
    }
    default:
      return;
  }
}
function summarizeValidationError(e) {
  let t = e.details;
  if (!isRecord(t))
    return { code: e.code, inputKind: `input`, label: `input`, message: e.message };
  let n = readStringProperty(t, `flag`);
  if (n !== undefined) {
    let r = describeIssueSource(t);
    return { code: e.code, inputKind: `flag`, name: n, label: `flag --${n}`, message: e.message, ...r === undefined ? {} : { sourceKind: r.kind, sourceLabel: r.label } };
  }
  let r = readStringProperty(t, `arg`);
  if (r !== undefined) {
    let n = describeIssueSource(t);
    return { code: e.code, inputKind: `arg`, name: r, label: `argument <${r}>`, message: e.message, ...n === undefined ? {} : { sourceKind: n.kind, sourceLabel: n.label } };
  }
  return { code: e.code, inputKind: `input`, label: `input`, message: e.message };
}
function formatAggregateHeadline(e) {
  let t = e.filter((e) => e.inputKind === `flag`).length, n = e.filter((e) => e.inputKind === `arg`).length, r = e.length - t - n, i = [];
  return t > 0 && i.push(`${t} flag${t === 1 ? `` : `s`}`), n > 0 && i.push(`${n} arg${n === 1 ? `` : `s`}`), r > 0 && i.push(`${r} input${r === 1 ? `` : `s`}`), i.length === 0 ? `Multiple validation errors (${e.length})` : `Multiple validation errors (${i.join(`, `)})`;
}
function formatAggregateLine(e) {
  let t = e.sourceLabel === undefined ? `` : ` [${e.sourceLabel}]`;
  return `${e.label}${t}: ${e.message}`;
}
function requiredEnvSuggestion(e, t) {
  let n = `envVar` in e ? e.envVar : e.indexed.count, r = `envVar` in e ? `set ${n}` : `set ${n} and its entries`, i = envAccessHint(t, n);
  return i === undefined ? r : `${r} (${i})`;
}
function isNonEmpty(e) {
  return e.length > 0;
}
function isValidationErrorJson(e) {
  return !(typeof e != `object` || !e || !(`code` in e) || !(`message` in e) || !(`exitCode` in e) || typeof e.code != `string` || typeof e.message != `string` || typeof e.exitCode != `number` || (`suggest` in e) && e.suggest !== undefined && typeof e.suggest != `string` || (`details` in e) && e.details !== undefined && (e.details === null || typeof e.details != `object`));
}
function collectValidationErrors(e) {
  let t = e.details?.errors;
  if (!Array.isArray(t))
    return [e];
  let n = [];
  for (let r of t) {
    if (!isValidationErrorJson(r))
      return [e];
    n.push(new ValidationError(r.message, { code: r.code, exitCode: r.exitCode, ...r.suggest === undefined ? {} : { suggest: r.suggest }, ...r.details === undefined ? {} : { details: r.details } }));
  }
  return n;
}
function throwAggregatedErrors(e) {
  if (e.length === 1)
    throw e[0];
  let t = e.map(summarizeValidationError), n = t.map(formatAggregateLine);
  throw new ValidationError(`${formatAggregateHeadline(t)}:
  - ${n.join(`
  - `)}`, { code: e[0].code, details: { errors: e.map((e) => e.toJSON()), count: e.length, issues: t }, suggest: `Fix the listed validation errors and retry` });
}
function subjectLabel(e) {
  return e.kind === `flag` ? `flag --${e.name}` : `argument <${e.name}>`;
}
function subjectReference(e) {
  return e.kind === `flag` ? `--${e.name}` : `<${e.name}>`;
}
function subjectDetails(e) {
  return e.kind === `flag` ? { flag: e.name } : { arg: e.name };
}
async function validatePathChecks(e, t, n, r, i, a) {
  let o = subjectLabel(e), s = subjectReference(e), c = subjectDetails(e), l = diagnosticValue(a, t), u = { violation: undefined, createSkipped: false }, d = (e, t = false) => ({ violation: e, createSkipped: t }), f;
  try {
    f = await r(t);
  } catch (e) {
    if (l.kind === `redacted`)
      return d(new ValidationError(`Failed to inspect path '${l.text}' for ${o}`, { code: `CONSTRAINT_VIOLATED`, details: { ...c, constraint: `stat` }, suggest: `Provide an accessible path for ${s}` }));
    let t = e instanceof Error ? e.message : String(e);
    return d(new ValidationError(`Failed to inspect path '${l.text}' for ${o}: ${t}`, { code: `CONSTRAINT_VIOLATED`, details: { ...c, value: l.value, constraint: `stat`, cause: t }, suggest: `Provide an accessible path for ${s}`, cause: e }));
  }
  if (f === null) {
    if (n.create && i !== undefined)
      try {
        return await i(t), u;
      } catch (e) {
        if (l.kind === `redacted`)
          return d(new ValidationError(`Failed to create directory '${l.text}' for ${o}`, { code: `CONSTRAINT_VIOLATED`, details: { ...c, constraint: `create` }, suggest: `Provide a creatable or existing directory path for ${s}` }));
        let t = e instanceof Error ? e.message : String(e);
        return d(new ValidationError(`Failed to create directory '${l.text}' for ${o}: ${t}`, { code: `CONSTRAINT_VIOLATED`, details: { ...c, value: l.value, constraint: `create`, cause: t }, suggest: `Provide a creatable or existing directory path for ${s}`, cause: e }));
      }
    let e = n.create;
    return n.mustExist ? d(new ValidationError(`Path '${l.text}' for ${o} does not exist`, { code: `CONSTRAINT_VIOLATED`, details: { ...c, ...l.kind === `visible` ? { value: l.value } : {}, constraint: `mustExist` }, suggest: `Provide an existing path for ${s}` }), e) : { violation: undefined, createSkipped: e };
  }
  return n.type !== undefined && f !== n.type ? d(new ValidationError(`Path '${l.text}' for ${o} is a ${f}, expected a ${n.type}`, { code: `CONSTRAINT_VIOLATED`, details: { ...c, ...l.kind === `visible` ? { value: l.value } : {}, constraint: `pathType`, expected: n.type }, suggest: `Provide a ${n.type} path for ${s}` })) : u;
}
async function checkResolvedPath(e, t, n, r, i, a) {
  let o = pathValuesOf(t);
  if (o.length === 0)
    return;
  if (i.stat === undefined) {
    a.skipped.push({ kind: e.kind, name: e.name, checks: n, missing: `stat` });
    return;
  }
  let s = false;
  for (let t of o) {
    let o = await validatePathChecks(e, t, n, i.stat, i.mkdir, r);
    o.violation !== undefined && a.errors.push(o.violation), s ||= o.createSkipped;
  }
  s && a.skipped.push({ kind: e.kind, name: e.name, checks: n, missing: `mkdir` });
}
function describeSkippedPathCheck(e) {
  let t = subjectLabel(e);
  return e.missing === `stat` ? `${t}: no stat probe was supplied` : `${t}: no mkdir was supplied for create`;
}
function pathChecksSkippedError(e) {
  let t = `Pass stat (and mkdir for create) in run options to exercise the checks, or drop pathChecks: 'strict'`, n = { skipped: e.map((e) => ({ kind: e.kind, name: e.name, missing: e.missing, checks: { mustExist: e.checks.mustExist, ...e.checks.type === undefined ? {} : { type: e.checks.type }, create: e.checks.create } })) };
  if (e.length === 1)
    return new CLIError(`Filesystem checks were skipped for ${describeSkippedPathCheck(e[0])}`, { code: `PATH_CHECK_SKIPPED`, details: n, suggest: t });
  let r = e.map((e) => `  - ${describeSkippedPathCheck(e)}`);
  return new CLIError(`Filesystem checks were skipped for ${e.length} inputs:
${r.join(`
`)}`, { code: `PATH_CHECK_SKIPPED`, details: n, suggest: t });
}
function pathValuesOf(e) {
  return typeof e == `string` ? [e] : Array.isArray(e) ? e.filter((e) => typeof e == `string`) : typeof e == `object` && e ? Object.values(e).filter((e) => typeof e == `string`) : [];
}
function resolveConfigPath(e, t) {
  let n = t.split(`.`), r = e;
  for (let e of n) {
    if (typeof r != `object` || !r || !Object.hasOwn(r, e))
      return;
    r = r[e];
  }
  return r;
}
function readEnv(e, t, n) {
  let r = Object.hasOwn(e, t) ? e[t] : undefined;
  return r === `` && n === `missing` ? undefined : r;
}
function readIndexedEnv(e, t, n) {
  let r = e.count, i = readEnv(t, r, n);
  if (i === undefined)
    return { kind: `absent` };
  if (!CANONICAL_COUNT.test(i))
    return { kind: `fault`, fault: { kind: `count`, countVar: r, raw: i } };
  let a = Number(i);
  if (a > 1e4)
    return { kind: `fault`, fault: { kind: `limit`, countVar: r, raw: i, max: 1e4 } };
  let o = indexedEnvMembers(e), s = [];
  for (let n = 0;n < a; n++) {
    let i = [], c = [];
    for (let [e, s] of o) {
      let o = expandEnvTemplate(s, n), l = readEnv(t, o);
      if (l === undefined)
        return { kind: `fault`, fault: { kind: `member`, countVar: r, count: a, index: n, field: e, envVar: o } };
      i.push(o), c.push([e, l]);
    }
    let l = e.fields === undefined ? c[0]?.[1] ?? `` : Object.fromEntries(c);
    s.push({ index: n, raw: l, envVars: i });
  }
  return { kind: `entries`, countVar: r, entries: s };
}
async function runStages(e, t, n) {
  let r = stdinBindingOf(e);
  for (let i of e) {
    let e = await (i.stage === `prompt` ? promptStage(i, t, n) : runNonPromptStage(i, r, t, n));
    if (e.kind !== `absent`)
      return e;
  }
  return ABSENT;
}
function runEarlyStages(e, t, n) {
  let r = stdinBindingOf(e);
  for (let i of e) {
    if (i.stage === `prompt` || i.stage === "default")
      break;
    let e = runNonPromptStage(i, r, t, n);
    if (e.kind !== `absent`)
      return e;
  }
  return ABSENT;
}
function runNonPromptStage(e, t, n, r) {
  switch (e.stage) {
    case `cli`:
      return cliStage(t, n, r);
    case `stdin`:
      return stdinStage(e, n, r);
    case `env`:
      return envStage(e, n, r);
    case `config`:
      return configStage(e, n, r);
    case `default`:
      return { kind: `value`, value: e.defaultValue, provenance: { stage: `default` } };
  }
}
function cliStage(e, t, n) {
  if (t.cli.kind === `dash`) {
    let r = n.stdinData;
    return e === undefined || typeof r != `string` ? ABSENT : coerced(t, e, r, { stage: `cli`, via: `stdin`, trigger: `dash` });
  }
  if (t.cli.kind === `value`) {
    let r = t.finishCli(t.cli.value, n.stdinData, e);
    return r.kind === `absent` ? ABSENT : r.kind === `error` ? { kind: `error`, error: r.error } : { kind: `value`, value: r.value, provenance: cliProvenance(r.viaStdin) };
  }
  return ABSENT;
}
function cliProvenance(e) {
  return e ? { stage: `cli`, via: `stdin`, trigger: `dash` } : { stage: `cli` };
}
function stdinStage(e, t, n) {
  if (!stdinReadsWhenMissing(e) || t.cli.kind !== `absent`)
    return ABSENT;
  let r = n.stdinData;
  return typeof r == `string` ? coerced(t, e, r, { stage: `stdin`, via: `stdin`, trigger: `fallback` }) : ABSENT;
}
function envStage(e, t, n) {
  if (`indexed` in e) {
    let r = readIndexedEnv(e.indexed, n.env, e.empty);
    if (r.kind === `absent`)
      return ABSENT;
    let i = t.coerceIndexed(e, r);
    if (!i.ok)
      return { kind: `error`, error: i.error };
    let a = r.kind === `entries` ? r.entries : [];
    return { kind: `value`, value: i.value, provenance: { stage: `env`, via: `indexed`, count: e.indexed.count, envVars: a.flatMap((e) => e.envVars) } };
  }
  let r = e.envVar, i = readEnv(n.env, r, e.empty);
  return i === undefined ? ABSENT : coerced(t, e, i, { stage: `env`, envVar: r });
}
function configStage(e, t, n) {
  let r = e.configPath, i = resolveConfigPath(n.config, r);
  return i === undefined ? ABSENT : coerced(t, e, i, { stage: `config`, configPath: r });
}
async function promptStage(e, t, n) {
  if (!n.canPrompt)
    return ABSENT;
  let r = await t.runPrompt(e);
  return r.ok ? { kind: `value`, value: r.value, provenance: { stage: `prompt` } } : r.error === undefined ? ABSENT : { kind: `error`, error: r.error };
}
function coerced(e, t, n, r) {
  let i = e.coerce(t, n);
  return i.ok ? { kind: `value`, value: i.value, provenance: r } : { kind: `error`, error: i.error };
}
function readCliValue(e, t, n) {
  if (!e || t === undefined || !n.some((e) => e.stage === `cli`))
    return { kind: `absent` };
  let r = stdinBindingOf(n);
  return t === `-` && r !== undefined && stdinReadsOnDash(r) ? { kind: `dash` } : { kind: `value`, value: t };
}
async function resolveFlags(e, t, n) {
  let r = {}, i = [], a = /* @__PURE__ */ new Set, o = /* @__PURE__ */ new Map, s = /* @__PURE__ */ new Map, c = pendingFlagErrors(t), l = pendingFlagReads(t), u = /* @__PURE__ */ new Map, d = false, f = { env: n.env, config: n.config, stdinData: n.stdinData, canPrompt: n.prompter !== undefined };
  for (let [o, p] of Object.entries(e)) {
    if (c?.has(o))
      continue;
    let e = sourceBindings(p, n.envPrefix);
    if (c?.size && flagValueSchema(p).codec.name === `custom`) {
      let i = false, a;
      Object.defineProperty(r, o, { enumerable: true, configurable: true, get: () => {
        if (!i) {
          i = true;
          try {
            let i = l?.get(o), s = i === undefined ? t : { [o]: i() }, c = runEarlyStages(bindingsBeforePrompt(e), stageInput$1(o, p, s, e, n.prompter), f);
            c.kind === `value` && (a = c.value), c.kind === `absent` && delete r[o], c.kind === `error` && (d = true);
          } catch {
            d = true;
          }
        }
        return a;
      } }), u.set(o, () => r[o]);
      continue;
    }
    let m = await runStages(bindingsBeforePrompt(e), stageInput$1(o, p, t, e, n.prompter), f);
    m.kind === `error` && s.set(o, i.length), record(o, p, m, r, i, a, n);
  }
  let p;
  try {
    let e = u.size ? new Proxy(r, { ownKeys: (e) => {
      for (let e of u.values())
        e();
      return Reflect.ownKeys(e);
    }, has: (e, t) => (u.get(t)?.(), Reflect.has(e, t)), getOwnPropertyDescriptor: (e, t) => (u.get(t)?.(), Reflect.getOwnPropertyDescriptor(e, t)) }) : r;
    p = n.interactive?.({ flags: e });
  } catch (e) {
    if (!c?.size)
      throw e;
    d = true;
  }
  if (c !== undefined)
    for (let [t, n] of c) {
      let r = e[t];
      if (r === undefined)
        throw n;
      let i = effectivePromptConfig(t, r, p);
      throw d || r.sensitive || i?.kind === `password` || i?.sensitive === true ? redactFlagParseError(n) : n;
    }
  for (let [c, l] of Object.entries(e)) {
    let e = effectivePromptConfig(c, l, p), u = l.sensitive || e?.kind === `password` || e?.sensitive === true, d = u ? { ...l, sensitive: true } : l;
    u && n.sensitiveInputs?.add(c), o.set(c, d);
    let m = s.get(c), h = m === undefined ? undefined : i[m];
    if (u && m !== undefined && h !== undefined && (i[m] = redactCoercionError(h)), Object.hasOwn(r, c) || a.has(c))
      continue;
    let g = withPromptBinding(d, sourceBindings(d, n.envPrefix), e);
    if (record(c, d, await runStages(bindingsFromPrompt(g), stageInput$1(c, d, t, g, n.prompter), f), r, i, a, n), !(Object.hasOwn(r, c) || a.has(c))) {
      if (d.kind === `array` && d.presence !== `required`)
        r[c] = [], n.provenance[c] = { stage: `default` };
      else if (d.kind === `keyValue` && d.presence !== `required`)
        r[c] = {}, n.provenance[c] = { stage: `default` };
      else if (d.presence === `required`) {
        let e = { flag: c, kind: d.kind }, t = envBindingOf(sourceBindings(d, n.envPrefix));
        t !== undefined && `envVar` in t && (e.envVar = t.envVar), t !== undefined && `indexed` in t && (e.envIndexed = t.indexed), d.configPath !== undefined && (e.configPath = d.configPath), i.push(new ValidationError(`Missing required flag --${c}`, { code: `REQUIRED_FLAG`, details: e, suggest: buildRequiredFlagSuggest(c, d, t, n.env) }));
      } else
        r[c] = undefined;
    }
  }
  for (let [t, a] of Object.entries(e)) {
    let e = o.get(t) ?? a, s = Object.hasOwn(r, t) ? r[t] : undefined, c = flagValueSchema(e).pathChecks;
    e.kind === `array` && e.unique && Array.isArray(s) && (r[t] = [...dedupe(s)]), c !== undefined && await checkResolvedPath({ kind: `flag`, name: t }, Object.hasOwn(r, t) ? r[t] : undefined, c, e.sensitive, { stat: n.stat, mkdir: n.mkdir }, { errors: i, skipped: n.skippedPathChecks });
  }
  return isNonEmpty(i) && throwAggregatedErrors(i), r;
}
function stageInput$1(e, t, n, r, i) {
  let a = Object.hasOwn(n, e);
  return { cli: readCliValue(a, a ? n[e] : undefined, r), coerce: (n, r) => coerceValue(e, n, r, t), coerceIndexed: (n, r) => coerceIndexedFlagValue(e, n, r, t), finishCli: (n, r, i) => finishCliFlagValue(e, t, n, r, i), runPrompt: async (n) => i === undefined ? { ok: false, error: undefined } : resolvePromptValueWithConfig(e, t, n, i) };
}
function record(e, t, n, r, i, a, o) {
  n.kind === `error` ? (i.push(n.error), a.add(e)) : n.kind !== `absent` && (t.deprecated !== undefined && n.provenance.stage !== "default" && o.deprecations.push({ kind: `flag`, name: e, message: t.deprecated }), r[e] = n.value, o.provenance[e] = n.provenance);
}
function effectivePromptConfig(e, t, n) {
  let r = n !== undefined && Object.hasOwn(n, e) ? n[e] : undefined;
  if (r !== false)
    return r == null || r === 0 || r === `` ? t.prompt : r;
}
function promptCompatibilityError(e, t, n, r) {
  let i = { ...e.details, promptKind: n, allowed: r }, a = `Prompt kind '${n}' is not compatible with ${t} ${e.singular} ${e.reference}.`, o = r[0];
  return o === undefined ? new ValidationError(`${a} ${t} ${e.plural} are not promptable`, { code: `CONSTRAINT_VIOLATED`, details: i, suggest: `Remove the prompt config for ${e.reference}` }) : new ValidationError(`${a} Use '${o}' instead`, { code: `CONSTRAINT_VIOLATED`, details: i, suggest: `Change the prompt to { kind: '${o}' } for ${e.reference}` });
}
function validatePromptFlagCompatibility(e, t, n) {
  let r = COMPATIBLE_PROMPT_KINDS[t];
  if (!r.includes(n))
    return promptCompatibilityError({ reference: `--${e}`, singular: `flag`, plural: `flags`, details: { flag: e, flagKind: t } }, t, n, r);
}
async function resolvePromptValueWithConfig(e, t, n, r) {
  let i = { ...n.prompt, sensitive: t.sensitive || n.prompt.sensitive === true || n.prompt.kind === `password` }, a = validatePromptFlagCompatibility(e, t.kind, i.kind);
  if (a !== undefined)
    return { ok: false, error: a };
  let o = resolvePromptConfig(i, valueEnumValues(flagValueSchema(t))), s = await r.promptOne(o);
  if (!s.answered) {
    if (i.kind === `password` && s.reason === `invalid`)
      throw new CLIError(`Too many invalid prompt answers`, { code: `PROMPT_INVALID`, exitCode: 2 });
    if (i.kind === `password`)
      throw new PromptCancelledError;
    return { ok: false, error: undefined };
  }
  return i.kind === `input` && i.default === undefined && (i.empty ?? `skip`) === `skip` && typeof s.value == `string` && (i.trim === false ? s.value : s.value.trim()) === `` ? { ok: false, error: undefined } : coerceValue(e, n, s.value, i.sensitive ? { ...t, sensitive: true } : t);
}
function buildRequiredFlagSuggest(e, t, n, r) {
  let i = [], a = t.kind !== `boolean` && t.kind !== `count`;
  acceptsArgv(t) && i.push(`Provide --${e}${a ? ` <value>` : ``}`);
  let o = t.stdin;
  if (o !== undefined && i.push(acceptsArgv(t) ? o.when === `dash` ? `pass --${e} - to read stdin` : o.when === `missing` ? `pipe a value to stdin` : `pipe a value to stdin or pass --${e} -` : `Pipe a value to stdin`), n !== undefined && i.push(requiredEnvSuggestion(n, r)), t.configPath !== undefined && i.push(`add ${t.configPath} to config`), i.length <= 1)
    return i.join(``);
  let s = i.slice(0, -1), c = i.slice(-1).join(``);
  return i.length === 2 ? `${s.join(``)} or ${c}` : `${s.join(`, `)}, or ${c}`;
}
async function resolveArgs(e, t, n) {
  let r = {}, i = [], a = { env: n.env, config: n.config, stdinData: n.stdinData, canPrompt: n.prompter !== undefined };
  for (let { name: o, schema: s } of e) {
    let e = sourceBindings(s, n.envPrefix), c = envBindingOf(e), l = await runStages(e, stageInput(o, s, t, e, n.prompter), a);
    if (l.kind === `error`) {
      i.push(l.error);
      continue;
    }
    if (l.kind === `value`) {
      s.deprecated !== undefined && l.provenance.stage !== "default" && n.deprecations.push({ kind: `arg`, name: o, message: s.deprecated }), r[o] = l.value, n.provenance[o] = l.provenance;
      continue;
    }
    let u = argCardinality(s);
    if (u.kind === `many` || u.kind === `entries`) {
      if (s.presence === `required`) {
        i.push(new ValidationError(`Missing required argument <${o}>`, { code: `REQUIRED_ARG`, details: { arg: o, ...s.variadic ? { variadic: true } : {} }, suggest: buildRequiredArgSuggest(o, s, c, n.env, s.variadic) }));
        continue;
      }
      r[o] = u.kind === `many` ? [] : {}, n.provenance[o] = { stage: `default` };
    } else
      s.presence === `required` ? i.push(new ValidationError(`Missing required argument <${o}>`, { code: `REQUIRED_ARG`, details: { arg: o }, suggest: buildRequiredArgSuggest(o, s, c, n.env) })) : r[o] = undefined;
  }
  for (let { name: t, schema: n } of e) {
    if (!n.unique)
      continue;
    let e = Object.hasOwn(r, t) ? r[t] : undefined;
    Array.isArray(e) && (r[t] = [...dedupe(e)]);
  }
  for (let { name: t, schema: a } of e) {
    let e = argValueSchema(a).pathChecks;
    e !== undefined && await checkResolvedPath({ kind: `arg`, name: t }, Object.hasOwn(r, t) ? r[t] : undefined, e, a.sensitive, { stat: n.stat, mkdir: n.mkdir }, { errors: i, skipped: n.skippedPathChecks });
  }
  return isNonEmpty(i) && throwAggregatedErrors(i), r;
}
function stageInput(e, t, n, r, i) {
  let a = Object.hasOwn(n, e), o = a ? n[e] : undefined;
  return { cli: argCollectedNothing(t, o) ? { kind: `absent` } : readCliValue(a, o, r), coerce: (n, r) => coerceArgValue(e, n, r, t), coerceIndexed: (n, r) => coerceIndexedArgValue(e, n, r, t), finishCli: (n, r, i) => finishCliArgValue(e, t, n, r, i), runPrompt: async (n) => i === undefined ? { ok: false, error: undefined } : resolveArgPromptValue(e, t, n, i) };
}
function argPromptCompatibility(e) {
  return argCardinality(e).kind === `many` ? { allowed: COMPATIBLE_PROMPT_KINDS.array, kindWord: `variadic ${e.kind}` } : { allowed: COMPATIBLE_PROMPT_KINDS[e.kind], kindWord: e.kind };
}
async function resolveArgPromptValue(e, t, n, r) {
  let i = { ...n.prompt, sensitive: t.sensitive || n.prompt.sensitive === true || n.prompt.kind === `password` }, { allowed: a, kindWord: o } = argPromptCompatibility(t);
  if (!a.includes(i.kind))
    return { ok: false, error: promptCompatibilityError({ reference: `<${e}>`, singular: `argument`, plural: `arguments`, details: { arg: e, argKind: t.kind } }, o, i.kind, a) };
  let s = resolvePromptConfig(i, valueEnumValues(argValueSchema(t))), c = await r.promptOne(s);
  if (!c.answered) {
    if (i.kind === `password` && c.reason === `invalid`)
      throw new CLIError(`Too many invalid prompt answers`, { code: `PROMPT_INVALID`, exitCode: 2 });
    if (i.kind === `password`)
      throw new PromptCancelledError;
    return { ok: false, error: undefined };
  }
  return i.kind === `input` && i.default === undefined && (i.empty ?? `skip`) === `skip` && typeof c.value == `string` && (i.trim === false ? c.value : c.value.trim()) === `` ? { ok: false, error: undefined } : coerceArgValue(e, n, c.value, i.sensitive ? { ...t, sensitive: true } : t);
}
function buildRequiredArgSuggest(e, t, n, r, i) {
  let a = acceptsArgv(t) ? [i ? `Provide at least one value for <${e}>` : `Provide a value for <${e}>`] : [], o = t.stdin;
  return o !== undefined && a.push(acceptsArgv(t) ? o.when === `dash` ? `pass '-' to read stdin` : o.when === `missing` ? `pipe a value to stdin` : `pipe a value to stdin or pass '-'` : `Pipe a value to stdin`), n !== undefined && a.push(requiredEnvSuggestion(n, r)), t.configPath !== undefined && a.push(`add ${t.configPath} to config`), a.length === 1 ? a.join(``) : a.length === 2 ? `${a[0]} or ${a[1]}` : `${a.slice(0, -1).join(`, `)}, or ${a[a.length - 1]}`;
}
function formatIssuePath(e, t) {
  if (!(t || e === undefined || e.length === 0))
    return e.map((e) => {
      let t = typeof e == `object` ? e.key : e;
      return typeof t == `number` ? String(t) : diagnosticValue(false, t).text;
    }).join(`.`);
}
function issuesMessage(e, t, n) {
  return `${e} failed validation: ${t.map((e) => {
    let t = formatIssuePath(e.path, n);
    return t === undefined ? e.message : `${t}: ${e.message}`;
  }).join(`; `)}`;
}
async function validateValue(e, t, n, r) {
  let i;
  try {
    i = await n[`~standard`].validate(t);
  } catch (n) {
    let i = n instanceof Error ? n.message : String(n), a = diagnosticValue(r, t);
    return { ok: false, error: new ValidationError(`${e} validator threw: ${i}`, { code: `CONSTRAINT_VIOLATED`, ...a.kind === `visible` ? { details: { value: a.value, cause: i } } : {}, suggest: `Fix the validator for ${e}, or provide a value it can process` }) };
  }
  if (i.issues !== undefined) {
    let n = diagnosticValue(r, t);
    return { ok: false, error: new ValidationError(issuesMessage(e, i.issues, r), { code: `CONSTRAINT_VIOLATED`, details: { ...n.kind === `visible` ? { value: n.value } : {}, issues: i.issues.map((e) => e.message) }, suggest: `Provide a value for ${e} that satisfies its validator` }) };
  }
  return { ok: true, value: i.value };
}
function resolvedValue(e, t) {
  return Object.hasOwn(e, t) ? e[t] : undefined;
}
async function applyStandardValidators(e, t, n, r) {
  let i = [], a = { ...t };
  for (let [n, o] of Object.entries(e.flags)) {
    let e = resolvedValue(t, n);
    if (e === undefined)
      continue;
    let s = await validateInput(`--${n}`, e, isCollection(flagCardinality(o)), flagValueSchema(o).standard, flagAggregateStandard(o), i, o.sensitive || r?.has(n) === true);
    s.changed && (a[n] = s.value);
  }
  let o = { ...n };
  for (let t of e.args) {
    let e = resolvedValue(n, t.name);
    if (e === undefined)
      continue;
    let r = await validateInput(`<${t.name}>`, e, isCollection(argCardinality(t.schema)), argValueSchema(t.schema).standard, argAggregateStandard(t.schema), i, t.schema.sensitive);
    r.changed && (o[t.name] = r.value);
  }
  return { flags: a, args: o, errors: i };
}
async function validateInput(e, t, n, r, i, a, o) {
  let s = t, c = false, l = a.length;
  if (r !== undefined) {
    let t = n ? await validateElements(e, s, r, a, o) : await validateOne(e, s, r, a, o);
    s = t.value, c ||= t.changed;
  }
  if (i !== undefined && a.length === l) {
    let t = await validateValue(e, s, i, o);
    t.ok ? (s = t.value, c = true) : a.push(t.error);
  }
  return { changed: c, value: s };
}
async function validateElements(e, t, n, r, i) {
  if (Array.isArray(t)) {
    let a = [];
    for (let [o, s] of t.entries()) {
      let t = await validateValue(`${e}[${o}]`, s, n, i);
      t.ok ? a.push(t.value) : (a.push(s), r.push(t.error));
    }
    return { changed: true, value: a };
  }
  if (isPlainRecord(t)) {
    let a = /* @__PURE__ */ new Map;
    for (let [o, s] of Object.entries(t)) {
      let t = await validateValue(i ? e : `${e}.${diagnosticValue(false, o).text}`, s, n, i);
      a.set(o, t.ok ? t.value : s), t.ok || r.push(t.error);
    }
    return { changed: true, value: Object.fromEntries(a) };
  }
  return validateOne(e, t, n, r, i);
}
async function validateOne(e, t, n, r, i) {
  let a = await validateValue(e, t, n, i);
  return a.ok ? { changed: true, value: a.value } : (r.push(a.error), { changed: false, value: t });
}
function isPlainRecord(e) {
  if (typeof e != `object` || !e || Array.isArray(e))
    return false;
  let t = Object.getPrototypeOf(e);
  return t === Object.prototype || t === null;
}
function resolvedSensitiveFlags(e) {
  return sensitiveFlagsByResult.get(e);
}
async function resolve(e, t, n) {
  let r = [], i = [], a = provenanceRecord(), o = provenanceRecord(), s = /* @__PURE__ */ new Set, c = { env: n?.env ?? {}, config: n?.config ?? {}, stdinData: n?.stdinData, prompter: n?.prompter, deprecations: r, stat: n?.stat, mkdir: n?.mkdir, envPrefix: n?.envPrefix === undefined ? undefined : normalizeEnvPrefix(n.envPrefix), skippedPathChecks: i }, l = {}, u = {}, d = [];
  try {
    l = await resolveFlags(e.flags, t.flags, { ...c, interactive: e.interactive, provenance: a, sensitiveInputs: s });
  } catch (e) {
    if (!isValidationError(e))
      throw e;
    d.push(...collectValidationErrors(e));
  }
  try {
    u = await resolveArgs(e.args, t.args, { ...c, provenance: o });
  } catch (e) {
    if (!isValidationError(e))
      throw e;
    d.push(...collectValidationErrors(e));
  }
  let f = await applyStandardValidators(e, l, u, s);
  if (l = f.flags, u = f.args, d.push(...f.errors), n?.pathChecks === `strict` && isNonEmpty(i))
    throw pathChecksSkippedError(i);
  isNonEmpty(d) && throwAggregatedErrors(d);
  let p = { flags: l, args: u, deprecations: r, skippedPathChecks: i, provenance: { flags: a, args: o } };
  return s.size > 0 && sensitiveFlagsByResult.set(p, s), p;
}
function provenanceRecord() {
  return Object.create(null);
}
function isSupplied(e, t, n) {
  let r = e.kind === `flag` ? `flags` : `args`, i = n.provenance[r];
  return !Object.hasOwn(i, e.name) || !wasExplicit(i[e.name]) ? false : e.kind !== `flag` || t.flags[e.name]?.kind !== `boolean` || n.flags[e.name] === true;
}
function constraintError(e, t) {
  let n = e.inputs.filter(t), r = (t) => new CLIError(describeConstraint(e), { code: t, details: { constraint: e, supplied: n } });
  switch (e.kind) {
    case `conflicts`:
      return n.length === 2 ? r(`CONFLICTING_FLAGS`) : undefined;
    case `requires`:
      return n[0] === e.inputs[0] && n.length === 1 ? r(`MISSING_DEPENDENT_FLAG`) : undefined;
    case `exactlyOne`:
      return n.length === 1 ? undefined : r(`EXACTLY_ONE_REQUIRED`);
    case `atMostOne`:
      return n.length > 1 ? r(`CONFLICTING_FLAGS`) : undefined;
    case `allOrNone`:
      return n.length !== 0 && n.length !== e.inputs.length ? r(`INCOMPLETE_INPUT_GROUP`) : undefined;
  }
}
function validationIssue(e, t, n, r) {
  let i = (e.path ?? []).map((e) => String(typeof e == `object` ? e.key : e)), a = t && i[0] === `sources` ? 1 : 0, o = t ? i[a] : `flags`, s = t ? a + 1 : 0, c = i[s];
  if (c === undefined || o !== `flags` && o !== `args`)
    return { message: e.message, path: i };
  let l = o === `flags` ? r?.has(c) || n.flags[c]?.sensitive : n.args.find((e) => e.name === c)?.schema.sensitive;
  return { message: e.message, path: l ? i.slice(0, s + 1) : i, label: o === `flags` ? `--${c}` : `<${c}>` };
}
async function validateCommandInputs(e, t) {
  for (let n of e.constraints ?? []) {
    let r = constraintError(n, (n) => isSupplied(n, e, t));
    if (r !== undefined)
      throw r;
  }
  for (let n of e.validators ?? []) {
    let r = n.input === `resolved`, i = { ...t.flags }, a = r ? { flags: i, args: { ...t.args }, sources: t.provenance } : i, o;
    try {
      o = (await n.schema[`~standard`].validate(a)).issues;
    } catch (e) {
      throw new CLIError(`Command validator threw`, { code: `COMMAND_VALIDATION_FAILED`, cause: e });
    }
    if (o === undefined)
      continue;
    let s = resolvedSensitiveFlags(t), c = o.map((t) => validationIssue(t, r, e, s));
    throw new CLIError(c.map(({ message: e, label: t }) => t === undefined ? e : `${t}: ${e}`).join(`
`) || `Command inputs failed validation`, { code: `COMMAND_VALIDATION_FAILED`, details: { issues: c } });
  }
}
function resolveExecutionColor(e) {
  if (e.color !== undefined)
    return e.color;
  if (e.jsonMode)
    return false;
  let t = e.env ?? {};
  return t.NO_COLOR ? false : t.FORCE_COLOR === undefined ? e.isTTY ?? false : t.FORCE_COLOR !== `0`;
}
async function exitAfterFlush(e, t) {
  let n = t;
  try {
    await e.flush?.();
  } catch {
    n = t === 0 ? 1 : t;
  }
  return e.exit(n);
}
function detectRuntime(e) {
  let t = e ?? globalThis;
  return typeof t.Bun?.version == `string` ? `bun` : typeof t.Deno?.version?.deno == `string` ? `deno` : typeof t.process?.versions?.node == `string` ? `node` : `unknown`;
}
async function importConfigModule(e) {
  let { pathToFileURL: t } = await import("url");
  return (await import(t(e).href)).default;
}
async function importFreshConfigModule(e, t = 30000) {
  if (!Number.isInteger(t) || t < 1 || t > 2147483647)
    throw RangeError(`Config worker timeoutMs must be an integer between 1 and 2147483647`);
  let n = await import("worker_threads"), { pathToFileURL: r } = await import("url"), i = { workerData: r(e).href };
  detectRuntime() === `deno` && (i.env = n.SHARE_ENV);
  let a = new n.Worker(new URL(`data:text/javascript,%0Aimport%20%7B%20parentPort%2C%20workerData%20%7D%20from%20'node%3Aworker_threads'%3B%0Aconst%20replyPort%20%3D%20await%20new%20Promise(resolve%20%3D%3E%20parentPort.once('message'%2C%20resolve))%3B%0Atry%20%7B%0A%09const%20%7B%20default%3A%20config%20%7D%20%3D%20await%20import(workerData)%3B%0A%09if%20(config%20%3D%3D%3D%20null%20%7C%7C%20typeof%20config%20!%3D%3D%20'object'%20%7C%7C%0A%09%09!%5BObject.prototype%2C%20null%5D.includes(Object.getPrototypeOf(config)))%20%7B%0A%09%09throw%20new%20TypeError('Config%20loader%20must%20return%20a%20plain%20object')%3B%0A%09%7D%0A%09replyPort.postMessage(%7B%20ok%3A%20true%2C%20config%20%7D)%3B%0A%7D%20catch%20(error)%20%7B%0A%09replyPort.postMessage(%7B%20ok%3A%20false%2C%20message%3A%20error%20instanceof%20Error%20%3F%20error.message%20%3A%20String(error)%20%7D)%3B%0A%7D%20finally%20%7B%0A%09replyPort.close()%3B%0A%7D%0A`), i), { port1: o, port2: s } = new n.MessageChannel, c;
  try {
    return await new Promise((e, n) => {
      c = setTimeout(() => n(/* @__PURE__ */ Error(`Config worker timed out after ${t} ms`)), t), o.once(`message`, (t) => {
        if (t && typeof t == `object` && `ok` in t) {
          if (t.ok === true && `config` in t)
            return e(t.config);
          if (t.ok === false && `message` in t && typeof t.message == `string`)
            return n(Error(t.message));
        }
        n(/* @__PURE__ */ Error(`Invalid reply from config worker`));
      }), o.once(`messageerror`, n), a.once(`error`, n), a.once(`exit`, (e) => n(/* @__PURE__ */ Error(`Config worker exited before returning its export (code ${e})`))), a.postMessage(s, [s]);
    });
  } finally {
    clearTimeout(c), o.close(), s.close(), await a.terminate();
  }
}
function createInputReader(e, t) {
  let n = ``, r = false, i = false, a = false, o = false, s = async (t) => {
    for (;n === `` && !i; ) {
      let a = await e();
      a === null ? i = true : (n = a, r = t);
    }
    return o && n !== `` && (n.startsWith(`
`) && (n = n.slice(1)), o = false, n === `` && !i) ? s(t) : n !== ``;
  }, c = async (e) => {
    if (a)
      throw new CLIError(`An input read is already active`, { code: `PROMPT_BUSY` });
    a = true;
    let i;
    try {
      e && (i = t?.(), r || (n = ``, o = false));
      let a = ``;
      for (;; ) {
        if (!await s(e))
          return e || a === `` ? null : a;
        if (!e) {
          let e = n.indexOf(`
`);
          if (e !== -1) {
            let t = a + n.slice(0, e);
            return n = n.slice(e + 1), t.replace(/\r$/, ``);
          }
          a += n, n = ``;
          continue;
        }
        let t = String.fromCodePoint(n.codePointAt(0) ?? 0);
        switch (n = n.slice(t.length), t) {
          case `\r`:
            return o = true, a;
          case `
`:
            return a;
          case `\x03`:
            throw new PromptCancelledError(`interrupt`);
          case `\x1B`:
            throw new PromptCancelledError(`escape`);
          case `\x04`:
          case `\x1A`:
            return null;
          case `\x7F`:
          case `\b`:
            a = Array.from(a).slice(0, -1).join(``);
            break;
          case `\x15`:
            a = ``;
            break;
          case `\x17`:
            a = a.replace(/\s*\S+\s*$/, ``);
            break;
          default:
            (t >= ` ` || t === `	`) && (a += t);
        }
      }
    } finally {
      try {
        i?.();
      } finally {
        a = false;
      }
    }
  };
  return { readLine: () => c(false), ...t === undefined ? {} : { readSecret: () => c(true) } };
}
function resolveHomeDirectory(e, t) {
  return t ? e.USERPROFILE ? e.USERPROFILE : e.HOMEDRIVE && e.HOMEPATH ? e.HOMEDRIVE + e.HOMEPATH : e.HOME || `C:\\` : e.HOME || `/`;
}
function resolveConfigDirectory(e, t, n) {
  if (t)
    return e.APPDATA !== undefined && e.APPDATA !== `` ? e.APPDATA : `${stripTrailing(n, [47, 92]) || n}\\AppData\\Roaming`;
  let r = stripTrailing(n, [47]);
  return e.XDG_CONFIG_HOME !== undefined && e.XDG_CONFIG_HOME !== `` ? e.XDG_CONFIG_HOME : r.length === 0 ? `/.config` : `${r}/.config`;
}
function isDenoErrorNamed(e, t) {
  if (typeof e != `object` || !e || !(`name` in e))
    return false;
  let n = e;
  return typeof n.name == `string` && n.name === t;
}
function isDenoPermissionError(e) {
  return isDenoErrorNamed(e, `NotCapable`) || isDenoErrorNamed(e, `PermissionDenied`);
}
function envGranted(e, t) {
  let n = e.permissions?.querySync;
  if (n === undefined)
    return;
  let r = t === undefined ? { name: `env` } : { name: `env`, variable: t };
  return n.call(e.permissions, r).state === `granted`;
}
function readGrantedEnv(e, t) {
  if (envGranted(e, t) !== false)
    try {
      return e.env.get(t);
    } catch (e) {
      if (isDenoPermissionError(e))
        return;
      throw e;
    }
}
function scopedDenoEnv(e) {
  let t = /* @__PURE__ */ new Map, n = (n) => (t.has(n) || t.set(n, readGrantedEnv(e, n)), t.get(n)), r = (t) => envGranted(e, t) === false ? `Deno has not granted access to ${t}; run with --allow-env=${t}` : undefined;
  return new Proxy(Object.create(null), { get: (e, t) => typeof t == `string` ? n(t) : t === ENV_ACCESS_HINT ? r : undefined, has: (e, t) => typeof t == `string` && n(t) !== undefined, getOwnPropertyDescriptor: (e, t) => {
    if (typeof t != `string`)
      return;
    let r = n(t);
    return r === undefined ? undefined : { value: r, writable: false, enumerable: true, configurable: true };
  }, ownKeys: () => [], set: () => false, defineProperty: () => false, deleteProperty: () => false });
}
function readDenoEnv(e) {
  if (envGranted(e) !== false)
    try {
      return e.env.toObject();
    } catch (e) {
      if (!isDenoPermissionError(e))
        throw e;
    }
  return scopedDenoEnv(e);
}
function safeCwd(e) {
  try {
    return e.cwd();
  } catch (e) {
    if (isDenoPermissionError(e))
      return `/`;
    throw e;
  }
}
function createDenoAdapter(e) {
  let t = e ?? getDenoNamespace(), n = new TextEncoder, r = [`deno`, `run`, ...t.args], i = readDenoEnv(t), a = safeCwd(t), o = (e) => {
    t.stdout.writeSync(n.encode(e));
  }, s = (e) => {
    t.stderr.writeSync(n.encode(e));
  }, c = createDenoInput(t), l = async (e) => {
    try {
      return await t.readTextFile(e);
    } catch (e) {
      if (isDenoErrorNamed(e, `NotFound`) || isDenoPermissionError(e))
        return null;
      throw e;
    }
  }, u = async (e) => {
    try {
      return (await t.stat(e)).isDirectory ? `directory` : `file`;
    } catch (e) {
      if (isDenoErrorNamed(e, `NotFound`))
        return null;
      throw e;
    }
  }, d = resolveDenoHomedir(i, t.build.os === `windows`), f = resolveDenoConfigDir(i, d, t.build.os === `windows`), p = t.stdin.isTerminal();
  return { argv: r, env: i, cwd: a, stdout: o, stderr: s, stdin: c.readLine, ...c.readSecret === undefined ? {} : { readSecret: c.readSecret }, readStdin: () => readDenoStdinAll(t, p), isTTY: t.stdout.isTerminal(), stdinIsTTY: p, getTerminalSize: () => readDenoTerminalSize(t), onTerminalResize: (e) => onDenoTerminalResize(t, e), exit: (e) => t.exit(e), readFile: l, configFileExists: async (e, t) => {
    try {
      return await u(e) === `file`;
    } catch (e) {
      if (!t && isDenoPermissionError(e))
        return false;
      throw e;
    }
  }, importConfigModule, importFreshConfigModule, stat: u, mkdir: (e) => t.mkdir(e, { recursive: true }), homedir: d, configDir: f, userConfigDirs: t.build.os === `darwin` ? [f, `${d}/Library/Application Support`] : [f], systemConfigDirs: t.build.os === `windows` ? [] : [`/etc`] };
}
function normalizeTerminalSize$1(e, t) {
  if (e !== undefined && t !== undefined && Number.isFinite(e) && Number.isFinite(t) && !(e <= 0 || t <= 0))
    return { columns: e, rows: t };
}
function readDenoTerminalSize(e) {
  if (e.stdout.isTerminal() && e.consoleSize !== undefined)
    try {
      let t = e.consoleSize();
      return normalizeTerminalSize$1(t.columns, t.rows);
    } catch {
      return;
    }
}
function onDenoTerminalResize(e, t) {
  if (e.stdout.isTerminal() && e.build.os !== `windows` && e.addSignalListener !== undefined && e.removeSignalListener !== undefined) {
    try {
      e.addSignalListener(`SIGWINCH`, t);
    } catch {
      return;
    }
    return () => {
      e.removeSignalListener?.(`SIGWINCH`, t);
    };
  }
}
function getDenoNamespace() {
  return globalThis.Deno;
}
async function readDenoStdinAll(e, t) {
  if (t)
    return null;
  let n = e.stdin.readable.getReader(), r = new TextDecoder, i = [];
  try {
    for (;; ) {
      let { value: e, done: t } = await n.read();
      if (t) {
        i.push(r.decode());
        break;
      }
      i.push(r.decode(e, { stream: true }));
    }
  } finally {
    n.releaseLock();
  }
  return i.join(``);
}
function createDenoInput(e) {
  let t = new TextDecoder, n = false;
  return createInputReader(async () => {
    if (n)
      return null;
    let r = e.stdin.readable.getReader();
    try {
      let e = await r.read();
      return e.done ? (n = true, t.decode() || null) : t.decode(e.value, { stream: true });
    } finally {
      r.releaseLock();
    }
  }, e.stdin.isTerminal() && e.stdin.setRaw !== undefined ? () => (e.stdin.setRaw?.(true), () => {
    e.stdin.setRaw?.(false);
  }) : undefined);
}
function resolveDenoHomedir(e, t) {
  return resolveHomeDirectory(e, t);
}
function resolveDenoConfigDir(e, t, n) {
  return resolveConfigDirectory(e, n, t);
}
function getNodeProcess() {
  return globalThis.process;
}
function isNodeSystemError(e) {
  return typeof e != `object` || !e || !(`code` in e) ? false : typeof e.code == `string`;
}
function resolveHomedir(e, t) {
  return resolveHomeDirectory(e, t === `win32`);
}
function resolveConfigDir(e, t, n) {
  return resolveConfigDirectory(e, t === `win32`, n);
}
function createNodeAdapter(e) {
  let t = e ?? getNodeProcess(), n = 0, r = [], i = () => {
    if (n !== 0)
      return;
    let e = r;
    r = [];
    let i = outputFailure(t);
    for (let t of e)
      i === undefined ? t.resolve() : t.reject(i.error);
  }, a = (e) => (t) => {
    n += 1;
    let r = false, a = (t) => {
      r || (r = true, t != null && recordStreamError(e, t), --n, i());
    };
    try {
      e.write(t, a);
    } catch (e) {
      throw a(), e;
    }
  };
  watchStreamErrors(t.stdout), watchStreamErrors(t.stderr);
  let o = a(t.stdout), s = a(t.stderr), c = () => new Promise((e, t) => {
    r.push({ resolve: e, reject: t }), i();
  }), l = createNodeInput(t), u = async (e) => {
    let t = await import("fs/promises");
    try {
      return await t.readFile(e, `utf8`);
    } catch (e) {
      if (isNodeSystemError(e) && e.code === `ENOENT`)
        return null;
      throw e;
    }
  }, d = async (e) => {
    let t = await import("fs/promises");
    try {
      return (await t.stat(e)).isDirectory() ? `directory` : `file`;
    } catch (e) {
      if (isNodeSystemError(e) && (e.code === `ENOENT` || e.code === `ENOTDIR`))
        return null;
      throw e;
    }
  }, f = async (e) => {
    await (await import("fs/promises")).mkdir(e, { recursive: true });
  }, p = resolveHomedir(t.env, t.platform), m = resolveConfigDir(t.env, t.platform, p), h = t.platform === `darwin` ? [m, `${p}/Library/Application Support`] : [m], g = t.platform === `win32` ? [] : [`/etc`], _ = t.stdin.isTTY === true;
  return { argv: t.argv, env: t.env, cwd: t.cwd(), stdout: o, stderr: s, flush: c, stdin: l.readLine, ...l.readSecret === undefined ? {} : { readSecret: l.readSecret }, readStdin: () => readNodeStdinAll(t, _), isTTY: t.stdout.isTTY === true, stdinIsTTY: _, getTerminalSize: () => readNodeTerminalSize(t), onTerminalResize: (e) => onNodeTerminalResize(t, e), exit: (e) => t.exit(e), readFile: u, configFileExists: async (e) => await d(e) === `file`, importConfigModule, importFreshConfigModule, stat: d, mkdir: f, homedir: p, configDir: m, userConfigDirs: h, systemConfigDirs: g };
}
function recordStreamError(e, t) {
  streamStates.get(e) === undefined && streamStates.set(e, isNodeSystemError(t) && t.code === `EPIPE` ? { kind: `closed` } : { kind: `failed`, error: t });
}
function watchStreamErrors(e) {
  streamStates.has(e) || (streamStates.set(e, undefined), e.on?.(`error`, (t) => recordStreamError(e, t)));
}
function outputFailure(e) {
  for (let t of [e.stdout, e.stderr]) {
    let e = streamStates.get(t);
    if (e?.kind === `failed`)
      return e;
  }
}
function normalizeTerminalSize(e, t) {
  if (e !== undefined && t !== undefined && Number.isFinite(e) && Number.isFinite(t) && !(e <= 0 || t <= 0))
    return { columns: e, rows: t };
}
function readNodeTerminalSize(e) {
  if (e.stdout.isTTY === true) {
    try {
      let t = e.stdout.getWindowSize?.();
      if (t !== undefined) {
        let [e, n] = t, r = normalizeTerminalSize(e, n);
        if (r !== undefined)
          return r;
      }
    } catch {}
    return normalizeTerminalSize(e.stdout.columns, e.stdout.rows);
  }
}
function onNodeTerminalResize(e, t) {
  if (e.stdout.isTTY === true && e.stdout.on !== undefined) {
    if (e.stdout.off !== undefined)
      return e.stdout.on(`resize`, t), () => {
        e.stdout.off?.(`resize`, t);
      };
    if (e.stdout.removeListener !== undefined)
      return e.stdout.on(`resize`, t), () => {
        e.stdout.removeListener?.(`resize`, t);
      };
  }
}
async function readNodeStdinAll(e, t) {
  if (t)
    return null;
  let n = [], r = new TextDecoder;
  for await (let t of e.stdin)
    n.push(r.decode(t, { stream: true }));
  return n.push(r.decode()), n.join(``);
}
function createNodeInput(e) {
  let t, n = new TextDecoder, r = false;
  return createInputReader(async () => {
    if (r)
      return null;
    t ??= e.stdin[Symbol.asyncIterator]();
    let i = await t.next();
    return i.done ? (r = true, n.decode() || null) : n.decode(i.value, { stream: true });
  }, e.stdin.isTTY === true && e.stdin.setRawMode !== undefined ? () => {
    let t = e.stdin.isRaw === true;
    return e.stdin.setRawMode?.(true), () => {
      e.stdin.setRawMode?.(t);
    };
  } : undefined);
}
function isDenoNamespace(e) {
  if (typeof e != `object` || !e)
    return false;
  let t = e;
  return Array.isArray(t.args) && typeof t.cwd == `function` && typeof t.exit == `function` && typeof t.readTextFile == `function` && typeof t.env?.get == `function` && typeof t.env.toObject == `function` && typeof t.stdout?.writeSync == `function` && typeof t.stdout.isTerminal == `function` && typeof t.stderr?.writeSync == `function` && typeof t.stdin?.isTerminal == `function` && typeof t.stdin?.readable?.getReader == `function`;
}
function getInjectedDenoNamespace(e) {
  let t = e.Deno;
  return isDenoNamespace(t) ? t : undefined;
}
function createAdapter(e) {
  let t = e ?? globalThis, n = detectRuntime(t);
  switch (n) {
    case `deno`:
      return createDenoAdapter(getInjectedDenoNamespace(t));
    case `bun`:
    case `node`:
    case `unknown`:
      return createNodeAdapter();
    default:
      return n;
  }
}
function commandRoutes(e) {
  return [e.name, ...e.aliases];
}
function assertNoSiblingRouteConflict(e, t, n, r) {
  let i = t.get(n);
  if (i !== undefined) {
    let t = i === r;
    throw new CLIError(t ? `Command '${r}' reuses route '${n}' under '${e}'` : `Duplicate command route '${n}' under '${e}' (${i} and ${r})`, { code: `DUPLICATE_COMMAND`, suggest: t ? `Remove route '${n}' from the aliases of '${r}'` : `Ensure sibling command names and aliases are unique` });
  }
  t.set(n, r);
}
function compileCommand(e) {
  let t = /* @__PURE__ */ new Map, n = /* @__PURE__ */ new Map;
  for (let r of e._subcommands) {
    let i = commandRoutes(r.schema);
    for (let t of i)
      assertNoSiblingRouteConflict(e.schema.name, n, t, r.schema.name);
    let a = compileCommand(r);
    for (let e of i)
      t.set(e, a);
  }
  return { schema: e.schema, handler: e.handler, steps: e._executionSteps, subcommands: t };
}
function releaseTagUrl(e, t) {
  let n;
  try {
    n = new URL(e).hostname;
  } catch {
    return;
  }
  if (n === `github.com`)
    return `${e}/releases/tag/v${t}`;
  if (n === `gitlab.com`)
    return `${e}/-/releases/v${t}`;
}
function deriveHelpLinks(e, t, n) {
  if (e === undefined)
    return;
  if (t === undefined || e.name !== undefined && e.version !== undefined)
    return e;
  let r = packageRepositoryUrl(t);
  return { name: e.name ?? r ?? t.homepage, version: e.version ?? (r !== undefined && n !== undefined ? releaseTagUrl(r, n) : undefined) };
}
async function inspectCommand(e, t, n) {
  let r = commandHelpMode(e);
  if (r !== undefined)
    return { kind: `command-help`, path: n, schema: e.schema, mode: r };
  if (!e.command.handler)
    return { kind: `dispatch-error`, error: missingActionError(e.schema) };
  try {
    let r = await prepareCommandInputs(e);
    if (r.kind === `command-error`)
      return { ...r, path: n };
    let i;
    return { kind: `match`, path: n, ...r.resolved, meta: Object.freeze({ ...e.meta }), flags: Object.freeze({ ...r.resolved.flags }), args: Object.freeze({ ...r.resolved.args }), parse: r.parse, execute: () => i ??= Promise.resolve().then(() => executeCommand(e, r)).then((e) => buildRunResult(e, t)) };
  } finally {
    e.out.stopActive();
  }
}
function releaseRemedy(e, ...t) {
  return [RENAME, ...t, `release the built-in with .builtins({ ${e}: 'off' }) before registering the command`].join(`, or `);
}
function reservedTokens(e, t, n, r) {
  let i = /* @__PURE__ */ new Map;
  for (let e of BUILTIN_NAMES) {
    if (!builtinEnabled(t, e))
      continue;
    let n = { rootSpelling: builtinSpelling(e), effect: BUILTIN_EFFECTS[e], remedy: BUILTIN_REMEDIES[e] };
    for (let t of builtinTokens(e))
      i.set(t, n);
  }
  if (e !== undefined) {
    if (!/^[a-z]$/iu.test(r))
      throw new CLIError(`Version alias must be one ASCII letter`, { code: `INVALID_SCHEMA` });
    if (i.has(r))
      throw new CLIError(`Version alias -${r} conflicts with a built-in flag`, { code: `RESERVED_FLAG` });
    i.set(`version`, VERSION_RESERVED), i.set(r, VERSION_RESERVED);
  }
  return n && i.set(`no-config`, { rootSpelling: `--no-config`, effect: STRIPPED, remedy: RENAME }), i;
}
function spellingOf(e) {
  return e.length === 1 ? `-${e}` : `--${e}`;
}
function flagSpellings(e, t) {
  let n = [[e, `name`]];
  for (let e of getFlagAliasNames(t, { includeHidden: true }))
    n.push([e, `alias`]);
  let r = getFlagNegatedName(e, t);
  return r !== undefined && n.push([r, `negation`]), n;
}
function findReservedCollision(e, t, n) {
  for (let [n, r] of Object.entries(e.flags))
    if (acceptsArgv(r))
      for (let [i, a] of flagSpellings(n, r)) {
        let r = t.get(i);
        if (r !== undefined)
          return { commandName: e.name, flagName: n, spelling: spellingOf(i), origin: a, reserved: r };
      }
  let r = t.get(`no-config`);
  if (r !== undefined && n?.caseParity !== false) {
    let t = buildFlagLookup(e.flags, n).get(`no-config`);
    if (t?.parity === true)
      return { commandName: e.name, flagName: t.name, spelling: `--no-config`, origin: `parity`, reserved: r };
  }
  for (let r of e.commands) {
    let e = findReservedCollision(r, t, n);
    if (e !== undefined)
      return e;
  }
}
function subjectOf(e) {
  switch (e.origin) {
    case `name`:
      return `defines a '${e.spelling}' flag`;
    case `alias`:
      return `defines a '${e.spelling}' alias on flag '${e.flagName}'`;
    case `negation`:
      return `defines a '${e.spelling}' negated spelling on flag '${e.flagName}'`;
    case `parity`:
      return `accepts '${e.spelling}' as a case-parity spelling of flag '${e.flagName}'`;
  }
}
function reservedFlagError(e) {
  return new CLIError(`Command '${e.commandName}' ${subjectOf(e)}, which is reserved by the root '${e.reserved.rootSpelling}' flag. ${e.reserved.effect}, so the command can never receive it`, { code: `RESERVED_FLAG`, details: { command: e.commandName, flag: e.flagName }, suggest: e.reserved.remedy });
}
function assertNoReservedFlagCollisions(e, t, n, r = false, i, a = `V`) {
  let o = reservedTokens(e, n, r, a);
  for (let e of t) {
    if (e === undefined)
      continue;
    let t = findReservedCollision(e, o, i);
    if (t !== undefined)
      throw reservedFlagError(t);
  }
}
function formatRootHelp(e, t) {
  let n = t?.width ?? 80, r = t?.binName ?? e.name, i = t?.hyperlinks === true, a = t?.inlineDefault ?? true, o = t?.showDefaultInCommands ?? false, s = resolveHelpTheme(t?.colors, t?.theme), c = resolveRootSurface(e), l = c.visibleDefaultCommand, u = !c.hasVisibleSubcommands && e.completionsFlag === undefined, d = a || u || t?.showAdvanced === true ? l : undefined, f = resolveSurfaceCommand(e, d), p = f !== undefined, m = [formatProgramHeader(e, i, s)];
  e.description !== undefined && m.push(e.description);
  let h = c.hasVisibleSubcommands ? l === undefined ? `<command>` : `[command]` : ``, g = s.sectionTitle(`Usage:`), _ = h.length > 0 ? `${g} ${s.usageBin(r)} ${s.placeholder(h)} ${s.placeholder(`[options]`)}` : `${g} ${s.usageBin(r)} ${s.placeholder(`[options]`)}`, v = [];
  p && f !== undefined && (v = [...formatHelpSections(f, { ...t, binName: r, isDefaultHelp: true })]);
  let y = v.shift();
  p && y !== undefined && d !== undefined ? m.push(c.hasVisibleSubcommands ? mergeUsageSections(_, y, g) : y) : m.push(_);
  let b = l !== undefined && (c.defaultRouted || o), x = b ? [...c.visibleSubcommands, l] : c.visibleSubcommands;
  x.length > 0 && m.push(formatRootCommandsSection(x, b ? l?.name : undefined, n, s)), p && f !== undefined && (f.description !== undefined && f.description === e.description && v[0] === f.description && v.shift(), m.push(...v));
  let S = formatGlobalOptionsSection(e, n, s);
  if (S.length > 0 && m.push(S), builtinEnabled(e.builtins, `help`) && (t?.footer ?? c.hasVisibleSubcommands)) {
    let e = c.hasVisibleSubcommands ? l === undefined ? ` <command>` : ` [command]` : ``;
    m.push(`Run '${r}${e} --help' for more information.`);
  }
  return `${m.join(`

`)}
`;
}
function resolveSurfaceCommand(e, t) {
  if (e.completionsFlag === undefined)
    return t;
  let n = t ?? command(e.name).schema, r = { completions: completionsFlagSchema(e.completionsFlag.shells), ...n.flags };
  return { ...n, flags: r, flagDeclarationOrder: flagOrderOverride(r, [`completions`, ...declaredFlagNames(n)]) };
}
function completionsFlagSchema(e) {
  return createFlagSchema(`enum`, { description: `Print a shell completion script and exit`, enumValues: e });
}
function formatRootCommandsSection(e, t, n, r) {
  let i = [r.sectionTitle(`Commands:`)], a = 0;
  for (let n of e) {
    let e = n.name === t ? 10 : 0, r = n.name.length + e;
    r > a && (a = r);
  }
  let o = 2 + a + 2;
  for (let a of e) {
    let e = padEnd(`  ${a.name === t ? `${r.command(a.name)}${r.annotation(` (default)`)}` : r.command(a.name)}`, o), s = a.description ?? ``;
    s.length === 0 ? i.push(e.trimEnd()) : i.push(`${e}${wrapText(s, n, o)}`);
  }
  return i.join(`
`);
}
function formatGlobalOptionsSection(e, t, n) {
  let r = [], i = (t) => {
    builtinEnabled(e.builtins, t) && r.push({ left: n.flag(builtinFlagForms(t)), description: BUILTIN_SPECS[t].description });
  };
  for (let t of BUILTIN_NAMES)
    i(t), t === `help` && e.version !== undefined && r.push({ left: n.flag(`-${e.versionAlias ?? `V`}, --version`), description: `Print the version number and exit` });
  return e.configSettings !== undefined && r.push({ left: `${n.flag(`--config`)} ${n.placeholder(`<path>`)}`, description: `Load configuration from the given file` }), e.configSettings?.noConfigFlag === true && r.push({ left: n.flag(`--no-config`), description: `Skip configuration file discovery` }), r.length === 0 ? `` : formatFlagEntriesBlock(n.sectionTitle(`Global options:`), r, t);
}
function mergeUsageSections(e, t, n) {
  let r = `${n} `, i = t.startsWith(r) ? t.slice(r.length) : t;
  return `${e}
${` `.repeat(7)}${i}`;
}
var OMIT, CLIError, ParseError, ValidationError, BUILTIN_SPECS, BUILTIN_NAMES, DEFAULT_BUILTINS, boundaries, operands, sourceIndices, ISO_DATE_PATTERN, DURATION_UNITS, BYTE_UNITS, STRING_TYPE_FAILURE, NUMBER_TYPE_FAILURE, BOOLEAN_TYPE_FAILURE, stringCodec, strictStringCodec, numberCodec, booleanCodec, passthroughCodec, WHOLE, LINES, ENV_DEFAULT, NAMED_SPLIT_POLICIES, ALLOWED_SPLIT_FORMATS, DUPLICATE_KEYS, ONE, COUNT, VOWEL_INITIAL, ENV_INDEX_PLACEHOLDER = `{index}`, STDIN_WHENS, STDIN_CONSUMES, DEFAULT_STDIN_BINDING, FLAG_KINDS, NORMALIZED_FLAG_SCHEMA_KEYS, STDIN_CAPABLE_FLAG_KINDS, COLLECTION_FLAG_KINDS, KIND_SPECIFIC_FLAG_FIELDS, FlagBuilder = class e {
  schema;
  constructor(e) {
    this.schema = e;
  }
  complete(t) {
    return new e({ ...this.schema, ...typeof t == `function` ? { completion: t, completionValues: undefined } : { completion: undefined, completionValues: [...t] } });
  }
  allowHyphenValues() {
    return assertValidFlagDefinition(this.schema.kind, { allowHyphenValues: true }), new e({ ...this.schema, allowHyphenValues: true });
  }
  default(t, n) {
    let r = { ...this.schema, presence: `defaulted`, defaultValue: t, defaultDescription: n?.description };
    return assertValidFlagDefault(undefined, r), new e(r);
  }
  required() {
    return new e({ ...this.schema, presence: `required` });
  }
  sensitive(t = true) {
    return new e({ ...this.schema, sensitive: t || this.schema.prompt?.kind === `password` || this.schema.prompt?.sensitive === true });
  }
  alias(t, n) {
    return new e({ ...this.schema, aliases: [...this.schema.aliases, { name: t, hidden: n?.hidden ?? false }] });
  }
  env(t, n) {
    return typeof t == `string` ? new e({ ...this.schema, envVar: t, envIndexed: undefined, envFromName: false, envAbsolute: n?.absolute === true, envEmpty: normalizeEnvEmpty(n?.empty) }) : isIndexedEnvBinding(t) ? nextFlag({ ...this.schema, envVar: undefined, envIndexed: normalizeIndexedEnvBinding(t), envFromName: false, envAbsolute: n?.absolute === true, envEmpty: normalizeEnvEmpty(n?.empty) }) : new e({ ...this.schema, envVar: undefined, envIndexed: undefined, envFromName: true, envAbsolute: t?.absolute === true, envEmpty: normalizeEnvEmpty(t?.empty) });
  }
  stdin(t) {
    return assertStdinCapableKind(this.schema.kind), new e({ ...this.schema, stdin: normalizeStdinBinding(t) });
  }
  config(t) {
    return new e({ ...this.schema, configPath: t });
  }
  describe(t) {
    return new e({ ...this.schema, description: t });
  }
  group(t) {
    return new e({ ...this.schema, group: t });
  }
  advanced() {
    return new e({ ...this.schema, advanced: true });
  }
  prompt(t) {
    return new e({ ...this.schema, prompt: t, sensitive: this.schema.sensitive || t.kind === `password` || t.sensitive === true });
  }
  deprecated(t) {
    return new e({ ...this.schema, deprecated: t ?? true });
  }
  propagate() {
    return new e({ ...this.schema, propagate: true });
  }
  int(e = true) {
    return nextFlag({ ...this.schema, numberConstraints: { ...this.schema.numberConstraints, int: e } });
  }
  min(e) {
    let t = { ...this.schema.numberConstraints, min: e };
    return assertNumberConstraints(t), nextFlag({ ...this.schema, numberConstraints: t });
  }
  max(e) {
    let t = { ...this.schema.numberConstraints, max: e };
    return assertNumberConstraints(t), nextFlag({ ...this.schema, numberConstraints: t });
  }
  finite(e = true) {
    return nextFlag({ ...this.schema, numberConstraints: { ...this.schema.numberConstraints, finite: e } });
  }
  nonEmpty(e = true) {
    return nextFlag({ ...this.schema, stringConstraints: { ...this.schema.stringConstraints, nonEmpty: e } });
  }
  minLength(e) {
    let t = { ...this.schema.stringConstraints, minLength: e };
    return assertStringConstraints(t), nextFlag({ ...this.schema, stringConstraints: t });
  }
  maxLength(e) {
    let t = { ...this.schema.stringConstraints, maxLength: e };
    return assertStringConstraints(t), nextFlag({ ...this.schema, stringConstraints: t });
  }
  pattern(e) {
    return nextFlag({ ...this.schema, stringConstraints: { ...this.schema.stringConstraints, pattern: e } });
  }
  separator(e) {
    return normalizeSplitPolicy(`cli`, e), nextFlag({ ...this.schema, separator: e });
  }
  split(e) {
    let t = normalizeSplitOptions(e, this.schema.split);
    return nextFlag({ ...this.schema, ...t.setsSeparator ? { separator: t.separator } : {}, split: t.split });
  }
  duplicateKeys(e) {
    return nextFlag({ ...this.schema, duplicateKeys: e });
  }
  standard(e) {
    let t = isCollection(flagCardinality(this.schema));
    return nextFlag({ ...this.schema, ...t ? { aggregateStandard: e } : { standard: e } });
  }
  unique(e = true) {
    return nextFlag({ ...this.schema, unique: e });
  }
  negatable(e) {
    return nextFlag({ ...this.schema, negation: { alias: e?.alias, hidden: e?.hidden ?? false } });
  }
  duplicates(e) {
    return nextFlag({ ...this.schema, duplicates: e });
  }
}, flag, ARG_KINDS, COLLECTION_ARG_FIELDS, KIND_SPECIFIC_ARG_FIELDS, NORMALIZED_ARG_SCHEMA_KEYS, ArgBuilder = class e {
  schema;
  constructor(e) {
    this.schema = e;
  }
  complete(t) {
    return new e({ ...this.schema, completion: t });
  }
  required() {
    return new e({ ...this.schema, presence: `required` });
  }
  optional() {
    return new e({ ...this.schema, presence: `optional` });
  }
  default(t, n) {
    let r = { ...this.schema, presence: `defaulted`, defaultValue: t, defaultDescription: n?.description };
    return assertValidArgDefault(undefined, r), new e(r);
  }
  variadic() {
    return nextArg({ ...this.schema, variadic: true });
  }
  separator(e) {
    return normalizeSplitPolicy(`cli`, e), nextArg({ ...this.schema, separator: e });
  }
  split(e) {
    let t = normalizeSplitOptions(e, this.schema.split);
    return nextArg({ ...this.schema, ...t.setsSeparator ? { separator: t.separator } : {}, split: t.split });
  }
  unique(e = true) {
    return (this.schema.kind === `keyValue` || this.schema.variadic !== true) && assertValidArgDefinition(this.schema.kind, { ...this.schema, unique: true }), nextArg({ ...this.schema, unique: e });
  }
  duplicateKeys(e) {
    return nextArg({ ...this.schema, duplicateKeys: e });
  }
  standard(e) {
    let t = isCollection(argCardinality(this.schema));
    return nextArg({ ...this.schema, ...t ? { aggregateStandard: e } : { standard: e } });
  }
  stdin(t) {
    return new e({ ...this.schema, stdin: normalizeStdinBinding(t) });
  }
  env(t, n) {
    return typeof t == `string` ? new e({ ...this.schema, envVar: t, envIndexed: undefined, envFromName: false, envAbsolute: n?.absolute === true, envEmpty: normalizeEnvEmpty(n?.empty) }) : isIndexedEnvBinding(t) ? nextArg({ ...this.schema, envVar: undefined, envIndexed: normalizeIndexedEnvBinding(t), envFromName: false, envAbsolute: n?.absolute === true, envEmpty: normalizeEnvEmpty(n?.empty) }) : new e({ ...this.schema, envVar: undefined, envIndexed: undefined, envFromName: true, envAbsolute: t?.absolute === true, envEmpty: normalizeEnvEmpty(t?.empty) });
  }
  config(t) {
    return new e({ ...this.schema, configPath: t });
  }
  prompt(t) {
    return new e({ ...this.schema, prompt: t, sensitive: this.schema.sensitive || t.kind === `password` || t.sensitive === true });
  }
  sensitive(t = true) {
    return new e({ ...this.schema, sensitive: t || this.schema.prompt?.kind === `password` || this.schema.prompt?.sensitive === true });
  }
  describe(t) {
    return new e({ ...this.schema, description: t });
  }
  group(t) {
    return new e({ ...this.schema, group: t });
  }
  deprecated(t) {
    return new e({ ...this.schema, deprecated: t ?? true });
  }
  int(e = true) {
    return nextArg({ ...this.schema, numberConstraints: { ...this.schema.numberConstraints, int: e } });
  }
  min(e) {
    let t = { ...this.schema.numberConstraints, min: e };
    return assertNumberConstraints(t), nextArg({ ...this.schema, numberConstraints: t });
  }
  max(e) {
    let t = { ...this.schema.numberConstraints, max: e };
    return assertNumberConstraints(t), nextArg({ ...this.schema, numberConstraints: t });
  }
  finite(e = true) {
    return nextArg({ ...this.schema, numberConstraints: { ...this.schema.numberConstraints, finite: e } });
  }
  nonEmpty(e = true) {
    return nextArg({ ...this.schema, stringConstraints: { ...this.schema.stringConstraints, nonEmpty: e } });
  }
  minLength(e) {
    let t = { ...this.schema.stringConstraints, minLength: e };
    return assertStringConstraints(t), nextArg({ ...this.schema, stringConstraints: t });
  }
  maxLength(e) {
    let t = { ...this.schema.stringConstraints, maxLength: e };
    return assertStringConstraints(t), nextArg({ ...this.schema, stringConstraints: t });
  }
  pattern(e) {
    return nextArg({ ...this.schema, stringConstraints: { ...this.schema.stringConstraints, pattern: e } });
  }
}, arg, CONSTRAINT_KINDS, RESOLUTION_ORDER, PROMPT_RANK, CommandBuilder = class e {
  schema;
  handler;
  _subcommands;
  _executionSteps;
  constructor(e, t, n, r) {
    this.schema = e, this.handler = t, this._subcommands = n ?? [], this._executionSteps = r ?? [];
  }
  helpTopic(t, n) {
    return checkHelpTopic(t, n), new e({ ...this.schema, helpTopics: { ...this.schema.helpTopics, [t]: n } }, this.handler, this._subcommands, this._executionSteps);
  }
  constrain(t) {
    let n = [...this.schema.constraints ?? [], ...t(constraintBuilder(this.schema))];
    if (n.length === 0)
      return this;
    let r = { ...this.schema, constraints: n };
    return checkCommandConstraints(r), new e(r, this.handler, this._subcommands, this._executionSteps);
  }
  validate(t, n) {
    if (!isStandardSchemaV1(t))
      throw new CLIError(`Command validation requires a Standard Schema v1 validator`, { code: `INVALID_SCHEMA`, details: { command: this.schema.name } });
    let r = [...this.schema.validators ?? [], { schema: t, input: n?.input ?? `flags` }];
    return new e({ ...this.schema, validators: r }, this.handler, this._subcommands, this._executionSteps);
  }
  interactive(t) {
    let n = t;
    return new e({ ...this.schema, interactive: n }, this.handler, this._subcommands, this._executionSteps);
  }
  derive(t) {
    let n = t;
    return new e({ ...this.schema, hasAction: false }, undefined, this._subcommands, [...this._executionSteps, { kind: `derive`, handler: n }]);
  }
  middleware(t) {
    return new e({ ...this.schema, hasAction: false }, undefined, this._subcommands, [...this._executionSteps, { kind: `middleware`, handler: t._handler }]);
  }
  description(t) {
    return new e({ ...this.schema, description: t }, this.handler, this._subcommands, this._executionSteps);
  }
  details(t) {
    return new e({ ...this.schema, details: t }, this.handler, this._subcommands, this._executionSteps);
  }
  alias(t) {
    return new e({ ...this.schema, aliases: [...this.schema.aliases, t] }, this.handler, this._subcommands, this._executionSteps);
  }
  hidden() {
    return new e({ ...this.schema, hidden: true }, this.handler, this._subcommands, this._executionSteps);
  }
  example(t, n) {
    let r = n === undefined ? { command: t } : { command: t, description: n };
    return new e({ ...this.schema, examples: [...this.schema.examples, r] }, this.handler, this._subcommands, this._executionSteps);
  }
  flag(t, n) {
    let r = withCommandFlag(this.schema, t, n.schema);
    return new e(r, undefined, this._subcommands, this._executionSteps);
  }
  flags(t) {
    assertUsableFlagRecord(this.schema.name, t);
    let n = this.schema, r = t;
    for (let e of Object.getOwnPropertyNames(r)) {
      let t = r[e];
      if (t === undefined)
        throw new CLIError(`Command '${n.name}' flag --${e} requires a flag builder`, { code: `INVALID_SCHEMA`, details: { command: n.name, flag: e } });
      n = withCommandFlag(n, e, t.schema);
    }
    return new e({ ...n, hasAction: false }, undefined, this._subcommands, this._executionSteps);
  }
  arg(t, n) {
    let r = withEnvFromName(t, n.schema);
    validateArgEntry(this.schema.name, t, r, this.schema.flags, this.schema.args);
    let i = { name: t, schema: r }, a = [...this.schema.args, i];
    return new e({ ...this.schema, args: a, hasAction: false }, undefined, this._subcommands, this._executionSteps);
  }
  command(t) {
    let n = { ...this.schema, commands: [...this.schema.commands, t.schema] };
    return validateCommandFlagTree(n), new e(n, this.handler, [...this._subcommands, eraseBuilder(t)], this._executionSteps);
  }
  action(t) {
    return new e({ ...this.schema, hasAction: true }, t, this._subcommands, this._executionSteps);
  }
}, absent, STDIN_OCCURRENCE, NEGATED_OCCURRENCE, INCREMENT_OCCURRENCE, sensitiveFlagDiagnostics, deferredFlagDiagnostics, deferredCustomFlags, WHOLE_TOKEN, SHELLS, rootBooleanSchema, ROOT_OUTPUT_NAMES, ROOT_LONG_SPELLINGS, ROOT_SHORT_SPELLINGS, CSI, emitLink, ESCAPE_OR_CHARACTER, SHORTHAND_HOSTS, PromptCancelledError, EXAMPLE_TOKEN, noopSpinnerHandle, noopProgressHandle, StaticSpinnerHandle = class {
  write;
  onStop;
  stopped = false;
  constructor(e, t, n) {
    this.write = t, this.onStop = n, writeLine(t, e), bindMethods(this);
  }
  update(e) {}
  succeed(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), e !== undefined && writeLine(this.write, e));
  }
  fail(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), e !== undefined && writeLine(this.write, e));
  }
  stop() {
    this.stopped || (this.stopped = true, this.onStop?.());
  }
  async wrap(e, t) {
    try {
      let n = await e;
      return this.succeed(typeof t?.succeed == `function` ? t.succeed(n) : t?.succeed), n;
    } catch (e) {
      let n;
      try {
        n = typeof t?.fail == `function` ? t.fail(e) : t?.fail;
      } finally {
        this.fail(n);
      }
      throw e;
    }
  }
}, StaticProgressHandle = class {
  write;
  onStop;
  stopped = false;
  constructor(e, t, n) {
    this.write = t, this.onStop = n, e !== undefined && writeLine(t, e), bindMethods(this);
  }
  increment(e) {}
  update(e) {}
  done(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), e !== undefined && writeLine(this.write, e));
  }
  fail(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), e !== undefined && writeLine(this.write, e));
  }
}, HIDE_CURSOR = `\x1B[?25l`, SHOW_CURSOR = `\x1B[?25h`, ERASE_LINE = `\x1B[2K`, SPINNER_FRAMES, TTYSpinnerHandle = class {
  write;
  onStop;
  line;
  stopped = false;
  timer;
  frameIndex = 0;
  text;
  constructor(e, t, n, r) {
    this.write = t, this.onStop = n, this.line = r, this.text = e, r === undefined && t(HIDE_CURSOR), this.render(), r?.animated !== false && (this.timer = setInterval(() => {
      this.frameIndex = (this.frameIndex + 1) % SPINNER_FRAMES.length, this.render(), this.line?.animated === false && this.cleanup();
    }, 80)), bindMethods(this);
  }
  render() {
    let e = `${SPINNER_FRAMES[this.frameIndex] ?? SPINNER_FRAMES[0]} ${this.text}`;
    this.line === undefined ? this.write(`\r${ERASE_LINE}${e}`) : this.line.update(e);
  }
  cleanup() {
    this.timer !== undefined && (clearInterval(this.timer), this.timer = undefined), this.line === undefined && this.write(`\r${ERASE_LINE}${SHOW_CURSOR}`);
  }
  update(e) {
    this.stopped || (this.text = e, this.render());
  }
  succeed(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.cleanup(), this.line === undefined ? e !== undefined && writeLine(this.write, `\u2713 ${e}`) : this.line.finish(e === undefined ? undefined : `\u2713 ${e}`));
  }
  fail(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.cleanup(), this.line === undefined ? e !== undefined && writeLine(this.write, `\u2717 ${e}`) : this.line.finish(e === undefined ? undefined : `\u2717 ${e}`));
  }
  stop() {
    this.stopped || (this.stopped = true, this.onStop?.(), this.cleanup(), this.line?.finish());
  }
  async wrap(e, t) {
    try {
      let n = await e;
      return this.succeed(typeof t?.succeed == `function` ? t.succeed(n) : t?.succeed), n;
    } catch (e) {
      let n;
      try {
        n = typeof t?.fail == `function` ? t.fail(e) : t?.fail;
      } finally {
        this.fail(n);
      }
      throw e;
    }
  }
}, TTYProgressHandle = class {
  write;
  onStop;
  line;
  stopped = false;
  timer;
  current = 0;
  total;
  label;
  pulsePos = 0;
  pulseDir = 1;
  constructor(e, t, n, r) {
    this.write = t, this.onStop = n, this.line = r, this.total = e.total, this.label = e.label ?? ``, r === undefined && t(HIDE_CURSOR), this.render(), this.total === undefined && r?.animated !== false && (this.timer = setInterval(() => {
      this.advancePulse(), this.render(), this.line?.animated === false && this.cleanup();
    }, 80)), bindMethods(this);
  }
  advancePulse() {
    this.pulsePos += this.pulseDir, this.pulsePos + 3 > 20 ? (this.pulseDir = -1, this.pulsePos = 17) : this.pulsePos < 0 && (this.pulseDir = 1, this.pulsePos = 0);
  }
  render() {
    let e = `${this.total === undefined ? this.renderIndeterminate() : this.renderDeterminate(this.total)}${this.label.length > 0 ? ` ${this.label}` : ``}`;
    this.line === undefined ? this.write(`\r${ERASE_LINE}${e}`) : this.line.update(e);
  }
  renderDeterminate(e) {
    let t = e > 0 ? Math.max(0, Math.min(this.current / e, 1)) : 0, n = Math.round(t * 20), r = 20 - n, i = Math.round(t * 100);
    return `[${`\u2588`.repeat(n)}${`\u2591`.repeat(r)}] ${String(i)}%`;
  }
  renderIndeterminate() {
    let e = ``;
    for (let t = 0;t < 20; t++)
      e += t >= this.pulsePos && t < this.pulsePos + 3 ? `\u2588` : `\u2591`;
    return `[${e}]`;
  }
  cleanup() {
    this.timer !== undefined && (clearInterval(this.timer), this.timer = undefined), this.line === undefined && this.write(`\r${ERASE_LINE}${SHOW_CURSOR}`);
  }
  increment(e) {
    this.stopped || (this.current += e ?? 1, this.render());
  }
  update(e) {
    this.stopped || (this.current = e, this.render());
  }
  done(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.cleanup(), this.line === undefined ? e !== undefined && writeLine(this.write, `\u2713 ${e}`) : this.line.finish(e === undefined ? undefined : `\u2713 ${e}`));
  }
  fail(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.cleanup(), this.line === undefined ? e !== undefined && writeLine(this.write, `\u2717 ${e}`) : this.line.finish(e === undefined ? undefined : `\u2717 ${e}`));
  }
}, CaptureSpinnerHandle = class {
  events;
  onStop;
  stopped = false;
  constructor(e, t, n) {
    this.events = t, this.onStop = n, t.push({ type: `spinner:start`, text: e }), bindMethods(this);
  }
  update(e) {
    this.stopped || this.events.push({ type: `spinner:update`, text: e });
  }
  succeed(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.events.push({ type: `spinner:succeed`, text: e ?? `` }));
  }
  fail(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.events.push({ type: `spinner:fail`, text: e ?? `` }));
  }
  stop() {
    this.stopped || (this.stopped = true, this.onStop?.(), this.events.push({ type: `spinner:stop` }));
  }
  async wrap(e, t) {
    try {
      let n = await e;
      return this.succeed(typeof t?.succeed == `function` ? t.succeed(n) : t?.succeed), n;
    } catch (e) {
      let n;
      try {
        n = typeof t?.fail == `function` ? t.fail(e) : t?.fail;
      } finally {
        this.fail(n);
      }
      throw e;
    }
  }
}, CaptureProgressHandle = class {
  events;
  onStop;
  stopped = false;
  constructor(e, t, n) {
    this.events = t, this.onStop = n, t.push({ type: `progress:start`, label: e.label ?? ``, total: e.total }), bindMethods(this);
  }
  increment(e) {
    this.stopped || this.events.push({ type: `progress:increment`, delta: e ?? 1 });
  }
  update(e) {
    this.stopped || this.events.push({ type: `progress:update`, value: e });
  }
  done(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.events.push({ type: `progress:done`, text: e }));
  }
  fail(e) {
    this.stopped || (this.stopped = true, this.onStop?.(), this.events.push({ type: `progress:fail`, text: e }));
  }
}, ActivityBlock = class {
  write;
  getTerminalSize;
  lines = /* @__PURE__ */ new Set;
  renderedLines = 0;
  cursorHidden = false;
  staticFallback = false;
  frame;
  constructor(e, t) {
    this.write = e, this.getTerminalSize = t;
  }
  line(e) {
    let t = { text: undefined, label: e };
    this.lines.add(t);
    let n = this;
    return { get animated() {
      return !n.staticFallback;
    }, update: (e) => {
      if (!this.lines.has(t))
        return;
      let n = t.text === undefined;
      t.text = e.replace(/[\r\n]+/g, ` `), this.render(undefined, n ? t : undefined);
    }, finish: (e) => {
      this.lines.delete(t) && (this.render(e?.replace(/[\r\n]+/g, ` `)), this.lines.size === 0 && (this.staticFallback = false));
    } };
  }
  writeMessage(e, t) {
    this.clear(this.readSize()), e(t), this.render();
  }
  readSize() {
    if (!this.staticFallback)
      try {
        let e = this.getTerminalSize?.();
        if (e !== undefined && Number.isInteger(e.rows) && e.rows > 1 && Number.isInteger(e.columns) && e.columns > 0)
          return e;
      } catch {}
  }
  showCursor() {
    this.cursorHidden &&= (this.write(`\x1B[?25h`), false);
  }
  clear(e) {
    if (this.frame = undefined, this.renderedLines !== 0) {
      if (e === undefined)
        this.write(`\r
`), this.staticFallback = true;
      else {
        let t = Math.min(this.renderedLines, e.rows - 1);
        this.write(`\x1B[${t}A\r\x1B[J`);
      }
      this.renderedLines = 0;
    }
  }
  render(e, t) {
    let n = this.readSize();
    if (n === undefined) {
      this.clear(n), this.showCursor(), this.lines.size > 0 && (this.staticFallback = true);
      let r = e ?? t?.label;
      r !== undefined && this.write(`${r}
`);
      return;
    }
    let r = [...this.lines].flatMap((e) => e.text === undefined ? [] : [e.text]), i = n.rows - 1, a = r.length <= i ? r : [...r.slice(0, i - 1), `${r.length - i + 1} more activities`], o = a.map((e) => `\r${e}
`).join(``);
    e === undefined && this.cursorHidden && this.renderedLines === a.length && this.frame?.text === o && this.frame.columns === n.columns && this.frame.rows === n.rows || (this.clear(n), e !== undefined && this.write(`${e}
`), a.length === 0 ? this.showCursor() : (this.cursorHidden ||= (this.write(`\x1B[?25l`), true), this.write(`\x1B[?7l${o}\r\x1B[?7h`), this.renderedLines = a.length, this.frame = { text: o, columns: n.columns, rows: n.rows }));
  }
}, noopWrite$1 = () => {}, requestedExitCodes, OutputChannel = class {
  options;
  policy;
  jsonMode;
  verbosity;
  isTTY;
  terminalSize;
  color;
  isHyperlinkSupported;
  activityWrite;
  constructor(e) {
    this.activityWrite = e.stderr, this.options = { ...e, stdout: (t) => this.writeMessage(e.stdout, t), stderr: (t) => this.writeMessage(e.stderr, t) }, this.policy = resolveOutputPolicy(e), this.jsonMode = e.jsonMode, this.verbosity = this.policy.verbosity, this.isTTY = e.isTTY, this.terminalSize = e.terminalSize, this.color = O(e.color), this.isHyperlinkSupported = e.isHyperlinkSupported, bindMethods(this);
  }
  log(e) {
    writeLine(resolveWriterForStream(this.options, resolveTextStream(this.policy)), e);
  }
  info(e) {
    shouldEmitInfo(this.policy) && writeLine(resolveWriterForStream(this.options, resolveTextStream(this.policy)), e);
  }
  status(e) {
    shouldEmitInfo(this.policy) && writeLine(this.options.stderr, e);
  }
  warn(e) {
    writeLine(this.options.stderr, e);
  }
  error(e) {
    writeLine(this.options.stderr, e);
  }
  setExitCode(e) {
    setRequestedExitCode(this, e);
  }
  json(e) {
    let t = this.isTTY && !this.jsonMode, n = JSON.stringify(e, null, t ? 2 : undefined);
    writeLine(this.options.stdout, t && n !== undefined ? colorJson(n, this.color) : n);
  }
  table(e, t, n) {
    let { columns: r, options: i } = resolveTableArgs(t, n), a = resolveTableFormat(this.policy, i), o = r ?? inferColumns(e);
    if (a === `json`) {
      writeLine(this.options.stdout, JSON.stringify(projectTableRows(e, o)));
      return;
    }
    let s = formatTable(e, o);
    s.length !== 0 && writeLine(resolveTextTableWriter(this.options, this.policy, a, i), s);
  }
  activeCleanups = /* @__PURE__ */ new Map;
  concurrent = false;
  activityBlock;
  writeMessage(e, t) {
    this.activityBlock === undefined ? e(t) : this.activityBlock.writeMessage(e, t);
  }
  stopActive() {
    for (let e of [...this.activeCleanups.values()])
      e();
    this.activeCleanups.clear();
  }
  startActivity(e, t) {
    this.activeCleanups.size > 0 && (!e || !this.concurrent) && this.stopActive(), this.concurrent = e;
    let n = {}, r = t(() => this.activeCleanups.delete(n));
    return r.cleanup !== undefined && this.activeCleanups.set(n, r.cleanup), r.handle;
  }
  concurrentLine(e) {
    return this.activityBlock ??= new ActivityBlock(this.activityWrite, this.options.getTerminalSize), this.activityBlock.line(e);
  }
  spinner(e, t) {
    let n = resolveSpinnerPolicy(this.policy, t?.fallback ?? `silent`);
    return n.mode === `noop` ? createSpinnerHandleFromPolicy(n, e, this.activityWrite).handle : this.startActivity(t?.concurrent ?? false, (r) => createSpinnerHandleFromPolicy(n, e, this.activityWrite, r, t?.concurrent && n.mode === `tty` ? this.concurrentLine(e) : undefined));
  }
  progress(e) {
    let t = resolveProgressPolicy(this.policy, e.fallback ?? `silent`);
    return t.mode === `noop` ? createProgressHandleFromPolicy(t, e, this.activityWrite).handle : this.startActivity(e.concurrent ?? false, (n) => createProgressHandleFromPolicy(t, e, this.activityWrite, n, e.concurrent && t.mode === `tty` ? this.concurrentLine(e.label) : undefined));
  }
}, CaptureOutputChannel, sensitiveDiagnostics, CLI_SOURCE, STDIN_SOURCE, ENV_ACCESS_HINT, CANONICAL_COUNT, ABSENT, COMPATIBLE_PROMPT_KINDS, sensitiveFlagsByResult, streamStates, RENAME = `Rename the flag`, STRIPPED = `The root strips that token before dispatch`, BUILTIN_EFFECTS, BUILTIN_REMEDIES, VERSION_RESERVED;
var init_core_PEuS1fUp = __esm(() => {
  init_execution_D2qpoOK2();
  init_dist();
  OMIT = Symbol(`omit`);
  CLIError = class extends Error {
    name = `CLIError`;
    code;
    exitCode;
    suggest;
    details;
    constructor(e, t) {
      super(e, t.cause === undefined ? undefined : { cause: t.cause }), this.code = t.code, this.exitCode = t.exitCode ?? 1, this.suggest = t.suggest, this.details = t.details;
    }
    toJSON() {
      return { name: this.name, code: this.code, message: this.message, exitCode: this.exitCode, ...this.suggest !== undefined && { suggest: this.suggest }, ...this.details !== undefined && { details: toJsonSafeRecord(this.details) } };
    }
  };
  ParseError = class extends CLIError {
    name = `ParseError`;
    constructor(e, t) {
      super(e, { ...t, exitCode: t.exitCode ?? 2 });
    }
  };
  ValidationError = class extends CLIError {
    name = `ValidationError`;
    constructor(e, t) {
      super(e, { ...t, exitCode: t.exitCode ?? 2 });
    }
  };
  BUILTIN_SPECS = { help: { long: [`--help`], short: [`-h`], description: `Show this help message and exit` }, json: { long: [`--json`], short: [], description: `Emit machine-readable JSON output` }, quiet: { long: [`--quiet`], short: [`-q`], description: `Suppress informational output` } };
  BUILTIN_NAMES = [`help`, `json`, `quiet`];
  DEFAULT_BUILTINS = { help: `on`, json: `on`, quiet: `on` };
  boundaries = /* @__PURE__ */ new WeakMap;
  operands = /* @__PURE__ */ new WeakMap;
  sourceIndices = /* @__PURE__ */ new WeakMap;
  ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?)?$/;
  DURATION_UNITS = { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 };
  BYTE_UNITS = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 };
  STRING_TYPE_FAILURE = { ok: false, failure: { kind: `type`, expected: `string` } };
  NUMBER_TYPE_FAILURE = { ok: false, failure: { kind: `type`, expected: `number` } };
  BOOLEAN_TYPE_FAILURE = { ok: false, failure: { kind: `type`, expected: `boolean` } };
  stringCodec = { name: `string`, decode(e, t) {
    return typeof e == `string` ? { ok: true, value: e } : t === `prompt` || t === `config` && (typeof e == `number` || typeof e == `boolean`) ? { ok: true, value: String(e) } : STRING_TYPE_FAILURE;
  } };
  strictStringCodec = { name: `string`, decode(e) {
    return typeof e == `string` ? { ok: true, value: e } : STRING_TYPE_FAILURE;
  } };
  numberCodec = { name: `number`, decode(e) {
    if (typeof e == `number`)
      return Number.isNaN(e) ? NUMBER_TYPE_FAILURE : { ok: true, value: e };
    if (typeof e == `string` && e.trim() !== ``) {
      let t = Number(e);
      if (!Number.isNaN(t))
        return { ok: true, value: t };
    }
    return NUMBER_TYPE_FAILURE;
  } };
  booleanCodec = { name: `boolean`, decode(e, t) {
    if (t === `token`)
      return e === `true` || e === `1` ? { ok: true, value: true } : e === `false` || e === `0` ? { ok: true, value: false } : BOOLEAN_TYPE_FAILURE;
    if (typeof e == `boolean`)
      return { ok: true, value: e };
    if (typeof e == `string`) {
      let n = e.toLowerCase();
      if (n === `true` || n === `1` || n === `yes` || t === `prompt` && n === `y`)
        return { ok: true, value: true };
      if (n === `false` || n === `0` || n === `no` || n === `` || t === `prompt` && n === `n`)
        return { ok: true, value: false };
    }
    return BOOLEAN_TYPE_FAILURE;
  } };
  passthroughCodec = { name: `custom`, parseFn: undefined, decode(e) {
    return { ok: true, value: e };
  } };
  WHOLE = { format: `whole` };
  LINES = { format: `lines` };
  ENV_DEFAULT = { format: `delimiter`, delimiter: `,` };
  NAMED_SPLIT_POLICIES = { whole: WHOLE, lines: LINES, json: { format: `json` } };
  ALLOWED_SPLIT_FORMATS = { cli: [`whole`, `delimiter`], env: [`whole`, `delimiter`, `json`], stdin: [`whole`, `delimiter`, `lines`, `json`] };
  DUPLICATE_KEYS = [`first`, `last`, `error`];
  ONE = { kind: `one` };
  COUNT = { kind: `count` };
  VOWEL_INITIAL = /^[aeiou]/i;
  STDIN_WHENS = [`dash`, `missing`, `dash-or-missing`];
  STDIN_CONSUMES = [`exclusive`, `broadcast`];
  DEFAULT_STDIN_BINDING = { when: `dash-or-missing`, consume: `exclusive`, trim: false };
  FLAG_KINDS = [`string`, `number`, `boolean`, `enum`, `array`, `custom`, `count`, `keyValue`];
  NORMALIZED_FLAG_SCHEMA_KEYS = /* @__PURE__ */ `kind.completionValues.presence.defaultValue.defaultDescription.sensitive.aliases.stdin.envVar.envIndexed.envAbsolute.envEmpty.envFromName.configPath.description.group.enumValues.numberConstraints.stringConstraints.elementSchema.separator.split.duplicateKeys.unique.pathChecks.valueHint.prompt.parseFn.standard.aggregateStandard.deprecated.propagate.negation.allowHyphenValues.separateValue.variadic.duplicates`.split(`.`);
  STDIN_CAPABLE_FLAG_KINDS = [`string`, `number`, `boolean`, `enum`, `custom`, `array`, `keyValue`];
  COLLECTION_FLAG_KINDS = [`array`, `keyValue`];
  KIND_SPECIFIC_FLAG_FIELDS = [[`enumValues`, [`enum`]], [`numberConstraints`, [`number`]], [`stringConstraints`, [`string`]], [`pathChecks`, [`string`]], [`elementSchema`, COLLECTION_FLAG_KINDS], [`separator`, COLLECTION_FLAG_KINDS], [`split`, COLLECTION_FLAG_KINDS], [`aggregateStandard`, COLLECTION_FLAG_KINDS], [`parseFn`, [`custom`]], [`negation`, [`boolean`]], [`allowHyphenValues`, [`string`, `number`, `enum`, `array`, `custom`, `keyValue`]], [`separateValue`, [`boolean`]], [`variadic`, [`array`]]];
  flag = { string(e) {
    return e !== undefined && assertStringConstraints(e), new FlagBuilder(createFlagSchema(`string`, valueDefinitionFields(stringValue(e))));
  }, number(e) {
    return e !== undefined && assertNumberConstraints(e), new FlagBuilder(createFlagSchema(`number`, valueDefinitionFields(numberValue(e))));
  }, boolean(e) {
    return new FlagBuilder(createFlagSchema(`boolean`, { presence: `defaulted`, defaultValue: false, ...e?.separateValue ? { separateValue: true } : {} }));
  }, enum(e) {
    return new FlagBuilder(createFlagSchema(`enum`, { enumValues: e }));
  }, array(e, t) {
    return assertFlagElementBuilder(`array`, e), new FlagBuilder(createFlagSchema(`array`, { elementSchema: e.schema, ...t?.variadic ? { variadic: true } : {} }));
  }, custom(e) {
    return isStandardSchemaV1(e) ? new FlagBuilder(createFlagSchema(`custom`, valueDefinitionFields(standardValue(e)))) : new FlagBuilder(createFlagSchema(`custom`, valueDefinitionFields(customValue(e))));
  }, url(e) {
    return new FlagBuilder(createFlagSchema(`custom`, valueDefinitionFields(urlValue(e))));
  }, path(e) {
    return new FlagBuilder(createFlagSchema(`string`, valueDefinitionFields(pathValue(e))));
  }, date(e) {
    return new FlagBuilder(createFlagSchema(`custom`, valueDefinitionFields(dateValue(e))));
  }, duration() {
    return new FlagBuilder(createFlagSchema(`custom`, valueDefinitionFields(durationValue())));
  }, bytes() {
    return new FlagBuilder(createFlagSchema(`custom`, valueDefinitionFields(bytesValue())));
  }, count() {
    return new FlagBuilder(createFlagSchema(`count`, { presence: `defaulted`, defaultValue: 0 }));
  }, keyValue(e) {
    return e !== undefined && assertFlagElementBuilder(`keyValue`, e), new FlagBuilder(createFlagSchema(`keyValue`, { valueHint: `key=value`, ...e === undefined ? {} : { elementSchema: e.schema } }));
  } };
  ARG_KINDS = [`string`, `number`, `boolean`, `enum`, `custom`, `keyValue`];
  COLLECTION_ARG_FIELDS = [`separator`, `split`];
  KIND_SPECIFIC_ARG_FIELDS = [[`enumValues`, `enum`], [`numberConstraints`, `number`], [`stringConstraints`, `string`], [`pathChecks`, `string`], [`parseFn`, `custom`], [`duplicateKeys`, `keyValue`], [`elementSchema`, `keyValue`]];
  NORMALIZED_ARG_SCHEMA_KEYS = /* @__PURE__ */ `kind.presence.variadic.stdin.defaultValue.defaultDescription.sensitive.description.group.envVar.envIndexed.envAbsolute.envEmpty.envFromName.configPath.prompt.enumValues.elementSchema.numberConstraints.stringConstraints.pathChecks.valueHint.parseFn.separator.split.duplicateKeys.unique.standard.aggregateStandard.deprecated`.split(`.`);
  arg = { string(e) {
    return e !== undefined && assertStringConstraints(e), new ArgBuilder(createArgSchema(`string`, valueDefinitionFields(stringValue(e))));
  }, number(e) {
    return e !== undefined && assertNumberConstraints(e), new ArgBuilder(createArgSchema(`number`, valueDefinitionFields(numberValue(e))));
  }, boolean() {
    return new ArgBuilder(createArgSchema(`boolean`, valueDefinitionFields(booleanValue())));
  }, keyValue(e) {
    return e !== undefined && assertArgElementBuilder(`keyValue`, e), new ArgBuilder(createArgSchema(`keyValue`, { valueHint: `key=value`, ...e === undefined ? {} : { elementSchema: e.schema } }));
  }, enum(e) {
    return new ArgBuilder(createArgSchema(`enum`, { enumValues: e }));
  }, custom(e) {
    return isStandardSchemaV1(e) ? new ArgBuilder(createArgSchema(`custom`, valueDefinitionFields(standardValue(e)))) : new ArgBuilder(createArgSchema(`custom`, valueDefinitionFields(stringParsedValue(e))));
  }, url(e) {
    return new ArgBuilder(createArgSchema(`custom`, valueDefinitionFields(urlValue(e))));
  }, path(e) {
    return new ArgBuilder(createArgSchema(`string`, valueDefinitionFields(pathValue(e))));
  }, date(e) {
    return new ArgBuilder(createArgSchema(`custom`, valueDefinitionFields(dateValue(e))));
  }, duration() {
    return new ArgBuilder(createArgSchema(`custom`, valueDefinitionFields(durationValue())));
  }, bytes() {
    return new ArgBuilder(createArgSchema(`custom`, valueDefinitionFields(bytesValue())));
  } };
  CONSTRAINT_KINDS = [`conflicts`, `requires`, `exactlyOne`, `atMostOne`, `allOrNone`];
  RESOLUTION_ORDER = [`cli`, `stdin`, `env`, `config`, `prompt`, `default`];
  PROMPT_RANK = RESOLUTION_ORDER.indexOf(`prompt`);
  absent = Object.freeze({ present: false, count: 0, occurrences: Object.freeze([]) });
  STDIN_OCCURRENCE = { kind: `stdin` };
  NEGATED_OCCURRENCE = { kind: `negated` };
  INCREMENT_OCCURRENCE = { kind: `increment` };
  sensitiveFlagDiagnostics = /* @__PURE__ */ new WeakMap;
  deferredFlagDiagnostics = /* @__PURE__ */ new WeakMap;
  deferredCustomFlags = /* @__PURE__ */ new WeakMap;
  WHOLE_TOKEN = { format: `whole` };
  SHELLS = Object.freeze([`bash`, `zsh`, `fish`, `powershell`]);
  ROOT_OUTPUT_NAMES = [`json`, `quiet`];
  ROOT_LONG_SPELLINGS = spellingIndex(`long`);
  ROOT_SHORT_SPELLINGS = spellingIndex(`short`);
  CSI = /\x1b\[[0-?]*[ -/]*[@-~]/gu;
  ESCAPE_OR_CHARACTER = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\))|./gsu;
  SHORTHAND_HOSTS = { github: `https://github.com`, gitlab: `https://gitlab.com`, bitbucket: `https://bitbucket.org` };
  PromptCancelledError = class extends CLIError {
    name = `PromptCancelledError`;
    reason;
    constructor(e = `cancel`) {
      super(`Prompt cancelled`, { code: `PROMPT_CANCELLED`, exitCode: 130, details: { reason: e } }), this.reason = e;
    }
  };
  EXAMPLE_TOKEN = /(?:'[^']*'|"[^"]*"|\S)+/g;
  noopSpinnerHandle = { update() {}, succeed() {}, fail() {}, stop() {}, wrap(e) {
    return e;
  } };
  noopProgressHandle = { increment() {}, update() {}, done() {}, fail() {} };
  SPINNER_FRAMES = [`\u280B`, `\u2819`, `\u2839`, `\u2838`, `\u283C`, `\u2834`, `\u2826`, `\u2827`, `\u2807`, `\u280F`];
  requestedExitCodes = /* @__PURE__ */ new WeakMap;
  CaptureOutputChannel = class extends OutputChannel {
    activity;
    constructor(e, t) {
      super(e), this.activity = t;
    }
    spinner(e, t) {
      return this.startActivity(t?.concurrent ?? false, (t) => {
        let n = new CaptureSpinnerHandle(e, this.activity, t);
        return { handle: n, cleanup: n.stop };
      });
    }
    progress(e) {
      return this.startActivity(e.concurrent ?? false, (t) => {
        let n = new CaptureProgressHandle(e, this.activity, t);
        return { handle: n, cleanup: n.done };
      });
    }
  };
  sensitiveDiagnostics = /* @__PURE__ */ new WeakMap;
  CLI_SOURCE = { kind: `cli` };
  STDIN_SOURCE = { kind: `stdin` };
  ENV_ACCESS_HINT = Symbol.for(`@kjanat/dreamcli/env-access-hint`);
  CANONICAL_COUNT = /^(?:0|[1-9][0-9]*)$/;
  ABSENT = { kind: `absent` };
  COMPATIBLE_PROMPT_KINDS = { boolean: [`confirm`], string: [`input`, `password`, `select`], number: [`input`], enum: [`select`, `input`], array: [`multiselect`], custom: [`input`, `password`, `select`, `confirm`, `multiselect`], count: [], keyValue: [] };
  sensitiveFlagsByResult = /* @__PURE__ */ new WeakMap;
  streamStates = /* @__PURE__ */ new WeakMap;
  BUILTIN_EFFECTS = { help: `A help request renders before flags are parsed`, json: STRIPPED, quiet: STRIPPED };
  BUILTIN_REMEDIES = { help: releaseRemedy(`help`), json: releaseRemedy(`json`), quiet: releaseRemedy(`quiet`, `use out.status() for output that root --quiet suppresses`) };
  VERSION_RESERVED = { rootSpelling: `--version`, effect: `The root intercepts that token before dispatch`, remedy: RENAME };
});

var __defProp2, __exportAll = (e, t) => {
  let n = Object.setPrototypeOf({}, null);
  for (var r in e)
    __defProp2(n, r, { get: e[r], enumerable: true });
  return t & 1 || __defProp2(n, Symbol.toStringTag, { value: `Module` }), t & 2 ? n : Object.preventExtensions(n);
};
var init_rolldown_runtime_DOYBPklu = __esm(() => {
  __defProp2 = Object.defineProperty;
});

var DREAMCLI_VERSION = `5.7.0`, DREAMCLI_REVISION = `86eeabf`;
var init_version = () => {};

function versionTag() {
  let e = ` (${DREAMCLI_REVISION})`;
  return `@kjanat/dreamcli v${DREAMCLI_VERSION}${e}`;
}
function programTag(e) {
  return e.version === undefined ? e.name : `${e.name} v${e.version}`;
}
function resolveRootCompletionSurface(e, t = `subcommands`) {
  let n = resolveRootSurface(e), r = createRootFlags(builtinEnabled(e.builtins, `help`), e.version !== undefined, e.versionAlias), i = n.visibleDefaultCommand?.flags ?? {}, a = t === `surface` ? n.hasVisibleDefault : n.hasVisibleDefault && !n.hasVisibleSubcommands, o = n.visibleDefaultCommand, s = o !== undefined && n.visibleCommands.some((e) => e.name === o.name);
  return { visibleCommands: n.defaultRouted && o !== undefined && !s ? [o, ...n.visibleCommands] : n.defaultRouted ? n.visibleCommands : n.visibleSubcommands, visibleDefaultCommand: n.visibleDefaultCommand, rootFlags: r, defaultFlags: i, includeDefaultFlags: a };
}
function createRootFlags(e, t, n) {
  return { ...e ? { help: createSyntheticRootFlag(`Show help text`) } : {}, ...t ? { version: createFlagSchema(`boolean`, { description: `Show version`, aliases: n === undefined ? [] : [n] }) } : {} };
}
function createSyntheticRootFlag(e) {
  return createFlagSchema(`boolean`, { description: e });
}
function walkCommandTree(e, t = []) {
  let n = [];
  for (let r of e) {
    if (r.hidden)
      continue;
    let e = [...t, r], i = collectPropagatedFlags(e), a = { ...i, ...r.flags }, o = r.commands.filter((e) => !e.hidden);
    n.push({ path: e.map((e) => e.name), schema: r, propagatedFlags: i, mergedFlags: a, children: o }), o.length > 0 && n.push(...walkCommandTree(o, e));
  }
  return n;
}
function sanitizeShellIdentifier(e) {
  let t = e.replace(/[^a-zA-Z0-9_]/g, `_`);
  if (t === e)
    return t;
  let n = 2166136261;
  for (let t = 0;t < e.length; t += 1)
    n ^= e.charCodeAt(t), n = Math.imul(n, 16777619);
  return `${t}_${(n >>> 0).toString(16).padStart(8, `0`)}`;
}
function quoteShellArg(e) {
  return /^[a-zA-Z0-9_\-.]+$/.test(e) ? e : `'${e.replace(/'/g, `'\\''`)}'`;
}
function staticFlagCandidates(e) {
  return e.completionValues === undefined ? e.kind === `keyValue` ? undefined : valueEnumValues(flagValueSchema(e)) : [...new Set(e.completionValues)].filter((e) => e.length > 0 && !/\p{Cc}/u.test(e));
}
function hasDynamicCompletion(e) {
  let t = (e) => e.constraints?.some(excludesOtherInputs) || Object.values(e.flags).some((e) => acceptsArgv(e) && e.completion !== undefined) || e.args.some((e) => acceptsArgv(e.schema) && e.schema.completion !== undefined) || e.commands.some(t);
  return e.commands.some(t) || e.defaultCommand !== undefined && t(e.defaultCommand);
}
function hasCompletionConflicts(e) {
  let t = (e) => (e.constraints?.some(excludesOtherInputs) ?? false) || e.commands.some(t);
  return e.commands.some(t) || e.defaultCommand !== undefined && t(e.defaultCommand);
}
function separateBooleanForms(e, t) {
  return [...buildFlagLookup(e, t)].flatMap(([e, t]) => !t.negated && t.schema.separateValue === true ? [`--${e}`] : []);
}
function generateBashCompletion(e, t) {
  let n = `_${sanitizeShellIdentifier(t?.functionPrefix ?? e.name)}_completions`, r = resolveRootCompletionSurface(e, t?.rootMode), i = r.visibleCommands, a = walkCommandTree(i), o = { ...r.rootFlags, ...r.includeDefaultFlags ? r.defaultFlags : {} }, s = r.defaultFlags, c = builtinEnabled(e.builtins, `help`), l = e.configSettings, u = [`json`, `quiet`].filter((t) => builtinEnabled(e.builtins, t)).flatMap((e) => {
    let { long: t, short: n } = BUILTIN_SPECS[e];
    return [...n.map(escapeBashCasePatternValue), ...t.flatMap((e) => {
      let t = escapeBashCasePatternValue(e);
      return [t, `${t}=*`];
    })];
  }), d = l !== undefined || u.length > 0, f = [...u, ...l?.noConfigFlag === true ? [`--no-config`] : [], ...e.version === undefined ? [] : [`--version`, escapeBashCasePatternValue(`-${e.versionAlias ?? `V`}`)], ...e.completionsFlag === undefined ? [] : [`--completions`, `--completions=*`]], p = a.some(({ mergedFlags: e }) => Object.values(e).some((e) => e.allowHyphenValues)), m = d && Object.values(s).some((e) => e.allowHyphenValues), h = hasDynamicCompletion(e), g = [];
  if (g.push(`#!/usr/bin/env bash
# Bash completion for ${programTag(e)}
# Generated by ${versionTag()}
#
# Usage:  source <(${e.name} completions bash)
#
# Install permanently:
#   ${e.name} completions bash > /etc/bash_completion.d/${e.name}    # Linux
#   ${e.name} completions bash > $(brew --prefix)/etc/bash_completion.d/${e.name}  # macOS
#
# Requires: bash-completion (provides _init_completion)
`), emitBashReadlineHelpers(g, n), g.push(`${n}() {
	local cur prev words cword
	_init_completion -n =:/, || return
	COMPREPLY=()
	local readline_prefix="" readline_quote="" unquoted quote word
	if [[ $# -ge 2 && "$cur" == *"$2" ]]; then
		readline_prefix="\${cur%"$2"}"
	fi
	${n}_unquote "$readline_prefix"
	readline_prefix="$unquoted" readline_quote="$quote"
	local -a argv=()
	for word in "\${words[@]:1:cword-1}" "$cur"; do
		${n}_unquote "$word"
		argv+=("$unquoted")
	done
	cur="$unquoted"`), h && (g.push(`	local dynamic candidate`), g.push(`	if dynamic=$(command ${quoteShellArg(e.name)} __complete -- "\${argv[@]}" 2>/dev/null); then`), g.push(`		while IFS= read -r candidate; do`), g.push(`			[[ -n "$candidate" ]] || continue`), g.push(`			${n}_reply "$candidate"`), g.push(`		done <<< "$dynamic"`), g.push(`		return`), g.push(`	fi`)), g.push(``), emitBashOptionScan(g, n, a.length > 0, p, m, d, l), i.length > 0) {
    g.push(`	# Complete flags and subcommands for the active path`), g.push(`	case "$subcmd_path" in`);
    for (let e of a) {
      let t = e.path.join(` `), r = e.mergedFlags, i = collectFlagWords(r), a = dedupeWords(e.children.flatMap((e) => [e.name, ...e.aliases])).map(escapeForSingleQuote).join(` `), o = i.split(` `).filter(Boolean).map(escapeForSingleQuote).join(` `), s = a.length > 0 ? `${a} ${o}` : o;
      g.push(`		${quoteShellCasePattern(t)})`), emitBashValueCompletions(g, n, r, `			`, c ? e.schema.helpTopics : undefined), g.push(`			COMPREPLY=($(compgen -W '${s.trim()}' -- "$cur"))`), g.push(`			return`), g.push(`			;;`);
    }
    g.push(`		*)`), g.push(`			;;`), g.push(`	esac`), g.push(``);
  }
  emitBashValueCompletions(g, n, o, `	`, c ? r.visibleDefaultCommand?.helpTopics : undefined);
  let _ = dedupeWords([...i.flatMap((e) => [e.name, ...e.aliases]), ...collectFlagWords(o).split(` `).filter(Boolean)]).map(escapeForSingleQuote).join(` `);
  return g.push(`	COMPREPLY=($(compgen -W '${_}' -- "$cur"))`), g.push(`}`), g.push(``), emitBashOptionHelpers(g, n, s, a, e.flagSettings, l, f), d && emitBashPreflightFilter(g, n, l, u), a.length > 0 && emitBashPathDetection(g, n, i, a, d), (p || m) && emitBashMarkOperands(g, n), p && emitBashHyphenRouting(g, n), g.push(`complete -F ${n} ${quoteShellArg(e.name)}`), g.push(``), g.join(`
`);
}
function emitBashReadlineHelpers(e, t) {
  e.push(`${t}_unquote() {
	local text="$1" char escaped=0 i
	unquoted="" quote=""
	for ((i = 0; i < \${#text}; i++)); do
		char="\${text:i:1}"
		if ((escaped)); then
			[[ "$quote" == '"' && "$char" != [\\\\\\"\\$\\\`] ]] && unquoted+='\\'
			unquoted+="$char"; escaped=0
		elif [[ "$char" == '\\' && "$quote" != "'" ]]; then
			escaped=1
		elif [[ -n "$quote" ]]; then
			if [[ "$char" == "$quote" ]]; then quote=""; else unquoted+="$char"; fi
		elif [[ "$char" == "'" || "$char" == '"' ]]; then
			quote="$char"
		else
			unquoted+="$char"
		fi
	done
	((escaped)) && unquoted+='\\'
	return 0
}

${t}_reply() {
	local candidate="\${1#"$readline_prefix"}" quoted char i
	compopt -o noquote 2>/dev/null || :
	if [[ -z "$readline_quote" ]]; then
		printf -v candidate %q "$candidate"
	else
		quoted="$readline_quote"
		for ((i = 0; i < \${#candidate}; i++)); do
			char="\${candidate:i:1}"
			if [[ "$readline_quote" == '"' && "$char" == ! ]]; then quoted+='"\\!"'; continue; fi
			if [[ "$readline_quote" == '"' && "$char" == [\\\\\\"\\$\\\`] ]]; then quoted+='\\'; fi
			if [[ "$readline_quote" == "'" && "$char" == "'" ]]; then quoted+="'\\\\''"; else quoted+="$char"; fi
		done
		candidate="$quoted"
	fi
	COMPREPLY+=("$candidate")
}
`);
}
function emitBashOptionScan(e, t, n, r, i, a, o) {
  e.push(`	local subcmd_path="" cursor_index=$((cword - 1))
	local -a removed_words=() hyphen_operands=()
	local i token option_spelling option_kind option_prefix option_allows_hyphen
	local value_flag="" value_kind="" value_prefix="" value_allows_hyphen=0 first_variadic=0
	for ((i = 0; i < cursor_index; i++)); do
		[[ "\${argv[i]}" == -- ]] && return 0
	done`), o !== undefined && e.push(`	local config_seen=0 no_config_seen=0`), n && e.push(`	local resolved_path`), r && e.push(`	if ! ${t}_find_operand_route "" 0; then`);
  let s = r ? `		` : `	`;
  i ? e.push(`${s}${t}_mark_operands "" || :`) : r && e.push(`${s}hyphen_operands=()`), n ? (e.push(`${s}${t}_route`), i && e.push(`${s}if [[ -n "$resolved_path" ]]; then
${s}	hyphen_operands=()
${s}	${t}_route
${s}fi`)) : a && e.push(`	${t}_filter_preflight`), r && e.push(`	fi`), n && e.push(`	subcmd_path="$resolved_path"`), a && (e.push('\t[[ -n "${removed_words[cursor_index]-}" ]] && return 0'), o?.noConfigFlag === true && e.push(`	((config_seen && no_config_seen)) && return 0`)), e.push(`
	for ((i = 0; i <= cursor_index; i++)); do
		if [[ -n "\${removed_words[i]-}" ]]; then
			[[ "$value_kind" == value ]] || value_kind=""
			value_allows_hyphen=0
			continue
		fi
		token="\${argv[i]}"
		if ((i == cursor_index)) && [[ "$value_kind" == boolean && "$token" != -* ]]; then break; fi
		if [[ -n "$value_kind" ]] && ${t}_owns_operand "$token"; then
			((i == cursor_index)) && break
			first_variadic=0
			[[ "$value_kind" != variadic ]] && value_kind=""
			continue
		fi
		value_kind=""
		if ((i == cursor_index)); then
			if ${t}_option "$token" && [[ -n "$option_prefix" ]]; then
				value_flag="$option_spelling" value_kind="$option_kind" value_prefix="$option_prefix"
			fi
			break
		fi
		${t}_option "$token" && ${t}_start_operand
	done`), e.push(``);
}
function emitBashOptionHelpers(e, t, n, r, i, a, o) {
  e.push(`${t}_flag() {
	option_allows_hyphen=0
	case "$subcmd_path" in`);
  for (let { path: t, mergedFlags: a } of [{ path: [], mergedFlags: n }, ...r]) {
    let n = buildFlagLookup(a, i);
    if (n.size !== 0) {
      e.push(`		${quoteShellCasePattern(t.join(` `))})`), e.push(`			case "$1" in`);
      for (let [t, r] of n) {
        let n = escapeBashCasePatternValue(`--${t}`), i = escapeBashCasePatternValue(`-${t}`), a = flagExpectsValue(r.schema), o = a ? r.schema.variadic ? `variadic` : `value` : !r.negated && r.schema.separateValue ? `boolean` : `switch`, s = a ? `value` : `switch`, c = quoteShellArg(r.negated ? `` : `--${r.name}`), l = r.schema.allowHyphenValues ? ` option_allows_hyphen=1` : ``, u = (e) => `option_spelling=${c} option_kind=${e}${l}; return 0 ;;`;
        t.length === 1 && o === s ? e.push(`				${n}|${i}) ${u(o)}`) : (e.push(`				${n}) ${u(o)}`), t.length === 1 && e.push(`				${i}) ${u(s)}`));
      }
      e.push(`			esac`), e.push(`			;;`);
    }
  }
  e.push(`	esac
	return 1
}

${t}_option() {
	local token="$1" short i
	option_prefix=""
	case "$token" in
		--) return 1 ;;
		--*)
			${t}_flag "\${token%%=*}" || return
			[[ "$token" == *=* ]] && option_prefix="\${token%%=*}="
			return 0
			;;
		-?*)
			short="\${token:1}"
			for ((i = 0; i < \${#short}; i++)); do
				${t}_flag "-\${short:i:1}" || return
				if [[ "$option_kind" == value ]]; then
					((i + 1 < \${#short})) && option_prefix="\${token:0:i+2}"
					break
				fi
			done
			return 0
			;;
	esac
	return 1
}

${t}_start_operand() {
	value_flag="$option_spelling" value_kind="$option_kind" value_allows_hyphen="$option_allows_hyphen"
	first_variadic=0
	if [[ "$option_kind" == variadic ]]; then
		[[ -z "$option_prefix" ]] && first_variadic=1
	elif [[ -n "$option_prefix" || "$option_kind" == switch ]]; then
		value_kind=""
	fi
	return 0
}

${t}_owns_operand() {
	local token="$1"
	[[ "$token" == -- ]] && return 1
	if [[ "$value_kind" == boolean ]]; then
		[[ "$token" == true || "$token" == false || "$token" == 1 || "$token" == 0 ]]
		return
	fi
	[[ "$token" == - || "$token" != -* ]] && return 0
	if ((value_allows_hyphen)) && [[ "$value_kind" != variadic || "$first_variadic" == 1 ]]; then
		return 0
	fi
	((first_variadic)) || return 1`), (a !== undefined || o.length > 0) && (e.push(`	# A proposed standalone value would be subject to framework filtering.
	if (( $# > 1 )); then
		case "$token" in`), o.length > 0 && e.push(`			${o.join(`|`)}) return 1 ;;`), a !== undefined && e.push(`			--config=?*) ((config_seen)) || return 1 ;;`), e.push(`		esac`), e.push(`	fi`)), e.push(`	case "$token" in
		-h|--help|--help=all) return 1 ;;
		--*) ! ${t}_flag "\${token%%=*}" ;;
		*) ! ${t}_flag "\${token:0:2}" ;;
	esac
}

`);
}
function emitBashValueCompletions(e, t, n, r, i) {
  e.push(`${r}if [[ -n "$value_kind" ]]; then`);
  let a = new Set(Object.keys(i ?? {}).map((e) => `--help=${e}`)), o = Object.entries(n).flatMap(([e, t]) => {
    let n = acceptsArgv(t) ? staticFlagCandidates(t) : undefined;
    return n === undefined ? [] : [{ name: e, values: n, blockedTopics: t.variadic && !t.allowHyphenValues ? n.filter((e) => a.has(e)) : [] }];
  });
  if (o.length > 0) {
    e.push(`${r}	local enum_cur="\${cur#"$value_prefix"}"`), e.push(`${r}	case "$value_flag" in`);
    for (let { name: n, values: i, blockedTopics: a } of o)
      e.push(`${r}		${escapeBashCasePatternValue(`--${n}`)})`), e.push(formatBashEnumCompletion(i, a, `${r}			`, t)), e.push(`${r}			;;`);
    e.push(`${r}	esac`);
  }
  e.push(`${r}	if [[ "$value_kind" != boolean || -n "$value_prefix" ]] || ((\${#COMPREPLY[@]})) || ${t}_owns_operand "$cur"; then return 0; fi`), e.push(`${r}fi`);
}
function emitBashPreflightFilter(e, t, n, r) {
  e.push(`${t}_filter_preflight() {
	local i token`), n !== undefined && e.push(`	config_seen=0 no_config_seen=0`), e.push(`
	for ((i = 0; i <= cursor_index; i++)); do
		[[ -n "\${hyphen_operands[i]-}" ]] && continue
		token="\${argv[i]}"
		case "$token" in
			--) break ;;`), r.length > 0 && e.push(`			${r.join(`|`)})
				removed_words[i]=1
				;;`), n?.noConfigFlag === true && e.push(`			--no-config)
				no_config_seen=1
				removed_words[i]=1
				;;`), n !== undefined && e.push(`			--config=*)
				((config_seen)) && continue
				if [[ "$token" != --config= ]]; then
					config_seen=1
				elif ((i != cursor_index)); then
					continue
				fi
				removed_words[i]=1
				;;
			--config)
				((!config_seen && i < cursor_index)) || continue
				[[ "\${argv[i+1]}" != -* ]] || continue
				config_seen=1
				removed_words[i]=1
				((++i))
				removed_words[i]=1
				;;`), e.push(`		esac
	done
}

`);
}
function emitBashPathDetection(e, t, n, r, i) {
  e.push(`${t}_subcommand() {
	local subcmd_path="$1"
	case "$subcmd_path" in`);
  for (let { path: t, children: i } of [{ path: [], children: n }, ...r])
    if (i.length !== 0) {
      e.push(`		${quoteShellCasePattern(t.join(` `))})`), e.push(`			case "$2" in`);
      for (let n of i) {
        let r = [n.name, ...n.aliases].map(escapeBashCasePatternValue), i = `"${t.length > 0 ? `$subcmd_path ` : ``}${escapeBashDoubleQuotedValue(n.name)}"`, a = +!!n.commands.some((e) => !e.hidden);
        e.push(`				${r.join(`|`)})`), e.push(`					subcmd_path=${i}`), e.push(`					next_path="$subcmd_path" next_has_children=${a} next_has_action=${+!!n.hasAction}`), e.push(`					return 0 ;;`);
      }
      e.push(`			esac`), e.push(`			;;`);
    }
  e.push(`	esac
	return 1
}

${t}_route() {
	local subcmd_path="" i token next_path next_has_children next_has_action fallback_path=""
	local -a tentative_commands=()
	local option_spelling option_kind option_prefix option_allows_hyphen
	local value_flag value_kind value_allows_hyphen first_variadic
	resolved_path=""
	removed_words=()`), i && e.push(`	${t}_filter_preflight`), e.push(`	while :; do
		for ((i = 0; i < cursor_index; i++)); do
			[[ -n "\${removed_words[i]-}" || -n "\${hyphen_operands[i]-}" ]] && continue
			token="\${argv[i]}"
			if [[ "$token" != -* ]]; then
				if ! ${t}_subcommand "$subcmd_path" "$token"; then
					if [[ -n "$token" && -n "$fallback_path" ]]; then
						resolved_path="$fallback_path"
						for i in "\${tentative_commands[@]}"; do unset 'removed_words[i]'; done
					fi
					return 0
				fi
				removed_words[i]=1
				resolved_path="$next_path"
				((next_has_children)) || return 0
				if ((next_has_action)); then
					fallback_path="$next_path"
					tentative_commands=()
				else
					tentative_commands+=("$i")
				fi
				subcmd_path="$next_path"
				continue 2
			fi
			${t}_option "$token" || continue
			${t}_start_operand
			if [[ "$value_kind" == value ]]; then
				while [[ -n "\${removed_words[i+1]-}" ]]; do ((++i)); done
				((++i))
				continue
			fi
			[[ -n "$value_kind" ]] || continue
			while ((i + 1 < cursor_index)) && [[ -z "\${removed_words[i+1]-}" ]]; do
				if ((first_variadic)) && [[ -n "\${hyphen_operands[i+1]-}" ]]; then
					:
				elif ! ${t}_owns_operand "\${argv[i+1]}"; then
					break
				fi
				((++i))
				first_variadic=0
				[[ "$value_kind" == variadic ]] || break
			done
		done
		return 0
	done
}

`);
}
function emitBashMarkOperands(e, t) {
  e.push(`${t}_mark_operands() {
	local subcmd_path="$1" i token next marked=1
	local option_spelling option_kind option_prefix option_allows_hyphen
	local value_kind=variadic value_allows_hyphen=0 first_variadic=1
	hyphen_operands=()
	for ((i = 0; i < cursor_index; i++)); do
		token="\${argv[i]}" next="\${argv[i+1]}"
		[[ "$token" == -* && "$next" == -?* && "$next" != -- ]] || continue
		${t}_option "$token" && [[ -z "$option_prefix" ]] || continue
		if ((option_allows_hyphen)); then
			((++i))
			hyphen_operands[i]=1
			marked=0
		elif [[ "$option_kind" == variadic ]] && ${t}_owns_operand "$next"; then
			# A first variadic operand cannot itself own a subsequent operand.
			((++i))
		fi
	done
	return "$marked"
}

`);
}
function emitBashHyphenRouting(e, t) {
  e.push(`${t}_find_operand_route() {
	local parent="$1" start="$2" i next_path next_has_children next_has_action visited
	local -a visited_paths=()
	for ((i = start; i < cursor_index; i++)); do
		${t}_subcommand "$parent" "\${argv[i]}" || continue
		for visited in "\${visited_paths[@]}"; do
			[[ "$visited" == "$next_path" ]] && continue 2
		done
		visited_paths+=("$next_path")
		if ((next_has_children)) && ${t}_find_operand_route "$next_path" "$((i + 1))"; then
			return 0
		fi
		${t}_mark_operands "$next_path" || continue
		${t}_route
		[[ "$resolved_path" == "$next_path" ]] && return 0
	done
	return 1
}

`);
}
function quoteShellCasePattern(e) {
  return e === `` ? `''` : e.includes(` `) ? `"${escapeBashDoubleQuotedValue(e)}"` : escapeBashCasePatternValue(e);
}
function escapeBashCasePatternValue(e) {
  return /^[a-zA-Z0-9_\-.]+$/.test(e) ? e : e.replace(/\\/g, `\\\\`).replace(/'/g, `\\'`).replace(/"/g, `\\"`).replace(/[$`;&<>]/g, `\\$&`).replace(/\|/g, `\\|`).replace(/\*/g, `\\*`).replace(/\?/g, `\\?`).replace(/\[/g, `\\[`).replace(/\]/g, `\\]`).replace(/\(/g, `\\(`).replace(/\)/g, `\\)`).replace(/\{/g, `\\{`).replace(/\}/g, `\\}`).replace(/\+/g, `\\+`).replace(/!/g, `\\!`).replace(/@/g, `\\@`).replace(/#/g, `\\#`).replace(/~/g, `\\~`).replace(/\s/g, (e) => e === ` ` ? `\\ ` : `\\${e}`);
}
function escapeBashDoubleQuotedValue(e) {
  return e.replace(/\\/g, `\\\\`).replace(/"/g, `\\"`).replace(/\$/g, `\\$`).replace(/`/g, "\\`");
}
function escapeForSingleQuote(e) {
  return /^[a-zA-Z0-9_\-.]+$/.test(e) ? e : e.replace(/'/g, `'\\''`);
}
function formatBashEnumCompletion(e, t, n, r) {
  let i = e.every((e) => /^[a-zA-Z0-9_\-.]+$/.test(e)) ? e.join(` `) : e.map((e) => `$'${escapeBashDollarQuote(e)}'`).join(` `), a = t.length === 0 ? [] : [`${n}	if [[ -z "$value_prefix" ]]; then`, `${n}		case "$candidate" in`, `${n}			${t.map(escapeBashCasePatternValue).join(`|`)}) continue ;;`, `${n}		esac`, `${n}	fi`];
  return [`${n}local candidate`, `${n}for candidate in ${i}; do`, `${n}	[[ "$candidate" == "$enum_cur"* ]] || continue`, ...a, `${n}	[[ -n "$value_prefix" ]] || ${r}_owns_operand "$candidate" candidate || continue`, `${n}	${r}_reply "$value_prefix$candidate"`, `${n}done`].join(`
`);
}
function escapeBashDollarQuote(e) {
  return e.replace(/\\/g, `\\\\`).replace(/'/g, `\\'`).replace(/\n/g, `\\n`);
}
function collectFlagWords(e) {
  let t = [];
  for (let [n, r] of Object.entries(e)) {
    if (!acceptsArgv(r))
      continue;
    t.push(`--${n}`);
    for (let e of getFlagAliasNames(r))
      t.push(e.length === 1 ? `-${e}` : `--${e}`);
    let e = getVisibleNegatedName(n, r);
    e !== undefined && t.push(`--${e}`);
  }
  return t.join(` `);
}
function dedupeWords(e) {
  return [...new Set(e)];
}
function generateFishCompletion(e, t) {
  let n = `__${sanitizeShellIdentifier(t?.functionPrefix ?? e.name)}_completions`, r = `${n}_path`, i = `${n}_path_is`, a = `${n}_allows_flag`, o = resolveRootCompletionSurface(e, t?.rootMode), s = o.visibleCommands, c = walkCommandTree(s), l = quoteShellArg(e.name), u = [];
  u.push(`# Fish completion for ${programTag(e)}`), u.push(`# Generated by ${versionTag()}`), u.push(`#`), u.push(`# Usage:  source (${e.name} completions fish | psub)`), u.push(`#`), u.push(`# Install permanently:`), u.push(`#   ${e.name} completions fish > ~/.config/fish/completions/${e.name}.fish`), u.push(``), u.push(`complete -c ${l} -f`), u.push(``), hasDynamicCompletion(e) && (u.push(`function ${n}_dynamic`), u.push(`	set -l words (commandline -xpc)`), u.push(`	set -l raw (commandline -ct)`), u.push(`	set -l prefix (commandline --input "$raw" --tokens-expanded)`), u.push(`	command ${l} __complete --value-only -- $words[2..-1] "$prefix" 2>/dev/null`), u.push(`end`), u.push(`complete -c ${l} -f -a '(${n}_dynamic)'`), u.push(``)), hasCompletionConflicts(e) && (u.push(`function ${a}`), u.push(`	set -l words (commandline -xpc)`), u.push(`	not contains -- "$argv[1]" (command ${l} __complete --blocked-flags -- $words[2..-1] 2>/dev/null)`), u.push(`end`), u.push(``)), emitFishPathHelpers(u, r, i, s, c, o, e.flagSettings), appendFishCommandCompletions(u, l, i, ``, s), appendFishFlagCompletions(u, l, i, ``, o.rootFlags, `${n}_dynamic`), o.includeDefaultFlags && appendFishFlagCompletions(u, l, i, ``, o.defaultFlags, `${n}_dynamic`, fishFlagGuard(a, o.visibleDefaultCommand));
  for (let e of c) {
    let t = e.path.join(` `);
    appendFishCommandCompletions(u, l, i, t, e.children), appendFishFlagCompletions(u, l, i, t, e.mergedFlags, `${n}_dynamic`, fishFlagGuard(a, e.schema));
  }
  return u.join(`
`);
}
function fishFlagGuard(e, t) {
  return { helper: e, names: new Set(t?.constraints?.filter(excludesOtherInputs).flatMap(({ inputs: e }) => e.filter(({ kind: e }) => e === `flag`).map(({ name: e }) => e))) };
}
function emitFishPathHelpers(e, t, n, r, i, a, o) {
  let s = collectFishValueFlagPatterns(i, a, o);
  e.push(`function ${t}`), e.push(`	set -l words (commandline -xpc)`), e.push(`	if test (count $words) -gt 0`), e.push(`		set -e words[1]`), e.push(`	end`), e.push(`	set -l subcmd_path ''`), e.push(`	set -l expect_value 0`), e.push(`	for word in $words`), e.push(`		if test $expect_value -eq 1`), e.push(`			set expect_value 0`), e.push(`			continue`), e.push(`		end`), s.separate.length > 0 && (e.push(`		if test $expect_value -eq 2`), e.push(`			set expect_value 0`), e.push(`			if contains -- "$word" true false 1 0`), e.push(`				continue`), e.push(`			end`), e.push(`		end`)), e.push(`		switch $word`), e.push(`			case '--'`), e.push(`				break`), s.exact.length > 0 && (e.push(`			case ${s.exact.map(quoteShellArg).join(` `)}`), e.push(`				set expect_value 1`), e.push(`				continue`)), s.separate.length > 0 && (e.push(`			case ${s.separate.map(quoteShellArg).join(` `)}`), e.push(`				set expect_value 2`), e.push(`				continue`)), s.prefix.length > 0 && (e.push(`			case ${s.prefix.map(quoteShellArg).join(` `)}`), e.push(`				continue`)), e.push(`			case '-*'`), e.push(`				continue`), e.push(`		end`), e.push(`		switch "$subcmd_path|$word"`);
  for (let t of r)
    for (let n of [t.name, ...t.aliases])
      e.push(`			case ${quoteShellArg(`|${n}`)}`), e.push(`				set subcmd_path ${quoteShellArg(t.name)}`);
  for (let t of i)
    for (let n of t.children)
      for (let r of [n.name, ...n.aliases])
        e.push(`			case ${quoteShellArg(`${t.path.join(` `)}|${r}`)}`), e.push(`				set subcmd_path ${quoteShellArg(`${t.path.join(` `)} ${n.name}`)}`);
  e.push(`			case '*'`), e.push(`				break`), e.push(`		end`), e.push(`	end`), e.push(`	printf '%s\\n' "$subcmd_path"`), e.push(`end`), e.push(``), e.push(`function ${n}`), e.push(`	set -l expected "$argv[1]"`), e.push(`	test (${t}) = "$expected"`), e.push(`end`), e.push(``);
}
function appendFishCommandCompletions(e, t, n, r, i) {
  let a = buildFishCondition(n, r);
  for (let n of i) {
    let r = quoteShellArg(resolvePlainHelpDescription(n.description ?? n.name));
    for (let i of [n.name, ...n.aliases])
      e.push(`complete -c ${t} -n "${a}" -a ${quoteShellArg(i)} -d ${r}`);
  }
  i.length > 0 && e.push(``);
}
function appendFishFlagCompletions(e, t, n, r, i, a, o) {
  let s = buildFishCondition(n, r);
  for (let [n, r] of Object.entries(i)) {
    if (!acceptsArgv(r))
      continue;
    let i = o?.names.has(n) === true, c = [`complete -c ${t}`, i ? `-n ${quoteShellArg(`${s}; and ${o.helper} ${quoteShellArg(n)}`)}` : `-n "${s}"`];
    for (let e of getFlagAliasNames(r, { kind: `short` }))
      c.push(`-s ${quoteShellArg(e)}`);
    c.push(`-l ${quoteShellArg(n)}`);
    for (let e of getFlagAliasNames(r, { kind: `long` }))
      c.push(`-l ${quoteShellArg(e)}`);
    let l = getVisibleNegatedName(n, r);
    if (l !== undefined && !i && c.push(`-l ${quoteShellArg(l)}`), c.push(`-d ${quoteShellArg(r.description === undefined ? n : resolvePlainHelpDescription(r.description))}`), l !== undefined && i) {
      let i = quoteShellArg(r.description === undefined ? n : resolvePlainHelpDescription(r.description));
      e.push(`complete -c ${t} -n "${s}" -l ${quoteShellArg(l)} -d ${i}`);
    }
    flagExpectsValue(r) && c.push(`-r`, `-f`), r.completion !== undefined && c.push(`-a '(${a})'`);
    let u = staticFlagCandidates(r);
    if (u !== undefined && u.length > 0 && r.completion === undefined)
      for (let t of u) {
        let n = quoteFishWord(t);
        e.push([...c, `-a ${quoteFishWord(n)}`].join(` `));
      }
    else
      e.push(c.join(` `));
  }
  Object.keys(i).length > 0 && e.push(``);
}
function collectFishValueFlagPatterns(e, t, n) {
  let r = /* @__PURE__ */ new Set, i = /* @__PURE__ */ new Set, a = [t.rootFlags, ...t.includeDefaultFlags ? [t.defaultFlags] : [], ...e.map((e) => e.mergedFlags)];
  for (let e of a)
    for (let [t, n] of Object.entries(e))
      if (acceptsArgv(n) && flagExpectsValue(n)) {
        r.add(`--${t}`), i.add(`--${t}=*`);
        for (let e of getFlagAliasNames(n, { kind: `short`, includeHidden: true }))
          r.add(`-${e}`), i.add(`-${e}*`);
        for (let e of getFlagAliasNames(n, { kind: `long`, includeHidden: true }))
          r.add(`--${e}`), i.add(`--${e}=*`);
      }
  return { exact: [...r], prefix: [...i], separate: [...new Set([t.defaultFlags, ...e.map((e) => e.mergedFlags)].flatMap((e) => separateBooleanForms(e, n)))] };
}
function quoteFishWord(e) {
  return /^[a-zA-Z0-9_.-]+$/.test(e) ? e : `'${e.replace(/[\\']/g, `\\$&`)}'`;
}
function buildFishCondition(e, t) {
  return `${e} ${quoteShellArg(t)}`;
}
function generatePowerShellCompletion(e, t) {
  let n = `__${sanitizeShellIdentifier(t?.functionPrefix ?? e.name)}_completions`, r = `${n}_paths`, i = resolveRootCompletionSurface(e, t?.rootMode), a = walkCommandTree(i.visibleCommands), o = hasCompletionConflicts(e), s = [];
  s.push(`# PowerShell completion for ${programTag(e)}`), s.push(`# Generated by ${versionTag()}`), s.push(`#`), s.push(`# Install for the current session:`), s.push(`#   ${e.name} completions powershell | Out-String | Invoke-Expression`), s.push(`#`), s.push(`# Install permanently:`), s.push(`#   ${e.name} completions powershell > $PROFILE.CurrentUserCurrentHost`), s.push(``), s.push(`using namespace System.Management.Automation`), s.push(`using namespace System.Management.Automation.Language`), s.push(``), emitPowerShellPathTable(s, r, i, a, o, e.flagSettings), s.push(``), emitPowerShellHelpers(s, n, r, o), s.push(``), s.push(`Register-ArgumentCompleter -Native -CommandName ${quotePowerShellString(e.name)} -ScriptBlock {`), s.push(`	param($wordToComplete, $commandAst, $cursorPosition)`), hasDynamicCompletion(e) && (s.push(`	$dynamicArgs = [System.Collections.Generic.List[string]]::new()`), s.push(`	$dynamicArgs.Add('__complete')`), o && s.push(`	$dynamicArgs.Add('--values')`), s.push(`	$dynamicArgs.Add('--')`), s.push(`	$currentText = $wordToComplete`), s.push(`	foreach ($element in $commandAst.CommandElements | Select-Object -Skip 1) {`), s.push(`		if ($element.Extent.StartOffset -gt $cursorPosition) { break }`), s.push(`		if ($element.Extent.EndOffset -ge $cursorPosition) {`), s.push(`			$currentText = $element.Extent.Text.Substring(0, $cursorPosition - $element.Extent.StartOffset)`), s.push(`			break`), s.push(`		}`), s.push(`		$dynamicArgs.Add((${n}_UnquoteToken $element.Extent.Text))`), s.push(`	}`), s.push(`	$dynamicArgs.Add((${n}_UnquoteToken $currentText))`), s.push(`	$dynamic = & ${quotePowerShellString(e.name)} @dynamicArgs 2>$null`), s.push(`	if ($LASTEXITCODE -eq 0) {`), s.push(`		foreach ($candidate in $dynamic) {`), s.push(`			$text = ${n}_FormatCompletionValue -Value $candidate`), s.push(`			[CompletionResult]::new($text, $candidate, [CompletionResultType]::ParameterValue, $candidate)`), s.push(`		}`), s.push(`		return`), s.push(`	}`)), s.push(`	$state = ${n}_GetState -CommandAst $commandAst -CursorPosition $cursorPosition`), s.push(`	if ($null -eq $state.PathData) {`), s.push(`		return`), s.push(`	}`), s.push(``), s.push(`	$results = [System.Collections.Generic.List[CompletionResult]]::new()`), s.push(`	if ($state.AfterSeparator) {`), s.push(`		return $results`), s.push(`	}`), s.push(``), s.push(`	$wordPrefix = if ([string]::IsNullOrEmpty($wordToComplete)) { '' } else { $wordToComplete }`), s.push(``), s.push(`	if ($state.ExpectingValue) {`), s.push(`		${n}_AddEnumResults -Results $results -Flag $state.ValueFlag -WordToComplete $wordPrefix`), s.push(`		return $results`), s.push(`	}`), s.push(``), s.push(`	$inlineValue = ${n}_ResolveInlineValueCompletion -PathData $state.PathData -WordToComplete $wordPrefix`), s.push(`	if ($null -ne $inlineValue) {`), s.push(`		${n}_AddInlineEnumResults -Results $results -InlineValue $inlineValue -WordToComplete $wordPrefix`), s.push(`		return $results`), s.push(`	}`), s.push(``), o && (s.push(`	$dynamicArgs.RemoveAt($dynamicArgs.Count - 1)`), s.push(`	$dynamicArgs[1] = '--blocked-flags'`), s.push(`	$blockedFlags = @(& ${quotePowerShellString(e.name)} @dynamicArgs 2>$null)`));
  let c = o ? ` -BlockedFlags $blockedFlags` : ``;
  return s.push(`	if ($wordPrefix.StartsWith('-')) {`), s.push(`		${n}_AddFlagResults -Results $results -PathData $state.PathData -WordToComplete $wordPrefix${c}`), s.push(`		return $results`), s.push(`	}`), s.push(``), s.push(`	${n}_AddCommandResults -Results $results -PathData $state.PathData -WordToComplete $wordPrefix`), s.push(`	${n}_AddFlagResults -Results $results -PathData $state.PathData -WordToComplete $wordPrefix${c}`), s.push(`	return $results`), s.push(`}`), s.join(`
`);
}
function emitPowerShellPathTable(e, t, n, r, i, a) {
  e.push(`$script:${t} = @{`), appendPowerShellPathEntry(e, ``, n.visibleCommands, { ...n.rootFlags, ...n.includeDefaultFlags ? n.defaultFlags : {} }, i, a, n.defaultFlags);
  for (let t of r)
    appendPowerShellPathEntry(e, t.path.join(` `), t.children, t.mergedFlags, i, a);
  e.push(`}`);
}
function appendPowerShellPathEntry(e, t, n, r, i, a, o = r) {
  e.push(`	${quotePowerShellString(t)} = @{`), e.push(`		SeparateBooleanForms = ${formatPowerShellArray(separateBooleanForms(o, a))}`), e.push(`		Commands = @(`);
  for (let t of n)
    e.push(`			@{`), e.push(`				CanonicalName = ${quotePowerShellString(t.name)}`), e.push(`				Names = ${formatPowerShellArray([t.name, ...t.aliases])}`), e.push(`				Description = ${quotePowerShellString(resolvePlainHelpDescription(t.description ?? t.name))}`), e.push(`			}`);
  e.push(`		)`), e.push(`		Flags = @(`);
  for (let [t, n] of Object.entries(r)) {
    if (!acceptsArgv(n))
      continue;
    let r = getVisibleNegatedName(t, n), a = getFlagNegatedName(t, n), o = dedupeValues([`--${t}`, ...getFlagAliasNames(n, { kind: `short` }).map((e) => `-${e}`), ...getFlagAliasNames(n, { kind: `long` }).map((e) => `--${e}`), ...r === undefined ? [] : [`--${r}`]]), s = dedupeValues([`--${t}`, ...getFlagAliasNames(n, { kind: `short`, includeHidden: true }).map((e) => `-${e}`), ...getFlagAliasNames(n, { kind: `long`, includeHidden: true }).map((e) => `--${e}`), ...a === undefined ? [] : [`--${a}`]]);
    if (e.push(`			@{`), e.push(`				CanonicalName = ${quotePowerShellString(t)}`), e.push(`				Forms = ${formatPowerShellArray(o)}`), i) {
      let t = r === undefined ? `$null` : quotePowerShellString(`--${r}`);
      e.push(`				NegatedForm = ${t}`);
    }
    e.push(`				ParseForms = ${formatPowerShellArray(s)}`), e.push(`				RequiresValue = ${flagExpectsValue(n) ? `$true` : `$false`}`), e.push(`				Description = ${quotePowerShellString(n.description === undefined ? t : resolvePlainHelpDescription(n.description))}`), e.push(`				EnumValues = ${formatPowerShellArray(staticFlagCandidates(n) ?? [])}`), e.push(`			}`);
  }
  e.push(`		)`), e.push(`	}`);
}
function emitPowerShellHelpers(e, t, n, r) {
  e.push(`function ${t}_UnquoteToken {`), e.push(`	param([string]$TokenText)`), e.push(...String.raw`
	$result = [System.Text.StringBuilder]::new()
	$quote = [char]0
	for ($i = 0; $i -lt $TokenText.Length; $i++) {
		$char = $TokenText[$i]
		if ($quote -eq "'") {
			if ($char -eq "'") {
				if ($i + 1 -lt $TokenText.Length -and $TokenText[$i + 1] -eq "'") {
					[void]$result.Append("'")
					$i++
				} else { $quote = [char]0 }
			} else { [void]$result.Append($char) }
		} elseif ($char -eq [char]96) {
			if ($i + 1 -lt $TokenText.Length) {
				$i++
				$escaped = $TokenText[$i]
				$decoded = switch -CaseSensitive ($escaped) {
					'0' { [char]0 }
					'a' { [char]7 }
					'b' { [char]8 }
					'e' { [char]27 }
					'f' { [char]12 }
					'n' { [char]10 }
					'r' { [char]13 }
					't' { [char]9 }
					'v' { [char]11 }
					'u' {
						$match = [regex]::Match($TokenText.Substring($i + 1), '^\{([0-9a-fA-F]{1,6})\}')
						if ($match.Success) {
							$codepoint = [Convert]::ToInt32($match.Groups[1].Value, 16)
							if ($codepoint -le 0x10ffff -and ($codepoint -lt 0xd800 -or $codepoint -gt 0xdfff)) {
								$i += $match.Length
								[char]::ConvertFromUtf32($codepoint)
							} else { $escaped }
						} else { $escaped }
					}
					default { $escaped }
				}
				[void]$result.Append($decoded)
			} else { [void]$result.Append($char) }
		} elseif ($quote -eq '"') {
			if ($char -eq '"') {
				if ($i + 1 -lt $TokenText.Length -and $TokenText[$i + 1] -eq '"') {
					[void]$result.Append('"')
					$i++
				} else { $quote = [char]0 }
			} else { [void]$result.Append($char) }
		} elseif ($char -eq "'" -or $char -eq '"') {
			$quote = $char
		} else { [void]$result.Append($char) }
	}
	return $result.ToString()
`.trimEnd().split(`
`).slice(1)), e.push(`}`), e.push(``), e.push(`function ${t}_FindCommand {`), e.push(`	param($PathData, [string]$Token)`), e.push(`	foreach ($command in $PathData.Commands) {`), e.push(`		foreach ($name in $command.Names) {`), e.push(`			if ($name -eq $Token) {`), e.push(`				return $command`), e.push(`			}`), e.push(`		}`), e.push(`	}`), e.push(`	return $null`), e.push(`}`), e.push(``), e.push(`function ${t}_ResolveFlagToken {`), e.push(`	param($PathData, [string]$Token)`), e.push(`	foreach ($flag in $PathData.Flags) {`), e.push(`		foreach ($form in $flag.ParseForms) {`), e.push(`			if ($Token -eq $form) {`), e.push(`				return @{ Flag = $flag; InlinePrefix = $null }`), e.push(`			}`), e.push(``), e.push(`			if (-not $flag.RequiresValue) {`), e.push(`				continue`), e.push(`			}`), e.push(``), e.push(`			if ($form.StartsWith('--') -and $Token.StartsWith("$form=")) {`), e.push(`				return @{ Flag = $flag; InlinePrefix = "$form=" }`), e.push(`			}`), e.push(``), e.push(`			if ($form.StartsWith('-') -and -not $form.StartsWith('--') -and $Token.StartsWith($form) -and $Token.Length -gt $form.Length) {`), e.push(`				return @{ Flag = $flag; InlinePrefix = $form }`), e.push(`			}`), e.push(`		}`), e.push(`	}`), e.push(`	return $null`), e.push(`}`), e.push(``), e.push(`function ${t}_GetState {`), e.push(`	param([CommandAst]$CommandAst, [int]$CursorPosition)`), e.push(`	$pathData = $script:${n}[${quotePowerShellString(``)}]`), e.push(`	$path = ""`), e.push(`	$afterSeparator = $false`), e.push(`	$expectingValue = $false`), e.push(`	$maybeBooleanValue = $false`), e.push(`	$valueFlag = $null`), e.push(`	$tokens = [System.Collections.Generic.List[string]]::new()`), e.push(``), e.push(`	foreach ($element in $CommandAst.CommandElements | Select-Object -Skip 1) {`), e.push(`		if ($element.Extent.EndOffset -ge $CursorPosition) {`), e.push(`			break`), e.push(`		}`), e.push(`		$tokenText = ${t}_UnquoteToken $element.Extent.Text`), e.push(`		[void]$tokens.Add($tokenText)`), e.push(`	}`), e.push(``), e.push(`	foreach ($token in $tokens) {`), e.push(`		if ($maybeBooleanValue) {`), e.push(`			$maybeBooleanValue = $false`), e.push(`			if (@('true', 'false', '1', '0') -ccontains $token) { continue }`), e.push(`		}`), e.push(`		if ($expectingValue) {`), e.push(`			$expectingValue = $false`), e.push(`			$valueFlag = $null`), e.push(`			continue`), e.push(`		}`), e.push(``), e.push(`		if ($token -eq '--') {`), e.push(`			$afterSeparator = $true`), e.push(`			break`), e.push(`		}`), e.push(``), e.push(`		if ($pathData.SeparateBooleanForms -ccontains $token) {`), e.push(`			$maybeBooleanValue = $true`), e.push(`			continue`), e.push(`		}`), e.push(`		$flagMatch = ${t}_ResolveFlagToken -PathData $pathData -Token $token`), e.push(`		if ($null -ne $flagMatch) {`), e.push(`			if ($flagMatch.InlinePrefix -eq $null -and $flagMatch.Flag.RequiresValue) {`), e.push(`				$expectingValue = $true`), e.push(`				$valueFlag = $flagMatch.Flag`), e.push(`			}`), e.push(`			continue`), e.push(`		}`), e.push(``), e.push(`		if ($token.StartsWith('-')) {`), e.push(`			continue`), e.push(`		}`), e.push(``), e.push(`		$command = ${t}_FindCommand -PathData $pathData -Token $token`), e.push(`		if ($null -eq $command) {`), e.push(`			break`), e.push(`		}`), e.push(``), e.push(`		$path = if ([string]::IsNullOrEmpty($path)) {`), e.push(`			$command.CanonicalName`), e.push(`		} else {`), e.push(`			"$path $($command.CanonicalName)"`), e.push(`		}`), e.push(`		$nextPathData = $script:${n}[$path]`), e.push(`		if ($null -eq $nextPathData) {`), e.push(`			break`), e.push(`		}`), e.push(`		$pathData = $nextPathData`), e.push(`	}`), e.push(``), e.push(`	return @{`), e.push(`		Path = $path`), e.push(`		PathData = $pathData`), e.push(`		AfterSeparator = $afterSeparator`), e.push(`		ExpectingValue = $expectingValue`), e.push(`		ValueFlag = $valueFlag`), e.push(`	}`), e.push(`}`), e.push(``), e.push(`function ${t}_ResolveInlineValueCompletion {`), e.push(`	param($PathData, [string]$WordToComplete)`), e.push(`	$flagMatch = ${t}_ResolveFlagToken -PathData $PathData -Token $WordToComplete`), e.push(`	if ($null -eq $flagMatch -or $flagMatch.InlinePrefix -eq $null) {`), e.push(`		return $null`), e.push(`	}`), e.push(`	return $flagMatch`), e.push(`}`), e.push(``), e.push(`function ${t}_FormatCompletionValue {`), e.push(`	param([string]$Value)`), e.push(`	if ($Value.Length -eq 0) {`), e.push(`		return "''"`), e.push(`	}`), e.push(``), e.push(`	if ($Value -match '^[a-zA-Z0-9_./:\\\\-]+$') {`), e.push(`		return $Value`), e.push(`	}`), e.push(``), e.push(`	return "'$([CodeGeneration]::EscapeSingleQuotedStringContent($Value))'"`), e.push(`}`), e.push(``), e.push(`function ${t}_MatchesCompletionPrefix {`), e.push(`	param([string]$WordToComplete, [string]$RawText, [string]$CompletionText)`), e.push(`	if ([string]::IsNullOrEmpty($WordToComplete)) {`), e.push(`		return $true`), e.push(`	}`), e.push(``), e.push(`	return $RawText.StartsWith($WordToComplete, [System.StringComparison]::OrdinalIgnoreCase) -or $CompletionText.StartsWith($WordToComplete, [System.StringComparison]::OrdinalIgnoreCase)`), e.push(`}`), e.push(``), e.push(`function ${t}_AddCommandResults {`), e.push(`	param($Results, $PathData, [string]$WordToComplete)`), e.push(`	foreach ($command in $PathData.Commands) {`), e.push(`		foreach ($name in $command.Names) {`), e.push(`			if (-not [string]::IsNullOrEmpty($WordToComplete) -and -not $name.StartsWith($WordToComplete, [System.StringComparison]::OrdinalIgnoreCase)) {`), e.push(`				continue`), e.push(`			}`), e.push(``), e.push(`			$Results.Add([CompletionResult]::new(`), e.push(`				$name,`), e.push(`				$name,`), e.push(`				[CompletionResultType]::Command,`), e.push(`				$command.Description`), e.push(`			))`), e.push(`		}`), e.push(`	}`), e.push(`}`), e.push(``), e.push(`function ${t}_AddFlagResults {`), e.push(r ? `	param($Results, $PathData, [string]$WordToComplete, [string[]]$BlockedFlags)` : `	param($Results, $PathData, [string]$WordToComplete)`), e.push(`	foreach ($flag in $PathData.Flags) {`), e.push(`		foreach ($form in $flag.Forms) {`), r && e.push(`			if ($BlockedFlags -ccontains $flag.CanonicalName -and $form -cne $flag.NegatedForm) { continue }`), e.push(`			if (-not [string]::IsNullOrEmpty($WordToComplete) -and -not $form.StartsWith($WordToComplete, [System.StringComparison]::OrdinalIgnoreCase)) {`), e.push(`				continue`), e.push(`			}`), e.push(``), e.push(`			$Results.Add([CompletionResult]::new(`), e.push(`				$form,`), e.push(`				$form,`), e.push(`				[CompletionResultType]::ParameterName,`), e.push(`				$flag.Description`), e.push(`			))`), e.push(`		}`), e.push(`	}`), e.push(`}`), e.push(``), e.push(`function ${t}_AddEnumResults {`), e.push(`	param($Results, $Flag, [string]$WordToComplete)`), e.push(`	foreach ($value in $Flag.EnumValues) {`), e.push(`		$completionText = ${t}_FormatCompletionValue -Value $value`), e.push(`		if (-not (${t}_MatchesCompletionPrefix -WordToComplete $WordToComplete -RawText $value -CompletionText $completionText)) {`), e.push(`			continue`), e.push(`		}`), e.push(``), e.push(`		$Results.Add([CompletionResult]::new(`), e.push(`			$completionText,`), e.push(`			$value,`), e.push(`			[CompletionResultType]::ParameterValue,`), e.push(`			$Flag.Description`), e.push(`		))`), e.push(`	}`), e.push(`}`), e.push(``), e.push(`function ${t}_AddInlineEnumResults {`), e.push(`	param($Results, $InlineValue, [string]$WordToComplete)`), e.push(`	foreach ($value in $InlineValue.Flag.EnumValues) {`), e.push(`		$rawCompletion = "$($InlineValue.InlinePrefix)$value"`), e.push(`		$formattedValue = ${t}_FormatCompletionValue -Value $value`), e.push(`		$completionText = "$($InlineValue.InlinePrefix)$formattedValue"`), e.push(`		if (-not (${t}_MatchesCompletionPrefix -WordToComplete $WordToComplete -RawText $rawCompletion -CompletionText $completionText)) {`), e.push(`			continue`), e.push(`		}`), e.push(``), e.push(`		$Results.Add([CompletionResult]::new(`), e.push(`			$completionText,`), e.push(`			$value,`), e.push(`			[CompletionResultType]::ParameterValue,`), e.push(`			$InlineValue.Flag.Description`), e.push(`		))`), e.push(`	}`), e.push(`}`);
}
function quotePowerShellString(e) {
  return `'${e.replace(/'/g, `''`)}'`;
}
function formatPowerShellArray(e) {
  return e.length === 0 ? `@()` : `@(${e.map(quotePowerShellString).join(`, `)})`;
}
function dedupeValues(e) {
  return [...new Set(e)];
}
function generateZshCompletion(e, t) {
  let n = `_${sanitizeShellIdentifier(t?.functionPrefix ?? e.name)}`, r = resolveRootCompletionSurface(e, t?.rootMode), i = r.visibleCommands, a = walkCommandTree(i), o = [];
  o.push(`#compdef ${quoteShellArg(e.name)}`), o.push(`# Zsh completion for ${programTag(e)}`), o.push(`# Generated by ${versionTag()}`), o.push(`#`), o.push(`# Usage:  source <(${e.name} completions zsh)`), o.push(`#`), o.push(`# Install permanently:`), o.push(`#   ${e.name} completions zsh > "\${fpath[1]}/_${e.name}"`), o.push(`#   # Then restart your shell`), o.push(``);
  let s = a.filter((e) => e.children.length > 0), c = a.filter((e) => e.children.length === 0);
  for (let e of c)
    e.path.length < 2 || emitZshLeafFunction(o, `${n}_${e.path.map(sanitizeShellIdentifier).join(`_`)}`, e);
  let l = [...s].sort((e, t) => t.path.length - e.path.length);
  for (let e of l)
    emitZshGroupFunction(o, `${n}_${e.path.map(sanitizeShellIdentifier).join(`_`)}`, n, e);
  if (o.push(`${n}() {`), hasDynamicCompletion(e) && (o.push(`	local dynamic word current_prefix=$PREFIX`), o.push(`	local -a dynamic_words=()`), o.push('\tfor word in "${words[@]:1:$((CURRENT-2))}"; do'), o.push('\t\tdynamic_words+=("${(Q)word}")'), o.push(`	done`), o.push(`	if [[ $compstate[quoting] = (single|double) ]]; then`), o.push(`		current_prefix="$compstate[quote]$PREFIX$compstate[quote]"`), o.push(`	fi`), o.push('\tdynamic_words+=("${(Q)current_prefix}")'), o.push(`	if dynamic=$(command ${quoteShellArg(e.name)} __complete -- "\${dynamic_words[@]}" 2>/dev/null); then`), o.push(`		local -a candidates`), o.push(`		if [[ -n "$dynamic" ]]; then`), o.push('\t\t\tcandidates=("${(@f)dynamic}")'), o.push(`			compadd -a candidates`), o.push(`		fi`), o.push(`		return`), o.push(`	fi`)), i.length > 0) {
    o.push(`	local -a subcmds`), o.push(`	local line state`), o.push(``);
    let e = buildZshFlagSpecsFromFlags({ ...r.rootFlags, ...r.includeDefaultFlags ? r.defaultFlags : {} });
    o.push(`	_arguments -C \\`);
    for (let t of e)
      o.push(`		${t} \\`);
    o.push(`		'1: :->subcmd' \\`), o.push(`		'*::arg:->args'`), o.push(``), o.push(`	case "$state" in`), o.push(`		subcmd)`), o.push(`			subcmds=(`), appendZshCommandCandidates(o, i, `				`), o.push(`			)`), o.push(`			_describe 'command' subcmds`), o.push(`			;;`), o.push(`		args)`), o.push(`			case "$line[1]" in`);
    for (let e of i) {
      let t = [e.name, ...e.aliases].map(escapeZshCasePatternValue), r = e.commands.filter((e) => !e.hidden);
      if (o.push(`				${t.join(`|`)})`), r.length > 0) {
        let t = `${n}_${sanitizeShellIdentifier(e.name)}`;
        o.push(`					${t}`);
      } else {
        let t = a.find((t) => t.path.length === 1 && t.schema.name === e.name);
        if (t === undefined)
          throw new CLIError(`Missing completion node for command '${e.name}'`, { code: `UNEXPECTED_ERROR` });
        let n = buildZshFlagSpecsFromFlags(t.mergedFlags);
        if (n.length > 0) {
          o.push(`					_arguments \\`);
          for (let e = 0;e < n.length; e++) {
            let t = e < n.length - 1 ? ` \\` : ``;
            o.push(`						${n[e]}${t}`);
          }
        }
      }
      o.push(`					;;`);
    }
    o.push(`			esac`), o.push(`			;;`), o.push(`	esac`);
  } else {
    let e = buildZshFlagSpecsFromFlags({ ...r.rootFlags, ...r.includeDefaultFlags ? r.defaultFlags : {} });
    o.push(`	_arguments \\`);
    for (let t = 0;t < e.length; t++) {
      let n = t < e.length - 1 ? ` \\` : ``;
      o.push(`		${e[t]}${n}`);
    }
  }
  return o.push(`}`), o.push(``), o.push(`compdef ${n} ${quoteShellArg(e.name)}`), o.push(``), o.join(`
`);
}
function emitZshGroupFunction(e, t, n, r) {
  e.push(`${t}() {`), e.push(`	local -a subcmds`), e.push(`	local line state`), e.push(``);
  let i = buildZshFlagSpecsFromFlags(r.mergedFlags);
  e.push(`	_arguments -C \\`);
  for (let t of i)
    e.push(`		${t} \\`);
  e.push(`		'1: :->subcmd' \\`), e.push(`		'*::arg:->args'`), e.push(``), e.push(`	case "$state" in`), e.push(`		subcmd)`), e.push(`			subcmds=(`), appendZshCommandCandidates(e, r.children, `				`), e.push(`			)`), e.push(`			_describe 'command' subcmds`), e.push(`			;;`), e.push(`		args)`), e.push(`			case "$line[1]" in`);
  for (let t of r.children) {
    let i = [t.name, ...t.aliases].map(escapeZshCasePatternValue), a = `${n}_${[...r.path, t.name].map(sanitizeShellIdentifier).join(`_`)}`;
    e.push(`				${i.join(`|`)})`), e.push(`					${a}`), e.push(`					;;`);
  }
  e.push(`			esac`), e.push(`			;;`), e.push(`	esac`), e.push(`}`), e.push(``);
}
function emitZshLeafFunction(e, t, n) {
  let r = buildZshFlagSpecsFromFlags(n.mergedFlags);
  if (e.push(`${t}() {`), r.length > 0) {
    e.push(`	_arguments \\`);
    for (let t = 0;t < r.length; t++) {
      let n = t < r.length - 1 ? ` \\` : ``;
      e.push(`		${r[t]}${n}`);
    }
  }
  e.push(`}`), e.push(``);
}
function appendZshCommandCandidates(e, t, n) {
  for (let r of t) {
    let t = resolvePlainHelpDescription(r.description ?? r.name);
    for (let i of [r.name, ...r.aliases])
      e.push(`${n}${quoteShellArg(`${i}:${t}`)}`);
  }
}
function escapeZshCasePatternValue(e) {
  return /^[a-zA-Z0-9_\-.]+$/.test(e) ? e : e.replace(/\\/g, `\\\\`).replace(/'/g, `\\'`).replace(/"/g, `\\"`).replace(/`/g, "\\`").replace(/\|/g, `\\|`).replace(/\*/g, `\\*`).replace(/\?/g, `\\?`).replace(/\[/g, `\\[`).replace(/\]/g, `\\]`).replace(/\(/g, `\\(`).replace(/\)/g, `\\)`).replace(/\{/g, `\\{`).replace(/\}/g, `\\}`).replace(/\+/g, `\\+`).replace(/!/g, `\\!`).replace(/@/g, `\\@`).replace(/#/g, `\\#`).replace(/~/g, `\\~`).replace(/\s/g, (e) => e === ` ` ? `\\ ` : `\\${e}`);
}
function escapeZshDescription(e) {
  return e.replace(/\\/g, `\\\\`).replace(/\]/g, `\\]`);
}
function buildZshFlagSpecsFromFlags(e) {
  let t = [];
  for (let [n, r] of Object.entries(e)) {
    if (!acceptsArgv(r))
      continue;
    let e = escapeZshDescription(r.description === undefined ? n : resolvePlainHelpDescription(r.description)), i = `--${n}`, a = getFlagAliasNames(r, { kind: `short` }).map((e) => `-${e}`), o = getFlagAliasNames(r, { kind: `long` }).map((e) => `--${e}`), s = getVisibleNegatedName(n, r), c = s === undefined ? [] : [`--${s}`], l = [...a, i, ...o, ...c], u = staticFlagCandidates(r), d = ``;
    if (flagExpectsValue(r) && (d = u === undefined ? `:value:` : `:value:(${u.map(escapeZshEnumValue).join(` `)})`), l.length > 1) {
      let n = l.map(escapeZshCasePatternValue).join(`,`);
      t.push(`${quoteShellArg(`(${l.join(` `)})`)}{${n}}${quoteShellArg(`[${e}]${d}`)}`);
    } else
      t.push(quoteShellArg(`${i}[${e}]${d}`));
  }
  return t;
}
function escapeZshEnumValue(e) {
  return /^[a-zA-Z0-9_\-.]+$/.test(e) ? e : e.replace(/\\/g, `\\\\`).replace(/ /g, `\\ `).replace(/\(/g, `\\(`).replace(/\)/g, `\\)`);
}
function generateCompletion(e, t, n) {
  switch (t) {
    case `bash`:
      return generateBashCompletion(e, n);
    case `zsh`:
      return generateZshCompletion(e, n);
    case `fish`:
      return generateFishCompletion(e, n);
    case `powershell`:
      return generatePowerShellCompletion(e, n);
  }
}
var completion_exports;
var init_completion_qwEqLQiF = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  init_core_PEuS1fUp();
  init_version();
  completion_exports = /* @__PURE__ */ __exportAll({ generateCompletion: () => generateCompletion });
});

function interceptsCandidate(e, t, n, r) {
  return !t.startsWith(`-`) || t === `-` ? false : matchRootToken(t, e.builtins).kind !== `unrelated` || builtinEnabled(e.builtins, `help`) && t.startsWith(`--help=`) && requestedHelpMode([t], r) !== undefined || e.version !== undefined && (t === `--version` || t === `-${e.versionAlias ?? `V`}`) || e.completionsFlag !== undefined && (t === `--completions` || t.startsWith(`--completions=`)) ? true : e.configSettings !== undefined && (e.configSettings.noConfigFlag === true && t === `--no-config` || n === undefined && t.startsWith(`--config=`) && t !== `--config=`);
}
function completionPosition(e, t, n, r) {
  let i = e.configSettings === undefined ? undefined : extractConfigFlag(n, e.configSettings.noConfigFlag), a = i?.filteredArgv ?? n, o = readRootOutputFlags(a, e.builtins).argv, s = resolveRootSurface(e).visibleDefaultCommand, c = e.defaultCommandRouted && t.defaultCommand !== undefined ? [...t.commands, t.defaultCommand] : t.commands, l = dispatch(o, buildRootCommandMap(c), [], buildFlagLookup(e.defaultCommand?.flags ?? {}, e.flagSettings), e.flagSettings);
  if (l.kind === `unknown` && (l.parentPath.length > 0 || s === undefined || t.defaultCommand === undefined || !canDelegateUnknownRootToDefault(t.defaultCommand, l.input) || l.input !== `` && findClosestCommand(l.input, l.candidates) !== undefined))
    return;
  let u = l.kind === `unknown` ? s : l.command.schema;
  if (u === undefined)
    return;
  let d = l.kind === `unknown` ? [] : l.commandPath, f = l.kind === `unknown` ? o : l.remainingArgv, p = { ...collectPropagatedFlags(d), ...u.flags }, m = u.args.filter((e) => acceptsArgv(e.schema)), h = 0, g = false, _, v = buildFlagLookup(p, e.flagSettings), y = u.constraints?.some(excludesOtherInputs) ? /* @__PURE__ */ new Map : undefined, b = 0;
  for (let [t, n] of f.entries())
    if (b > 0)
      b--;
    else if (!g && n === `--`)
      g = true;
    else if (!g && n.startsWith(`-`) && n !== `-`) {
      if (BUILTIN_NAMES.some((t) => builtinEnabled(e.builtins, t) && (BUILTIN_SPECS[t].short.includes(n) || BUILTIN_SPECS[t].long.some((e) => n === e || n.startsWith(`${e}=`)))) || e.version !== undefined && (n === `--version` || n === `-${e.versionAlias ?? `V`}`))
        continue;
      let a = matchFlag(n, v);
      if (a === undefined || a.entry.negated && a.inline !== undefined)
        return;
      let o = adjacentArgvValue(f, t), s = a.inline === undefined && n.startsWith(`--`) && consumesSeparateBoolean(a.entry, o) ? o : undefined;
      if (y !== undefined) {
        if (!n.startsWith(`--`))
          for (let e of n.slice(1)) {
            let t = v.get(e);
            if (t === undefined || flagExpectsValue(t.schema))
              break;
            recordActiveFlag(y, t, undefined);
          }
        recordActiveFlag(y, a.entry, a.inline ?? s);
      }
      if (n.startsWith(`--`) && a.entry.schema.variadic === true) {
        if (b = variadicLongValueCount(f, t, v, a.inline !== undefined), t + b === f.length - 1 && r !== undefined && variadicLongValueCount(f, t, v, a.inline !== undefined, r) > b) {
          let t = a.inline === undefined && b === 0, n = a.entry.schema.allowHyphenValues === true;
          _ = { entry: a.entry, accepts: (r) => acceptsVariadicValue(r, v, t, n) && (n || !interceptsCandidate(e, r, i?.configPath, u.helpTopics)) };
          break;
        }
      } else
        a.inline === undefined && (s === undefined ? flagExpectsValue(a.entry.schema) && separateFlagValue(f, t + 1, a.entry.schema, r) !== undefined && (t + 1 === f.length ? _ = { entry: a.entry, accepts: (e) => separateFlagValue(f, t + 1, a.entry.schema, e) !== undefined } : b = 1) : b = 1);
    } else {
      if (m[h] === undefined && !m[m.length - 1]?.schema.variadic)
        return;
      h++;
    }
  return { command: u, path: d, result: l, flags: p, args: m, positional: h, afterSeparator: g, pending: _, lookup: v, activeFlags: y };
}
function recordActiveFlag(e, t, n) {
  let { name: r, schema: i, negated: a } = t;
  if (i.duplicates === `first` && e.has(r))
    return;
  let o = !a;
  if (i.kind === `boolean` && n !== undefined)
    try {
      o = coerceFlagValue(r, n, i) === true;
    } catch {
      return;
    }
  e.set(r, o);
}
function blockedFlagNames(e) {
  let t = /* @__PURE__ */ new Set;
  if (e.activeFlags === undefined || e.afterSeparator)
    return t;
  let n = new Set(e.args.slice(0, e.positional).map(({ name: e }) => e));
  for (let r of e.command.constraints ?? []) {
    if (!excludesOtherInputs(r))
      continue;
    let i = r.inputs.filter(({ kind: t, name: r }) => t === `flag` ? e.activeFlags?.get(r) === true : n.has(r));
    for (let e of r.inputs)
      e.kind === `flag` && i.some((t) => t !== e) && t.add(e.name);
  }
  return t;
}
function findCompletion(e, t, n) {
  let { args: r, path: i, result: a, positional: o, afterSeparator: s, pending: c, lookup: l } = e, u = t[t.length - 1] ?? ``, d = ``, f, p, m = [];
  if (c !== undefined)
    f = { kind: `flag`, name: c.entry.name }, p = c.entry.schema.completion;
  else if (!s && u.startsWith(`-`)) {
    let e = matchFlag(u, l);
    if (e?.inline === undefined || e.entry.negated)
      return;
    f = { kind: `flag`, name: e.entry.name }, p = e.entry.schema.completion, d = u.slice(0, u.length - e.inline.length), u = e.inline;
  } else {
    let e = r[o] ?? (r[r.length - 1]?.schema.variadic ? r[r.length - 1] : undefined);
    if (e === undefined)
      return;
    o === 0 && !s && (m = (a.kind === `unknown` ? a.candidates : [...new Set(a.command.subcommands.values())]).filter((e) => !e.schema.hidden).flatMap((e) => [e.schema.name, ...e.schema.aliases])), f = { kind: `arg`, name: e.name }, p = e.schema.completion;
  }
  if (p !== undefined)
    return { handler: p, tokenPrefix: d, commandCandidates: m, context: { prefix: u, commandPath: i.map((e) => e.name), input: f, argv: t, env: n } };
}
function matchFlag(e, t) {
  if (e.startsWith(`--`)) {
    let n = e.indexOf(`=`), r = t.get(e.slice(2, n < 0 ? undefined : n));
    return r === undefined ? undefined : { entry: r, inline: n < 0 ? undefined : e.slice(n + 1) };
  }
  for (let n = 1;n < e.length; n++) {
    let r = t.get(e[n] ?? ``);
    if (r === undefined)
      return;
    if (flagExpectsValue(r.schema) || n === e.length - 1)
      return { entry: r, inline: n === e.length - 1 ? undefined : e.slice(n + 1) };
  }
}
async function completeValues(e, t, n, r, i) {
  if (e.configSettings?.noConfigFlag === true && extractConfigFlag(n, true).error !== undefined)
    return { exitCode: 0, candidates: [] };
  let a = n.length === 0 ? undefined : completionPosition(e, t, sliceArgvHead(n, n.length - 1), n.at(-1));
  if (a === undefined)
    return { exitCode: 1, candidates: [] };
  let o = findCompletion(a, n, r);
  if (o === undefined) {
    let t = n[n.length - 1] ?? ``, r = blockedFlagNames(a);
    if (i !== `all` || a.afterSeparator || r.size === 0 || a.pending !== undefined || t !== `` && !t.startsWith(`-`) || t.includes(`=`))
      return { exitCode: 1, candidates: [] };
    let o = Object.entries(a.flags).flatMap(([e, t]) => {
      if (!acceptsArgv(t))
        return [];
      let n = getVisibleNegatedName(e, t);
      return [...r.has(e) ? [] : [`--${e}`, ...getFlagAliasNames(t).map((e) => e.length === 1 ? `-${e}` : `--${e}`)], ...n === undefined ? [] : [`--${n}`]];
    }), s = a.result.kind === `unknown` ? a.result.candidates : [...new Set(a.result.command.subcommands.values())], c = a.positional === 0 ? s.filter((e) => !e.schema.hidden).flatMap(({ schema: e }) => [e.name, ...e.aliases]) : [], l = a.result.kind === `unknown` ? [...builtinEnabled(e.builtins, `help`) ? [`--help`] : [], ...e.version === undefined ? [] : [`--version`, ...e.versionAlias === undefined ? [] : [`-${e.versionAlias}`]]] : [];
    return { exitCode: 0, candidates: [.../* @__PURE__ */ new Set([...c, ...l, ...o])].filter((e) => !/\p{Cc}/u.test(e) && e.startsWith(t)) };
  }
  try {
    let e = await o.handler(o.context);
    return { exitCode: 0, candidates: [.../* @__PURE__ */ new Set([...o.commandCandidates, ...e])].filter((e) => typeof e == `string` && e.length > 0 && !/\p{Cc}/u.test(e) && e.startsWith(o.context.prefix) && (a.pending?.accepts(e) ?? true)).map((e) => i === `value-only` ? e : o.tokenPrefix + e) };
  } catch {
    return { exitCode: 0, candidates: o.commandCandidates.filter((e) => e.startsWith(o.context.prefix) && (a.pending?.accepts(e) ?? true)) };
  }
}
async function completeRequest(e, t, n, r) {
  let i = n[1] === `--` && [`--blocked-flags`, `--value-only`, `--values`].includes(n[0] ?? ``), a = invocationArgv(n.slice(i ? 2 : +(n[0] === `--`)), t, e, undefined, e.configSettings !== undefined);
  if (i && n[0] === `--blocked-flags`) {
    let n = completionPosition(e, t, a);
    return { exitCode: 0, candidates: n === undefined ? [] : [...blockedFlagNames(n)] };
  }
  return completeValues(e, t, a, r, i && n[0] === `--values` ? `values` : i ? `value-only` : `all`);
}
var dynamic_exports;
var init_dynamic_Dgm5HjR3 = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  init_core_PEuS1fUp();
  dynamic_exports = /* @__PURE__ */ __exportAll({ completeRequest: () => completeRequest });
});

function isPlainObject(e) {
  if (typeof e != `object` || !e || Array.isArray(e))
    return false;
  let t = Object.getPrototypeOf(e);
  return t === Object.prototype || t === null;
}
function joinPath(e, ...t) {
  let n = e.includes(`\\`) ? `\\` : `/`;
  return [e.endsWith(n) ? e.slice(0, -1) : e, ...t].join(n);
}
function ancestorDirs(e) {
  let t = e.includes(`\\`) ? `\\` : `/`, n = e;
  for (;n.length > 1 && n.endsWith(t) && !n.endsWith(`:${t}`); )
    n = n.slice(0, -1);
  let r = [n];
  for (;; ) {
    let e = n.lastIndexOf(t);
    if (e < 0)
      break;
    let i = n.slice(0, e);
    if (i === `` ? i = t : /^[A-Za-z]:$/.test(i) && (i = `${i}${t}`), i === n)
      break;
    r.push(i), n = i;
  }
  return r;
}
function getExtension(e) {
  let t = e.lastIndexOf(`.`);
  return t <= Math.max(e.lastIndexOf(`/`), e.lastIndexOf(`\\`)) ? `` : e.slice(t + 1).toLowerCase();
}
function buildConfigSearchPaths(e, t) {
  let n = buildExtensionList(t.loaders), r = [];
  for (let i of ancestorDirs(t.baseDir)) {
    for (let t of n)
      r.push(joinPath(i, `.${e}.${t}`));
    for (let t of n)
      r.push(joinPath(i, `${e}.config.${t}`));
    for (let t of n)
      r.push(joinPath(i, `.config`, `${e}.${t}`));
  }
  for (let i of t.userConfigDirs)
    for (let t of n)
      r.push(joinPath(i, e, `config.${t}`));
  for (let i of t.systemConfigDirs ?? [])
    for (let t of n)
      r.push(joinPath(i, e, `config.${t}`));
  return r;
}
function buildExtensionList(e) {
  let t = /* @__PURE__ */ new Set, n = [];
  for (let e of jsonLoader.extensions) {
    let r = e.toLowerCase();
    t.has(r) || (t.add(r), n.push(r));
  }
  if (e !== undefined)
    for (let r of e)
      for (let e of r.extensions) {
        let r = e.toLowerCase();
        t.has(r) || (t.add(r), n.push(r));
      }
  return n;
}
function buildLoaderMap(e) {
  let t = /* @__PURE__ */ new Map;
  for (let e of jsonLoader.extensions)
    t.set(e.toLowerCase(), jsonLoader);
  if (e !== undefined)
    for (let n of e)
      for (let e of n.extensions)
        t.set(e.toLowerCase(), n);
  return t;
}
async function discoverConfig(e, t, n) {
  let r = buildLoaderMap(n?.loaders), i = n?.configPath === undefined ? n?.searchPaths ?? buildConfigSearchPaths(e, { baseDir: n?.baseDir ?? t.cwd, userConfigDirs: t.userConfigDirs ?? [t.configDir], systemConfigDirs: t.systemConfigDirs ?? [], ...n?.loaders === undefined ? {} : { loaders: n.loaders } }) : [n.configPath];
  for (let e of i) {
    let i = getExtension(e), a = r.get(i), o = ``, s;
    if (a && !(`parse` in a) && t.configFileExists)
      try {
        s = await t.configFileExists(e, n?.configPath !== undefined);
      } catch (t) {
        throw new CLIError(`Cannot access config file: ${e}`, { code: `CONFIG_READ_ERROR`, cause: t, details: { path: e } });
      }
    else {
      let n = await t.readFile(e);
      s = n !== null, n !== null && (o = n);
    }
    if (s) {
      if (a === undefined)
        throw new CLIError(`No loader registered for config format: .${i}`, { code: `CONFIG_UNKNOWN_FORMAT`, details: { path: e, extension: i }, suggest: `Supported formats: ${[...r.keys()].join(`, `)}` });
      try {
        let n = `parse` in a ? a.parse(o) : await a.load(e, t);
        if (!isPlainObject(n))
          throw Error(`Config loader must return a plain object`);
        return { found: true, path: e, data: n, format: i };
      } catch (t) {
        throw new CLIError(`Failed to parse config file: ${e}`, { code: `CONFIG_PARSE_ERROR`, cause: t, details: { path: e, format: i, message: t instanceof Error ? t.message : String(t) }, suggest: `parse` in a ? `Check the config file for syntax errors` : `Check that the config loader can load this file and returns a plain object` });
      }
    }
    if (n?.configPath !== undefined)
      throw new CLIError(`Config file not found: ${e}`, { code: `CONFIG_NOT_FOUND`, details: { path: e }, suggest: `Create the config file or remove the --config flag` });
  }
  return { found: false };
}
var config_exports, jsonLoader;
var init_config_ehleJwBb = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  init_core_PEuS1fUp();
  config_exports = /* @__PURE__ */ __exportAll({ discoverConfig: () => discoverConfig });
  jsonLoader = { extensions: [`json`], parse: (e) => {
    let t = JSON.parse(e);
    if (typeof t != `object` || !t || Array.isArray(t))
      throw Error(`Config must be a JSON object`);
    return t;
  } };
});

function isPlainObject2(e) {
  return typeof e == `object` && !!e && !Array.isArray(e);
}
function parentDir(e) {
  let t = e.lastIndexOf(`/`), n = e.lastIndexOf(`\\`), r = Math.max(t, n), i = n > t ? `\\` : `/`;
  if (r < 0)
    return;
  if (r === 0)
    return e.length > 1 ? i : undefined;
  let a = e.slice(0, r);
  if (a.length === 2 && a[1] === `:`) {
    let t = `${a}${i}`;
    return t === e ? undefined : t;
  }
  return a;
}
function joinPath2(e, t) {
  let n = e.includes(`\\`) ? `\\` : `/`;
  return e.endsWith(n) ? `${e}${t}` : `${e}${n}${t}`;
}
function manifestHasMetadata(e) {
  return e.name !== undefined || e.version !== undefined || e.description !== undefined || e.bin !== undefined || e.homepage !== undefined || e.repository !== undefined;
}
async function discoverManifest(e, t = {}) {
  let n = t.files ?? DEFAULT_MANIFEST_FILES, r = t.startDir ?? e.cwd;
  for (;r !== undefined; ) {
    for (let t of n) {
      let n = null;
      try {
        n = await e.readFile(joinPath2(r, t));
      } catch {}
      if (n !== null) {
        let e = parsePackageJson(n);
        if (e !== null && manifestHasMetadata(e))
          return e;
      }
    }
    r = parentDir(r);
  }
  return null;
}
function isJsonWhitespace(e) {
  return e === ` ` || e === `	` || e === `
` || e === `\r`;
}
function stripJsonc(e) {
  let t = ``, n = false, r = false;
  for (let i = 0;i < e.length; i += 1) {
    let a = e[i] ?? ``;
    if (n)
      t += a, r ? r = false : a === `\\` ? r = true : a === `"` && (n = false);
    else if (a === `"`)
      n = true, t += a;
    else if (a === `/` && e[i + 1] === `/`) {
      for (i += 2;i < e.length && e[i] !== `
`; )
        i += 1;
      --i;
    } else if (a === `/` && e[i + 1] === `*`) {
      for (i += 2;i < e.length && (e[i] !== `*` || e[i + 1] !== `/`); )
        i += 1;
      i += 1;
    } else
      t += a;
  }
  let i = ``;
  n = false, r = false;
  for (let e = 0;e < t.length; e += 1) {
    let a = t[e] ?? ``;
    if (n)
      i += a, r ? r = false : a === `\\` ? r = true : a === `"` && (n = false);
    else if (a === `"`)
      n = true, i += a;
    else {
      if (a === `,`) {
        let n = e + 1;
        for (;n < t.length && isJsonWhitespace(t[n] ?? ``); )
          n += 1;
        let r = t[n];
        if (r === `}` || r === `]`)
          continue;
      }
      i += a;
    }
  }
  return i;
}
function parsePackageJson(e) {
  let t;
  try {
    t = JSON.parse(e);
  } catch {
    try {
      t = JSON.parse(stripJsonc(e));
    } catch {
      return null;
    }
  }
  try {
    if (!isPlainObject2(t))
      return null;
    let e = typeof t.name == `string` ? t.name : undefined, n = typeof t.version == `string` ? t.version : undefined, r = typeof t.description == `string` ? t.description : undefined, i = parseBinField(t.bin), a = typeof t.homepage == `string` ? t.homepage : undefined, o = parseRepositoryField(t.repository);
    return { ...e === undefined ? {} : { name: e }, ...n === undefined ? {} : { version: n }, ...r === undefined ? {} : { description: r }, ...i === undefined ? {} : { bin: i }, ...a === undefined ? {} : { homepage: a }, ...o === undefined ? {} : { repository: o } };
  } catch {
    return null;
  }
}
function parseBinField(e) {
  if (typeof e == `string`)
    return e;
  if (!isPlainObject2(e))
    return;
  let t = {};
  for (let [n, r] of Object.entries(e)) {
    if (typeof r != `string`)
      return;
    t[n] = r;
  }
  return t;
}
function parseRepositoryField(e) {
  if (typeof e == `string`)
    return e;
  if (!isPlainObject2(e))
    return;
  let t = typeof e.type == `string` ? e.type : undefined, n = typeof e.url == `string` ? e.url : undefined, r = typeof e.directory == `string` ? e.directory : undefined;
  if (t !== undefined || n !== undefined || r !== undefined)
    return { ...t === undefined ? {} : { type: t }, ...n === undefined ? {} : { url: n }, ...r === undefined ? {} : { directory: r } };
}
function inferCliName(e, t = {}) {
  if (typeof e.bin == `object`) {
    let t = Object.keys(e.bin);
    if (t.length > 0 && t[0] !== undefined)
      return t[0];
  }
  if (e.name !== undefined) {
    if (t.stripScope === false)
      return e.name;
    let n = e.name.indexOf(`/`);
    return n >= 0 ? e.name.slice(n + 1) : e.name;
  }
}
var package_json_exports, DEFAULT_MANIFEST_FILES;
var init_package_json_hqUWeazy = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  package_json_exports = /* @__PURE__ */ __exportAll({ discoverManifest: () => discoverManifest, inferCliName: () => inferCliName });
  DEFAULT_MANIFEST_FILES = [`package.json`];
});

var DEFINITION_SCHEMA_URL = `https://dreamcli.kjanat.dev/schemas/definition/v1.schema.json`;
var init_constants_HiiCz_jz = () => {};

function resolveOptions2(e) {
  return { includeHidden: e?.includeHidden ?? true, includePrompts: e?.includePrompts ?? true, envPrefix: e?.envPrefix };
}
function generateSchema(e, t, n) {
  let r = resolveOptions2(t), i = r.envPrefix ?? e.envPrefix, a = t?.groupOrder ?? e.helpConfig?.groupOrder, o = n ?? { name: e.name, version: e.version }, s = e.defaultCommand !== undefined && (r.includeHidden || !e.defaultCommand.hidden) ? serializeCommand(e.defaultCommand, r, o) : undefined;
  return { $schema: DEFINITION_SCHEMA_URL, schemaVersion: 1, name: e.name, ...e.version === undefined ? {} : { version: e.version }, ...e.description === undefined ? {} : { description: resolvePlainHelpDescription(e.description) }, ...i === undefined ? {} : { envPrefix: i }, ...a === undefined ? {} : { groupOrder: [...a] }, ...s === undefined ? {} : { defaultCommand: s }, commands: e.commands.filter((e) => r.includeHidden || !e.hidden).map((e) => serializeCommand(e, r, o)) };
}
function generateCommandSchema(e, t, n) {
  let r = n ?? { name: e.name, version: undefined }, i = resolveOptions2(t);
  return { schemaVersion: 1, ...i.envPrefix === undefined ? {} : { envPrefix: i.envPrefix }, ...t?.groupOrder === undefined ? {} : { groupOrder: [...t.groupOrder] }, ...serializeCommand(e, i, r) };
}
function serializeCommand(e, t, n) {
  let r = {};
  for (let [n, i] of Object.entries(e.flags))
    r[n] = serializeFlag(i, t);
  return { name: e.name, ...e.description === undefined ? {} : { description: resolvePlainHelpDescription(e.description) }, ...e.details === undefined ? {} : { details: resolvePlainHelpDescription(e.details) }, ...e.aliases.length > 0 ? { aliases: [...e.aliases] } : {}, ...e.hidden ? { hidden: true } : {}, ...e.examples.length > 0 ? { examples: e.examples.map((e) => serializeExample(e, n)) } : {}, flags: r, ...e.flagDeclarationOrder === undefined ? {} : { flagDeclarationOrder: [...e.flagDeclarationOrder] }, args: e.args.map((e) => serializeArgEntry(e, t)), ...e.constraints?.length ? { constraints: e.constraints } : {}, commands: e.commands.filter((e) => t.includeHidden || !e.hidden).map((e) => serializeCommand(e, t, n)) };
}
function serializeFlag(e, t, n = false) {
  let r = getFlagAliasNames(e), { stringConstraints: i, pathChecks: a, negation: o } = e, s = n || e.sensitive;
  return { kind: e.kind, presence: e.presence, ...!s && isJsonSerializable(e.defaultValue) ? { defaultValue: e.defaultValue } : {}, ...e.defaultDescription === undefined ? {} : { defaultDescription: e.defaultDescription }, ...e.sensitive ? { sensitive: true } : {}, ...r.length > 0 ? { aliases: [...r] } : {}, ...e.stdin === undefined ? {} : { stdin: serializeStdin(e.stdin) }, ...e.envVar === undefined ? {} : { envVar: e.envVar }, ...e.envIndexed === undefined ? {} : { envIndexed: serializeEnvIndexed(e.envIndexed) }, ...e.envAbsolute ? { envAbsolute: true } : {}, ...e.envEmpty === undefined ? {} : { envEmpty: e.envEmpty }, ...e.configPath === undefined ? {} : { configPath: e.configPath }, ...e.description === undefined ? {} : { description: resolvePlainHelpDescription(e.description) }, ...e.group === undefined ? {} : { group: e.group }, ...e.advanced ? { advanced: true } : {}, ...e.completionValues === undefined ? {} : { completionValues: [...e.completionValues] }, ...e.enumValues === undefined ? {} : { enumValues: [...e.enumValues] }, ...e.numberConstraints === undefined ? {} : { numberConstraints: { ...e.numberConstraints } }, ...i === undefined ? {} : { stringConstraints: serializeStringConstraints(i) }, ...e.elementSchema === undefined ? {} : { elementSchema: serializeFlag(e.elementSchema, t, s) }, ...e.separator === undefined ? {} : { separator: e.separator }, ...e.split === undefined ? {} : { split: serializeSplit(e.split) }, ...e.duplicateKeys === `last` ? {} : { duplicateKeys: e.duplicateKeys }, ...e.unique ? { unique: true } : {}, ...a === undefined ? {} : { pathChecks: serializePathChecks(a) }, ...e.valueHint === undefined ? {} : { valueHint: e.valueHint }, ...t.includePrompts && e.prompt !== undefined ? { prompt: serializePrompt(e.prompt) } : {}, ...e.deprecated === undefined ? {} : { deprecated: e.deprecated }, ...e.propagate ? { propagate: true } : {}, ...o === undefined ? {} : { negation: { ...o.alias === undefined ? {} : { alias: o.alias }, ...o.hidden ? { hidden: true } : {} } }, ...e.duplicates === `last` ? {} : { duplicates: e.duplicates }, ...e.allowHyphenValues ? { allowHyphenValues: true } : {}, ...e.separateValue === true ? { separateValue: true } : {}, ...e.variadic === true ? { variadic: true } : {} };
}
function serializeStringConstraints(e) {
  let t = e.pattern;
  return { ...e.nonEmpty === undefined ? {} : { nonEmpty: e.nonEmpty }, ...e.minLength === undefined ? {} : { minLength: e.minLength }, ...e.maxLength === undefined ? {} : { maxLength: e.maxLength }, ...t === undefined ? {} : { pattern: { source: t.source, flags: t.flags } } };
}
function serializeEnvIndexed(e) {
  return e.fields === undefined ? { count: e.count, value: e.value } : { count: e.count, fields: { ...e.fields } };
}
function serializePathChecks(e) {
  return { mustExist: e.mustExist, ...e.type === undefined ? {} : { type: e.type }, ...e.create ? { create: true } : {} };
}
function serializeArgEntry(e, t) {
  return { name: e.name, ...serializeArgValue(e.schema, t) };
}
function serializeArgValue(e, t) {
  let { stringConstraints: n, pathChecks: r } = e;
  return { kind: e.kind, presence: e.presence, ...e.variadic ? { variadic: true } : {}, ...e.stdin === undefined ? {} : { stdin: serializeStdin(e.stdin) }, ...!e.sensitive && isJsonSerializable(e.defaultValue) ? { defaultValue: e.defaultValue } : {}, ...e.defaultDescription === undefined ? {} : { defaultDescription: e.defaultDescription }, ...e.sensitive ? { sensitive: true } : {}, ...e.description === undefined ? {} : { description: resolvePlainHelpDescription(e.description) }, ...e.group === undefined ? {} : { group: e.group }, ...e.envVar === undefined ? {} : { envVar: e.envVar }, ...e.envIndexed === undefined ? {} : { envIndexed: serializeEnvIndexed(e.envIndexed) }, ...e.envAbsolute ? { envAbsolute: true } : {}, ...e.envEmpty === undefined ? {} : { envEmpty: e.envEmpty }, ...e.configPath === undefined ? {} : { configPath: e.configPath }, ...e.enumValues === undefined ? {} : { enumValues: [...e.enumValues] }, ...e.elementSchema === undefined ? {} : { elementSchema: serializeArgElementValue(e.elementSchema) }, ...e.numberConstraints === undefined ? {} : { numberConstraints: { ...e.numberConstraints } }, ...n === undefined ? {} : { stringConstraints: serializeStringConstraints(n) }, ...r === undefined ? {} : { pathChecks: serializePathChecks(r) }, ...e.valueHint === undefined ? {} : { valueHint: e.valueHint }, ...e.separator === undefined ? {} : { separator: e.separator }, ...e.split === undefined ? {} : { split: serializeSplit(e.split) }, ...e.duplicateKeys === `last` ? {} : { duplicateKeys: e.duplicateKeys }, ...e.unique ? { unique: true } : {}, ...t.includePrompts && e.prompt !== undefined ? { prompt: serializePrompt(e.prompt) } : {}, ...e.deprecated === undefined ? {} : { deprecated: e.deprecated } };
}
function serializeArgElementValue(e) {
  if (e.kind === `keyValue`)
    throw TypeError(`Arg element schema kind 'keyValue' is not supported`);
  return { kind: e.kind, presence: `required`, ...e.enumValues === undefined ? {} : { enumValues: [...e.enumValues] }, ...e.numberConstraints === undefined ? {} : { numberConstraints: { ...e.numberConstraints } }, ...e.stringConstraints === undefined ? {} : { stringConstraints: serializeStringConstraints(e.stringConstraints) }, ...e.pathChecks === undefined ? {} : { pathChecks: serializePathChecks(e.pathChecks) }, ...e.valueHint === undefined ? {} : { valueHint: e.valueHint } };
}
function serializeSplit(e) {
  return { ...e.env === undefined ? {} : { env: { ...e.env } }, ...e.stdin === undefined ? {} : { stdin: { ...e.stdin } } };
}
function serializeStdin(e) {
  return { when: e.when, consume: e.consume, trim: e.trim, ...e.argv === false ? { argv: false } : {} };
}
function serializePrompt(e) {
  let t = { ...e.sensitive === true || e.kind === `password` ? { sensitive: true } : {} };
  switch (e.kind) {
    case `input`:
      return { kind: e.kind, message: e.message, ...t, ...e.empty === undefined ? {} : { empty: e.empty }, ...e.trim === undefined ? {} : { trim: e.trim }, ...e.placeholder === undefined ? {} : { placeholder: e.placeholder } };
    case `password`:
      return { kind: e.kind, message: e.message, ...t, ...e.empty === undefined ? {} : { empty: e.empty } };
    case `select`:
      return { kind: e.kind, message: e.message, ...t, ...e.choices === undefined ? {} : { choices: e.choices.map(serializeChoice) } };
    case `multiselect`:
      return { kind: e.kind, message: e.message, ...t, ...e.choices === undefined ? {} : { choices: e.choices.map(serializeChoice) }, ...e.min === undefined ? {} : { min: e.min }, ...e.max === undefined ? {} : { max: e.max } };
    case `confirm`:
      return { kind: e.kind, message: e.message, ...t };
  }
}
function serializeChoice(e) {
  return { value: e.value, ...e.label === undefined ? {} : { label: e.label }, ...e.description === undefined ? {} : { description: e.description } };
}
function serializeExample(e, t) {
  return { command: resolveExampleCommand(e.command, t), ...e.description === undefined ? {} : { description: e.description } };
}
function isJsonSerializable(e, t = /* @__PURE__ */ new WeakSet) {
  if (e === undefined)
    return false;
  if (e === null)
    return true;
  let n = typeof e;
  if (n === `string` || n === `boolean`)
    return true;
  if (n === `number`)
    return Number.isFinite(e);
  if (n === `function` || n === `symbol` || n === `bigint`)
    return false;
  if (Array.isArray(e)) {
    if (t.has(e))
      return false;
    t.add(e);
    try {
      return e.every((e) => isJsonSerializable(e, t));
    } finally {
      t.delete(e);
    }
  }
  if (n === `object`) {
    let n = e;
    if (!isPlainJsonObject(n) || t.has(n))
      return false;
    t.add(n);
    try {
      return Object.values(n).every((e) => isJsonSerializable(e, t));
    } finally {
      t.delete(n);
    }
  }
  return false;
}
function isPlainJsonObject(e) {
  let t = Object.getPrototypeOf(e);
  return t === Object.prototype || t === null;
}
var json_schema_exports;
var init_json_schema_DVaQiXqU = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  init_core_PEuS1fUp();
  init_constants_HiiCz_jz();
  json_schema_exports = /* @__PURE__ */ __exportAll({ generateCommandSchema: () => generateCommandSchema, generateSchema: () => generateSchema });
});

function createPromptSession(e) {
  let t = false;
  return { ask: async (n) => {
    if (t)
      throw new CLIError(`A prompt is already active in this session`, { code: `PROMPT_BUSY` });
    if (e.prompter === undefined)
      throw new CLIError(`Interactive input is unavailable`, { code: `PROMPT_UNAVAILABLE`, suggest: `Supply input through command arguments, environment, or config, or run in an interactive terminal` });
    t = true;
    try {
      let t = resolvePromptConfig(n, undefined), r = { ...t };
      (r.kind === `input` || r.kind === `password`) && (delete r.validate, r.empty = `accept`, r.kind === `input` && (r.trim = false, r.default !== undefined && (r.sensitive || (r.placeholder = [r.placeholder, `default: ${r.default}`].filter((e) => e !== undefined).join(`, `)), delete r.default)));
      for (let i = 0;i < 10; i++) {
        let i = await e.prompter.promptOne(r);
        if (!i.answered)
          throw i.reason === `invalid` ? new CLIError(`Too many invalid prompt answers`, { code: `PROMPT_INVALID`, exitCode: 2 }) : new PromptCancelledError;
        let a = i.value, o;
        if (n.kind === `input` || n.kind === `password`) {
          if (typeof a != `string`)
            o = `Please enter text.`;
          else {
            let e = await prepareTextAnswer(n, a);
            e.ok ? a = e.value : o = e.message;
          }
        } else if (n.kind === `confirm`)
          typeof a != `boolean` && (o = `Please answer yes or no.`);
        else {
          let e = t.kind === `select` || t.kind === `multiselect` ? t.choices : [];
          if (n.kind === `select`)
            e.some((e) => e.value === a) || (o = `Please select an available choice.`);
          else if (!Array.isArray(a) || !a.every((t) => e.some((e) => e.value === t)))
            o = `Please select available choices.`;
          else {
            let e = [...new Set(a)];
            a = e, n.min !== undefined && e.length < n.min && (o = `Please select at least ${n.min}.`), n.max !== undefined && e.length > n.max && (o = `Please select at most ${n.max}.`);
          }
        }
        if (o === undefined)
          return a;
        e.write?.(`${o}
`);
      }
      throw new CLIError(`Too many invalid prompt answers`, { code: `PROMPT_INVALID`, exitCode: 2 });
    } finally {
      t = false;
    }
  } };
}
var session_exports;
var init_session_ctbsLQyx = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  init_core_PEuS1fUp();
  session_exports = /* @__PURE__ */ __exportAll({ createPromptSession: () => createPromptSession });
});

function createTerminalPrompter(e, t, n) {
  return { promptOne(r) {
    switch (r.kind) {
      case `confirm`:
        return promptConfirm(r, e, t);
      case `input`:
        return promptInput(r, e, t);
      case `password`: {
        let e = n?.readSecret;
        return e === undefined ? Promise.reject(new CLIError(`Hidden password input is unavailable`, { code: `PROMPT_UNSUPPORTED`, suggest: `Use a runtime adapter or prompt engine with hidden-input support` })) : promptInput(r, async () => {
          try {
            let t = await e();
            if (t === null)
              throw new PromptCancelledError(`eof`);
            return t;
          } finally {
            t(`
`);
          }
        }, t);
      }
      case `select`:
        return promptSelect(r, e, t);
      case `multiselect`:
        return promptMultiselect(r, e, t);
    }
  } };
}
async function promptConfirm(e, t, n) {
  let r = e.default ?? true, i = 0;
  for (;i < 10; ) {
    let a = e.sensitive ? `(y/n)` : r ? `(Y/n)` : `(y/N)`;
    n(`${e.message} ${a} `);
    let o = await t();
    if (o === null)
      return { answered: false };
    let s = o.trim().toLowerCase();
    if (s === ``)
      return { answered: true, value: r };
    if (s === `y` || s === `yes`)
      return { answered: true, value: true };
    if (s === `n` || s === `no`)
      return { answered: true, value: false };
    n(`Please answer y or n.
`), i += 1;
  }
  return n(`Too many invalid attempts.
`), { answered: false, reason: `invalid` };
}
async function promptInput(e, t, n) {
  let r = 0, i = [];
  e.kind === `input` && e.placeholder !== undefined && i.push(e.placeholder), e.kind === `input` && e.default !== undefined && !e.sensitive && i.push(`default: ${e.default}`);
  let a = i.length > 0 ? ` (${i.join(`, `)})` : ``;
  for (;r < 10; ) {
    n(`${e.message}${a}: `);
    let i = await t();
    if (i === null)
      return { answered: false };
    let o = await prepareTextAnswer(e, i);
    if (o.ok)
      return { answered: true, value: o.value };
    n(`${o.message}
`), r += 1;
  }
  if (e.kind === `password`)
    throw new CLIError(`Too many invalid prompt answers`, { code: `PROMPT_INVALID`, exitCode: 2 });
  return n(`Too many invalid attempts.
`), { answered: false, reason: `invalid` };
}
async function promptSelect(e, t, n) {
  let r = 0;
  for (;r < 10; ) {
    n(`${e.message}
`);
    for (let t = 0;t < e.choices.length; t += 1) {
      let r = e.choices[t];
      if (r === undefined)
        continue;
      let i = r.label ?? r.value, a = r.description === undefined ? `` : ` - ${r.description}`;
      n(`  ${t + 1}) ${i}${a}
`);
    }
    n(`Enter number: `);
    let i = await t();
    if (i === null)
      return { answered: false };
    let a = Number(i.trim());
    if (Number.isNaN(a) || !Number.isInteger(a) || a < 1 || a > e.choices.length) {
      n(`Please enter a number between 1 and ${e.choices.length}.
`), r += 1;
      continue;
    }
    let o = e.choices[a - 1];
    if (o === undefined)
      r += 1;
    else
      return { answered: true, value: o.value };
  }
  return n(`Too many invalid attempts.
`), { answered: false, reason: `invalid` };
}
async function promptMultiselect(e, t, n) {
  let r = 0;
  for (;r < 10; ) {
    n(`${e.message}
`);
    for (let t = 0;t < e.choices.length; t += 1) {
      let r = e.choices[t];
      if (r === undefined)
        continue;
      let i = r.label ?? r.value, a = r.description === undefined ? `` : ` - ${r.description}`;
      n(`  ${t + 1}) ${i}${a}
`);
    }
    n(`Enter numbers separated by commas (e.g. 1,3${e.min === undefined ? `` : `, min: ${e.min}`}${e.max === undefined ? `` : `, max: ${e.max}`}): `);
    let i = await t();
    if (i === null)
      return { answered: false };
    let a = i.trim();
    if (a === ``) {
      if (e.min !== undefined && e.min > 0) {
        n(`Please select at least ${e.min}.
`), r += 1;
        continue;
      }
      return { answered: true, value: [] };
    }
    let o = a.split(`,`).map((e) => e.trim()), s = [], c = true;
    for (let t of o) {
      let r = Number(t);
      if (Number.isNaN(r) || !Number.isInteger(r) || r < 1 || r > e.choices.length) {
        n(`Invalid selection '${t}'. Use numbers between 1 and ${e.choices.length}.
`), c = false;
        break;
      }
      s.push(r);
    }
    if (!c) {
      r += 1;
      continue;
    }
    let l = [...new Set(s)];
    if (e.min !== undefined && l.length < e.min)
      n(`Please select at least ${e.min}.
`), r += 1;
    else if (e.max !== undefined && l.length > e.max)
      n(`Please select at most ${e.max}.
`), r += 1;
    else
      return { answered: true, value: l.map((t) => e.choices[t - 1]?.value ?? ``) };
  }
  return n(`Too many invalid attempts.
`), { answered: false, reason: `invalid` };
}
var terminal_exports;
var init_terminal_CMFeUH_Y = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  init_core_PEuS1fUp();
  terminal_exports = /* @__PURE__ */ __exportAll({ createTerminalPrompter: () => createTerminalPrompter });
});

function createTestPrompter(e, t) {
  let n = 0;
  return { async promptOne(r) {
    for (let i = 0;i < 10; i++) {
      if (n >= e.length)
        return t?.onExhausted === `cancel` ? Promise.resolve({ answered: false }) : Promise.reject(/* @__PURE__ */ Error(`Test prompter exhausted: expected at most ${e.length} prompts, got prompt #${n + 1}`));
      let i = e[n];
      if (n += 1, i === PROMPT_CANCEL) {
        if (r.kind === `password`)
          throw new PromptCancelledError;
        return Promise.resolve({ answered: false });
      }
      if ((r.kind === `input` || r.kind === `password`) && typeof i == `string`) {
        let e = await prepareTextAnswer(r, i);
        if (!e.ok && (r.kind === `password` || e.reason === `empty`))
          continue;
        return e.ok ? { answered: true, value: e.value } : { answered: false };
      }
      return Promise.resolve({ answered: true, value: i });
    }
    if (r.kind !== `password`)
      return { answered: false, reason: `invalid` };
    throw new CLIError(`Too many invalid prompt answers`, { code: `PROMPT_INVALID`, exitCode: 2 });
  } };
}
var test_prompter_exports, PROMPT_CANCEL;
var init_test_prompter_BmunkzHj = __esm(() => {
  init_rolldown_runtime_DOYBPklu();
  init_core_PEuS1fUp();
  test_prompter_exports = /* @__PURE__ */ __exportAll({ createTestPrompter: () => createTestPrompter });
  PROMPT_CANCEL = Symbol.for(`dreamcli.prompt.cancel`);
});

var loadCompletion = () => Promise.resolve().then(() => (init_completion_qwEqLQiF(), {})).then((e) => completion_exports).then(({ generateCompletion: e }) => e), loadDynamicCompletion = () => Promise.resolve().then(() => (init_dynamic_Dgm5HjR3(), {})).then((e) => dynamic_exports).then(({ completeRequest: e }) => e), loadConfig = () => Promise.resolve().then(() => (init_config_ehleJwBb(), {})).then((e) => config_exports).then(({ discoverConfig: e }) => e), loadManifest = () => Promise.resolve().then(() => (init_package_json_hqUWeazy(), {})).then((e) => package_json_exports), loadJsonSchema = () => Promise.resolve().then(() => (init_json_schema_DVaQiXqU(), {})).then((e) => json_schema_exports).then(({ generateSchema: e, generateCommandSchema: t }) => ({ generateSchema: e, generateCommandSchema: t })), loadPromptSession = () => Promise.resolve().then(() => (init_session_ctbsLQyx(), {})).then((e) => session_exports).then(({ createPromptSession: e }) => e), loadTerminal = () => Promise.resolve().then(() => (init_terminal_CMFeUH_Y(), {})).then((e) => terminal_exports).then(({ createTerminalPrompter: e }) => e), loadTestPrompter = () => Promise.resolve().then(() => (init_test_prompter_BmunkzHj(), {})).then((e) => test_prompter_exports).then(({ createTestPrompter: e }) => e);
var init_feature_loaders = () => {};

async function executeCommand(e, t) {
  let { command: n, meta: r, options: i, out: a, schema: o } = e;
  t || clearRequestedExitCode(a);
  let s = [];
  try {
    let c = t ? undefined : commandHelpMode(e);
    if (c !== undefined) {
      if (a.jsonMode || i?.jsonMode === true) {
        let { generateCommandSchema: e } = await loadJsonSchema();
        return a.json(e(o, { envPrefix: i?.envPrefix, groupOrder: i?.help?.groupOrder }, { name: i?.help?.binName ?? o.name, version: i?.help?.version })), { exitCode: 0, error: undefined };
      }
      let e = i?.flags?.caseParity ?? i?.help?.caseParity, t = i?.help?.width ?? a.terminalSize?.columns, n = { ...i?.help, ...t === undefined ? {} : { width: t }, ...c === `all` ? { showAdvanced: true } : {}, ...i?.envPrefix !== undefined && i.help?.envPrefix === undefined ? { envPrefix: i.envPrefix } : {}, ...e === undefined ? {} : { caseParity: e } }, r = n.colors === undefined ? { ...n, colors: a.color } : n;
      if (typeof c == `object`) {
        let e = formatHelpTopic(o, c.group, r);
        if (e === undefined)
          throw new CLIError(`Help topic '${c.name}' has no flags in group '${c.group}'`, { code: `INVALID_SCHEMA`, details: { command: o.name, topic: c.name, group: c.group } });
        a.log(e);
      } else
        a.log(formatHelp(o, r));
      return { exitCode: 0, error: undefined };
    }
    let l = n.handler;
    if (l === undefined) {
      let e = missingActionError(o);
      return a.error(e.message), { exitCode: 1, error: e };
    }
    let u = t ?? await prepareCommandInputs(e);
    if (u.kind === `command-error`)
      throw u.error;
    let { resolved: d, parse: f, effectivePrompter: p } = u;
    s = d.skippedPathChecks;
    let m = { parse: f, args: d.args, flags: d.flags, deprecations: d.deprecations, skippedPathChecks: s, command: o, meta: r, out: a };
    await runResolvedHooks(i?.plugins, `afterResolve`, m), (o.constraints !== undefined || o.validators !== undefined) && await validateCommandInputs(o, d);
    for (let e of d.deprecations)
      a.warn(formatDeprecation(e));
    await runResolvedHooks(i?.plugins, `beforeAction`, m);
    let h;
    return await executeWithExecutionSteps(n, l, d, f, a, r, async (e) => (a.stopActive(), h ??= loadPromptSession().then((e) => e({ ...p === undefined ? {} : { prompter: p }, write: (e) => a.error(e.replace(/\n$/, ``)) })), (await h).ask(e))), await runResolvedHooks(i?.plugins, `afterAction`, m), { exitCode: getRequestedExitCode(a) ?? 0, error: undefined, skippedPathChecks: s };
  } catch (e) {
    let t = asCLIError(e);
    return i?.jsonMode === true ? a.json({ error: t.toJSON() }) : (a.error(t.message), t.suggest !== undefined && a.error(`Suggestion: ${t.suggest}`)), { exitCode: t.exitCode, error: t, skippedPathChecks: s };
  } finally {
    a.stopActive(), clearRequestedExitCode(a);
  }
}
function commandHelpMode({ options: e, argv: t, schema: n }) {
  return builtinEnabled(e?.builtins, `help`) ? requestedHelpMode(t, n.helpTopics) : undefined;
}
function missingActionError(e) {
  return new CLIError(`Command '${e.name}' has no action handler`, { code: `NO_ACTION`, suggest: `Add an .action() handler to the '${e.name}' command` });
}
function asCLIError(e) {
  return e instanceof CLIError ? e : new CLIError(`Unexpected error: ${e instanceof Error ? e.message : String(e)}`, { code: `UNEXPECTED_ERROR`, cause: e });
}
async function prepareCommandInputs({ argv: e, meta: t, options: n, out: r, schema: i }) {
  let a;
  try {
    let o = await prepareCommandArgv(n?.plugins, { argv: e, command: i, meta: t, out: r }), { parsed: s, context: c } = parseForExecution(i, o.argv, o.metadata, n?.flags);
    a = c;
    let l = n?.readStdin && !pendingFlagErrors(s.flags)?.size && invocationSelectsStdin(i.flags, i.args, s) ? await n.readStdin() : n?.stdinData, u = n?.prompter ?? await scriptedPrompter(n?.answers), d = { ...l === undefined ? {} : { stdinData: l }, ...n?.env === undefined ? {} : { env: n.env }, ...n?.config === undefined ? {} : { config: n.config }, ...u === undefined ? {} : { prompter: u }, ...n?.stat === undefined ? {} : { stat: n.stat }, ...n?.mkdir === undefined ? {} : { mkdir: n.mkdir }, ...n?.pathChecks === undefined ? {} : { pathChecks: n.pathChecks }, ...n?.envPrefix === undefined ? {} : { envPrefix: n.envPrefix } };
    return { kind: `prepared`, resolved: await resolve(i, s, d), parse: a, effectivePrompter: u };
  } catch (e) {
    return { kind: `command-error`, stage: a === undefined || e instanceof ParseError ? `parse` : `resolve`, error: asCLIError(e), ...a ? { parse: a } : {} };
  }
}
async function scriptedPrompter(e) {
  if (e !== undefined)
    return (await loadTestPrompter())(e);
}
async function prepareCommandArgv(e, t) {
  let n = t.argv, r = emptyMetadata;
  if (!e?.length)
    return { argv: n, metadata: r };
  for (let { hooks: n } of e) {
    let { beforeParse: e } = n;
    e !== undefined && await e(t);
  }
  for (let { hooks: i } of e) {
    if (!i.transformArgv)
      continue;
    n === t.argv && (n = Object.freeze(sliceArgv(n, 0)));
    let e = await i.transformArgv({ ...t, argv: n, metadata: r });
    e?.argv !== undefined && e.argv !== n && (n = Object.freeze(copyTransformedArgv(n, e.argv))), e?.metadata !== undefined && (r = Object.freeze({ __proto__: null, ...r, ...e.metadata }));
  }
  return { argv: n, metadata: r };
}
async function runResolvedHooks(e, t, n) {
  if (e !== undefined)
    for (let r of e) {
      let e = r.hooks[t];
      e !== undefined && await e(n);
    }
}
async function executeWithExecutionSteps(e, t, n, r, i, a, o) {
  let s = e.steps, { args: c, flags: l } = n, u = { args: c, flags: l, sources: n.provenance, parse: r, out: i, meta: a, ask: o }, d = async (e) => {
    await t({ ...u, ctx: e });
  };
  for (let e = s.length - 1;e >= 0; e--) {
    let t = s[e];
    if (t === undefined)
      continue;
    let n = d;
    switch (t.kind) {
      case `derive`:
        d = async (e) => {
          let r = await t.handler({ ...u, ctx: e });
          if (r === undefined)
            await n(e);
          else {
            if (typeof r != `object` || !r || Array.isArray(r))
              throw new CLIError(`derive() must return an object or undefined`, { code: `INVALID_BUILDER_STATE`, suggest: `Return an object to add context, or return nothing for validation-only derive handlers` });
            await n({ ...e, ...r });
          }
        };
        break;
      case `middleware`:
        d = async (e) => {
          await t.handler({ ...u, ctx: e, next: async (t) => {
            await n({ ...e, ...t });
          } });
        };
    }
  }
  await d({});
}
function buildRunResult(e, t) {
  return { exitCode: e.exitCode, stdout: t.stdout, stderr: t.stderr, activity: t.activity, error: e.error, skippedPathChecks: e.skippedPathChecks ?? [] };
}
function formatDeprecation(e) {
  let t = e.kind === `flag` ? `flag --${e.name}` : `argument <${e.name}>`;
  return typeof e.message == `string` ? `Warning: ${t} is deprecated: ${e.message}` : `Warning: ${t} is deprecated`;
}
function commandInvocationNeedsStdin(e, t, n, r) {
  if (builtinEnabled(r, `help`) && requestsHelp(t, e.helpTopics))
    return false;
  try {
    let r = parse(e, t, n);
    return invocationSelectsStdin(e.flags, e.args, r);
  } catch (e) {
    if (e instanceof ParseError)
      return false;
    throw e;
  }
}
function invocationNeedsStdin(e, t, n) {
  let r = planInvocation({ schema: e, compiled: t, argv: n, help: { binName: e.name }, output: PRECHECK_OUTPUT });
  switch (r.kind) {
    case `match`:
      return commandInvocationNeedsStdin(r.plan.mergedSchema, r.plan.argv, e.flagSettings, e.builtins);
    case `dispatch-error`:
    case `needs-subcommand`:
    case `root-help`:
    case `root-version`:
    case `root-completions`:
      return false;
  }
}
function isCompletionsInvocation(e, t, n) {
  if (!e.hasBuiltInCompletions)
    return false;
  let r = planInvocation({ schema: e, compiled: t, argv: n, help: { binName: e.name }, output: PRECHECK_OUTPUT });
  return r.kind === `root-completions` || r.kind === `match` && r.plan.command.schema.name === `completions`;
}
async function discoverManifestData(e, t) {
  let { discoverManifest: n } = await loadManifest();
  return n(e, { ...t.from === undefined ? {} : { startDir: t.from }, files: t.files });
}
async function inferManifestCliName(e, t) {
  let { inferCliName: n } = await loadManifest();
  return n(e, { stripScope: t });
}
async function applyPackageJsonDiscovery(e, t, n, r) {
  let i = e.packageJsonSettings, a = i !== undefined && !r ? await (async () => {
    let n = i.data ?? await discoverManifestData(t, i);
    if (n === null)
      return e;
    let r = i.inferName ? await inferManifestCliName(n, i.stripScope) : undefined;
    return { ...e, ...e.version === undefined && n.version !== undefined ? { version: n.version } : {}, ...e.description === undefined && n.description !== undefined ? { description: n.description } : {}, ...r === undefined ? {} : { name: r }, helpLinks: deriveHelpLinks(e.helpLinks, n, e.version ?? n.version) };
  })() : e;
  return n === undefined ? a : { ...a, name: n };
}
function runtimeReservedFlagCollision(e, t, n, r) {
  let i = e.configSettings?.noConfigFlag === true, a = i && t.flagSettings?.caseParity === false && r?.caseParity !== false;
  if (e.version !== t.version || a)
    try {
      assertNoReservedFlagCollisions(e.version, [n.defaultCommand?.schema, ...n.commands.map((e) => e.schema)], e.builtins, i, r, e.versionAlias);
      return;
    } catch (e) {
      if (e instanceof CLIError)
        return e;
      throw e;
    }
}
async function loadRuntimeConfig(e, t, n, r, i) {
  if (e.configSettings === undefined || r || i !== undefined)
    return i;
  try {
    let r = await (await loadConfig())(e.configSettings.appName, t, { ...n === undefined ? {} : { configPath: n }, ...e.configSettings.loaders === undefined ? {} : { loaders: e.configSettings.loaders } });
    return r.found ? r.data : undefined;
  } catch (e) {
    if (e instanceof CLIError)
      return e;
    throw e;
  }
}
function createLazyTerminalPrompter(e) {
  let t;
  return { async promptOne(n) {
    return t ??= loadTerminal().then((t) => t(e.stdin, e.stderr, e.readSecret === undefined ? {} : { readSecret: e.readSecret })), (await t).promptOne(n);
  } };
}
async function prepareRuntimePreflight(e) {
  let t = invocationArgv(e.adapter.argv.slice(2), e.compiled, { ...e.schema, flagSettings: e.options?.flags ?? e.schema.flagSettings }, e.schema.helpConfig?.outputFlags, true), { configPath: n, filteredArgv: r, skipDiscovery: i, error: a } = e.schema.configSettings === undefined ? { configPath: undefined, filteredArgv: t, skipDiscovery: undefined, error: undefined } : extractConfigFlag(t, e.schema.configSettings.noConfigFlag), o = readRootOutputFlags(r, e.schema.builtins), s = resolveRootJsonMode(o, e.options?.jsonMode);
  if (a !== undefined)
    return { kind: `startup-error`, error: a, jsonMode: s };
  let c = resolveRootVerbosity(o, e.options?.verbosity) ?? `normal`, l = isCompletionsInvocation(e.schema, e.compiled, r), u = await applyPackageJsonDiscovery(e.schema, e.adapter, e.inheritedName, l), d = runtimeReservedFlagCollision(u, e.schema, e.compiled, e.options?.flags ?? e.schema.flagSettings);
  if (d !== undefined)
    return { kind: `startup-error`, error: d, jsonMode: s };
  let f = u.configSettings !== undefined && isPlannedHelp(planInvocationWithHelpOutput({ schema: { ...u, flagSettings: e.options?.flags ?? u.flagSettings }, compiled: e.compiled, argv: r, help: { binName: u.name }, output: PRECHECK_OUTPUT }, u.helpConfig?.outputFlags).plan, u.builtins), p = i || f ? e.options?.config : await loadRuntimeConfig(u, e.adapter, n, l, e.options?.config);
  if (p instanceof CLIError)
    return { kind: `startup-error`, error: p, jsonMode: s };
  let m = e.options?.prompter === undefined && e.options?.answers === undefined && e.adapter.stdinIsTTY ? createLazyTerminalPrompter(e.adapter) : undefined, h = e.options?.stdinData === undefined && e.compiled.plugins.some(({ hooks: e }) => e.transformArgv !== undefined), g = !h && e.options?.stdinData === undefined && invocationNeedsStdin(u, e.compiled, r) ? await e.adapter.readStdin() : e.options?.stdinData;
  return { kind: `ready`, schema: u, filteredArgv: r, inputs: { env: e.options?.env ?? e.adapter.env, isTTY: e.options?.isTTY ?? e.adapter.isTTY, jsonMode: s, verbosity: c, stat: e.options?.stat ?? e.adapter.stat, mkdir: e.options?.mkdir ?? e.adapter.mkdir, ...g === undefined ? {} : { stdinData: g }, ...h ? { readStdin: () => e.adapter.readStdin() } : {}, ...e.options?.prompter === undefined ? m === undefined ? {} : { prompter: m } : { prompter: e.options.prompter }, ...p === undefined ? {} : { config: p } } };
}
function commandReservesCompletionsFlag(e) {
  for (let [t, n] of Object.entries(e.flags))
    if (acceptsArgv(n) && (t === COMPLETIONS_FLAG_NAME || getFlagAliasNames(n, { kind: `long`, includeHidden: true }).includes(COMPLETIONS_FLAG_NAME) || getFlagNegatedName(t, n) === COMPLETIONS_FLAG_NAME))
      return true;
  return e.commands.some(commandReservesCompletionsFlag);
}
function assertNoCompletionsFlagCollision(e) {
  if (commandReservesCompletionsFlag(e))
    throw new CLIError(`Command '${e.name}' defines a '--${COMPLETIONS_FLAG_NAME}' flag, which is reserved by .completions({ as: 'flag' })`, { code: `RESERVED_FLAG`, suggest: `Rename the flag, or register completions as a subcommand with .completions() instead of { as: 'flag' }` });
}
function assertNoTopLevelRouteConflict(e, t, n) {
  if (commandRoutes(t).includes(`__complete`))
    throw new CLIError(`Command route '__complete' is reserved for value completion`, { code: `INVALID_SCHEMA` });
  let r = /* @__PURE__ */ new Map, i = n === undefined ? e : [...e, n];
  for (let e of i)
    for (let t of commandRoutes(e))
      assertNoSiblingRouteConflict(`root`, r, t, e.name);
  for (let e of commandRoutes(t)) {
    let n = r.get(e);
    if (n !== undefined)
      throw new CLIError(`Command route '${e}' is already registered by '${n}'`, { code: `DUPLICATE_COMMAND`, suggest: n === t.name ? `Ensure command '${t.name}' does not reuse route '${e}'` : `Rename '${t.name}' or remove route '${e}' from '${n}'` });
    r.set(e, t.name);
  }
}
function compiledStateOf(e) {
  let t = compiledStates.get(e);
  if (t === undefined)
    throw new CLIError(`CLI builder carries no compiled command graph`, { code: `INVALID_BUILDER_STATE`, suggest: `Create CLI builders with cli()` });
  return t;
}
function rebuild(e, t) {
  return CLIBuilder._from(t, compiledStateOf(e));
}
function completionGeneratorOptions(e) {
  if (e !== undefined)
    return { ...e.functionPrefix === undefined ? {} : { functionPrefix: e.functionPrefix }, ...e.rootMode === undefined ? {} : { rootMode: e.rootMode } };
}
function isConfigLoaderList(e) {
  return Array.isArray(e);
}
function sealCLISchema(e) {
  return e;
}
function buildCLISchema(e) {
  let t = e.configSettings;
  return sealCLISchema({ name: e.name, inheritName: e.inheritName ?? false, version: e.version, versionAlias: e.versionAlias, description: e.description, commands: (e.commands ?? []).map((e) => createCommandSchema(e)), defaultCommand: e.defaultCommand === undefined ? undefined : createCommandSchema(e.defaultCommand), defaultCommandRouted: e.defaultCommandRouted ?? false, configSettings: t === undefined ? undefined : { appName: t.appName, loaders: t.loaders, ...t.noConfigFlag === true ? { noConfigFlag: true } : {} }, packageJsonSettings: e.packageJsonSettings, helpLinks: e.helpLinks, hasBuiltInCompletions: e.hasBuiltInCompletions ?? false, completionsFlag: e.completionsFlag, helpConfig: e.helpConfig, flagSettings: e.flagSettings, builtins: normalizeBuiltins(e.builtins), envPrefix: e.envPrefix === undefined ? undefined : normalizeEnvPrefix(e.envPrefix) });
}
function createCLISchema(e) {
  if (e.name === ``)
    throw new CLIError(`CLI schema requires a non-empty name`, { code: `INVALID_SCHEMA`, details: { name: e.name }, suggest: `Pass a program name such as { name: "mycli" }` });
  let t = buildCLISchema(e), n = [];
  for (let e of t.commands)
    assertNoTopLevelRouteConflict(n, e), n.push(e);
  let r = e.defaultCommand !== undefined && e.commands?.includes(e.defaultCommand) === true;
  t.defaultCommand !== undefined && !r && assertNoTopLevelRouteConflict(n, t.defaultCommand);
  let i = [t.defaultCommand, ...t.commands];
  if (assertNoReservedFlagCollisions(t.version, i, t.builtins, t.configSettings?.noConfigFlag, t.flagSettings, t.versionAlias), t.completionsFlag !== undefined)
    for (let e of i)
      e !== undefined && assertNoCompletionsFlagCollision(e);
  return t;
}
function hyperlinksOption(e) {
  return e === undefined ? {} : { hyperlinks: e };
}
function resolveEffectiveHyperlinkOverride(e, t, n, r) {
  return e?.hyperlinks ?? t?.hyperlinks ?? resolveHyperlinkOverride(n, r);
}
function buildCommandRunOptions(e, t, n) {
  return { help: t, ...n === undefined ? {} : { meta: n }, ...e?.plugins === undefined ? {} : { plugins: e.plugins }, ...e?.builtins === undefined ? {} : { builtins: e.builtins }, ...e?.env === undefined ? {} : { env: e.env }, ...e?.config === undefined ? {} : { config: e.config }, ...e?.stdinData === undefined ? {} : { stdinData: e.stdinData }, ...e?.readStdin === undefined ? {} : { readStdin: e.readStdin }, ...e?.prompter === undefined ? {} : { prompter: e.prompter }, ...e?.answers === undefined ? {} : { answers: e.answers }, ...e?.stat === undefined ? {} : { stat: e.stat }, ...e?.mkdir === undefined ? {} : { mkdir: e.mkdir }, ...e?.pathChecks === undefined ? {} : { pathChecks: e.pathChecks }, ...e?.envPrefix === undefined ? {} : { envPrefix: e.envPrefix }, ...e?.verbosity === undefined ? {} : { verbosity: e.verbosity }, ...e?.jsonMode === undefined ? {} : { jsonMode: e.jsonMode }, ...e?.isTTY === undefined ? {} : { isTTY: e.isTTY }, ...e?.color === undefined ? {} : { color: e.color }, ...e?.out === undefined ? {} : { out: e.out }, ...e?.captured === undefined ? {} : { captured: e.captured }, ...e?.flags === undefined ? {} : { flags: e.flags } };
}
async function executeCLI(e, t, n) {
  if (t[0] === `__complete`) {
    let r = await (await loadDynamicCompletion())(n?.flags === undefined ? e.schema : { ...e.schema, flagSettings: n.flags }, compiledStateOf(e), t.slice(1), n?.env ?? {}), i = n?.captured ?? { stdout: [], stderr: [], activity: [] };
    for (let e of r.candidates)
      n?.out === undefined ? i.stdout.push(`${e}
`) : n.out.log(e);
    return buildRunResult({ exitCode: r.exitCode, error: undefined }, i);
  }
  let { planned: r, out: i, captured: a, jsonMode: o, envPrefix: s, helpOptions: c, renderHelpOptions: l, commandRequest: u } = prepareCLI(e, t, n);
  switch (r.kind) {
    case `root-version`:
      return i.log(r.version), buildRunResult({ exitCode: 0, error: undefined }, a);
    case `root-completions`: {
      let t = r.shell ?? detectShell(n?.env ?? {});
      if (t === undefined) {
        let e = missingShellError(c.binName);
        return o ? i.json({ error: e.toJSON() }) : (i.error(e.message), i.error(`Suggestion: ${e.suggest}`)), buildRunResult({ exitCode: e.exitCode, error: e }, a);
      }
      let s = c.binName === undefined || c.binName === e.schema.name ? e.schema : { ...e.schema, name: c.binName }, l = (await loadCompletion())(s, t, r.options);
      return o ? i.json({ shell: t, script: l }) : i.log(l), buildRunResult({ exitCode: 0, error: undefined }, a);
    }
    case `root-help`:
      if (o) {
        let { generateSchema: t } = await loadJsonSchema();
        i.json(t(e.schema, { envPrefix: s, groupOrder: r.help.groupOrder }, { name: r.help.binName ?? e.schema.name, version: r.help.version ?? e.schema.version }));
      } else {
        let t = formatRootHelp(resolveHelpLinksSchema(e.schema), l(r.help));
        i.log(t);
      }
      return buildRunResult({ exitCode: 0, error: undefined }, a);
    case `dispatch-error`:
      return o ? i.json({ error: r.error.toJSON() }) : (i.error(r.error.message), r.error.suggest !== undefined && r.error.code !== `NO_ACTION` && i.error(`Suggestion: ${r.error.suggest}`)), buildRunResult({ exitCode: r.error.exitCode, error: r.error }, a);
    case `needs-subcommand`:
      if (o) {
        let { generateCommandSchema: e } = await loadJsonSchema();
        i.json(e(r.command.schema, { envPrefix: s, groupOrder: r.help.groupOrder }, { name: r.help.binName ?? r.command.schema.name, version: r.help.version }));
      } else {
        let e = formatHelp(r.command.schema, l(r.help, true));
        i.log(e);
      }
      return buildRunResult({ exitCode: 0, error: undefined }, a);
    case `match`:
      return buildRunResult(await executeCommand(u(r.plan)), a);
  }
}
function prepareCLI(e, t, n) {
  let r = compiledStateOf(e), i = n?.flags ?? e.schema.flagSettings, a = n?.flags === undefined ? e.schema : { ...e.schema, flagSettings: i }, o = e.schema.helpConfig, s = invocationArgv(t, r, a, o?.outputFlags), c = readRootOutputFlags(s, e.schema.builtins), l = resolveRootJsonMode(c, n?.jsonMode), u = resolveRootVerbosity(c, n?.verbosity), d = resolveEffectiveHyperlinkOverride(n?.help, e.schema.helpConfig, n?.env ?? {}, s), f = { color: resolveExecutionColor({ ...n, jsonMode: l }), ...u === undefined ? {} : { verbosity: u }, ...l ? { jsonMode: l } : {}, ...n?.isTTY === undefined ? {} : { isTTY: n.isTTY }, ...n?.terminalSize === undefined ? {} : { terminalSize: n.terminalSize }, ...hyperlinksOption(d) }, p, m;
  n?.out === undefined ? [p, m] = createCaptureOutput(Object.keys(f).length > 0 ? f : undefined) : (p = n.out, m = n.captured ?? { stdout: [], stderr: [], activity: [] }), clearRequestedExitCode(p);
  let h = n?.help?.version ?? e.schema.version, g = n?.envPrefix ?? e.schema.envPrefix, _ = n?.help?.width ?? e.schema.helpConfig?.width ?? p.terminalSize?.columns, v = { ...e.schema.helpConfig, ...n?.help, ..._ === undefined ? {} : { width: _ }, ...g === undefined ? {} : { envPrefix: g }, ...i?.caseParity === undefined ? {} : { caseParity: i.caseParity }, binName: n?.help?.binName ?? e.schema.name, hyperlinks: p.isHyperlinkSupported, colors: n?.help?.colors ?? p.color, ...h === undefined ? {} : { version: h } }, y = { ...n, ...g === undefined ? {} : { envPrefix: g }, plugins: r.plugins, builtins: e.schema.builtins, ...l ? { jsonMode: l } : {}, ...u === undefined ? {} : { verbosity: u }, ...i === undefined ? {} : { flags: i } }, b = { jsonMode: l, isTTY: p.isTTY, verbosity: u ?? `normal` }, { plan: x, helpOutput: S } = planInvocationWithHelpOutput({ schema: a, compiled: r, argv: s, help: v, output: b }, o?.outputFlags), C = (t, r = false) => {
    let i = S?.color, a = S?.hyperlinks, c = a === `auto` ? resolveEffectiveHyperlinkOverride(n?.help, o, n?.env ?? {}, S?.fallbackArgv ?? s) ?? p.isTTY : a === undefined ? t.hyperlinks === true : a === `always`;
    return { ...t, ...i === `always` || i === `never` ? { colors: O(i === `always`) } : {}, hyperlinks: c, ...r && o?.commandHeader === true ? { programHeader: resolveHelpLinksSchema(e.schema) } : {} };
  };
  return { planned: x, out: p, captured: m, jsonMode: l, envPrefix: g, helpOptions: v, renderHelpOptions: C, commandRequest: (t) => {
    completionCommands.has(t.command.schema) && completionSchemas.set(t.meta, e.schema);
    let n = t.help ?? v, r = buildCommandRunOptions(y, !l && !p.jsonMode && isPlannedHelp({ kind: `match`, plan: t }, a.builtins) ? C(n, true) : n, t.meta);
    return { command: { handler: t.command.handler, steps: t.command.steps }, argv: t.argv, out: p, schema: t.mergedSchema, meta: t.meta, options: r };
  } };
}
function missingShellError(e) {
  return new CLIError(`Could not detect shell`, { code: `MISSING_VALUE`, suggest: `Pass one explicitly, e.g. '${e} --completions zsh'` });
}
function basename(e) {
  let t = stripTrailing(e, [47, 92]);
  if (t.length === 0)
    return;
  let n = Math.max(t.lastIndexOf(`/`), t.lastIndexOf(`\\`)), r = n >= 0 ? t.slice(n + 1) : t;
  return r.length > 0 ? r : undefined;
}
function isRuntimeBinaryName(e) {
  let t = e.toLowerCase().replace(/\.exe$/i, ``);
  return RUNTIME_BINARIES.has(t);
}
function inferInvocationName(e) {
  let t = e[0], n = e[1], r = t === undefined ? undefined : basename(t);
  if (r !== undefined && isRuntimeBinaryName(r)) {
    if (r === `bun` && n === `run`) {
      let t = e[2];
      return t === undefined || t.startsWith(`-`) ? undefined : basename(t);
    }
    return r === `deno` && n === `run` || n === undefined || n.startsWith(`-`) ? undefined : basename(n);
  }
  return t === undefined ? undefined : basename(t);
}
function toUrlString(e) {
  if (e !== undefined)
    return e instanceof URL ? e.href : e;
}
function resolveHelpLinksSchema(e) {
  return e.helpLinks === undefined ? e : { ...e, helpLinks: deriveHelpLinks(e.helpLinks, e.packageJsonSettings?.data, e.version) };
}
function normalizeInferName(e) {
  return e === undefined || e === false ? { inferName: false, stripScope: true } : e === true ? { inferName: true, stripScope: true } : { inferName: true, stripScope: e.scope !== `keep` };
}
function buildManifestSchema(e, t, n) {
  if (isPackageJsonData(t))
    return { ...e, ...e.version === undefined && t.version !== undefined ? { version: t.version } : {}, ...e.description === undefined && t.description !== undefined ? { description: t.description } : {}, packageJsonSettings: { inferName: false, stripScope: true, from: undefined, files: n, data: t } };
  let { inferName: r, stripScope: i } = normalizeInferName(t?.inferName), a = t?.files ?? n;
  return { ...e, packageJsonSettings: { inferName: r, stripScope: i, from: normalizeFromSetting(t?.from), files: a, data: undefined } };
}
function normalizeFromSetting(e) {
  if (e === undefined)
    return;
  let t = typeof e == `object` && !(e instanceof URL) ? e.url : e;
  if (t instanceof URL) {
    if (t.protocol !== `file:`)
      return t.href;
  } else if (!t.startsWith(`file:`))
    return t;
  let n = decodeURIComponent(new URL(t).pathname);
  return /^\/[A-Za-z]:/.test(n) ? n.slice(1).replace(/\//g, `\\`) : n;
}
function isPackageJsonData(e) {
  return typeof e != `object` || !e || Array.isArray(e) ? false : (`name` in e) || (`version` in e) || (`description` in e) || (`bin` in e) || (`homepage` in e) || (`repository` in e);
}
function cli(e, t) {
  let n = typeof e == `string` ? { name: e, ...t } : e, r = n.name ?? `cli`, i = n.inherit ?? false;
  return CLIBuilder._from(createCLISchema({ name: r, inheritName: i, flagSettings: n.flags }), { commands: [], defaultCommand: undefined, plugins: [] });
}
var emptyMetadata, PRECHECK_OUTPUT, COMPLETIONS_FLAG_NAME = `completions`, compiledStates, completionCommands, completionSchemas, CLIBuilder = class e {
  schema;
  constructor(e) {
    this.schema = e;
  }
  static _from(t, n) {
    let r = new e(t);
    return compiledStates.set(r, n), r;
  }
  version(e, t) {
    let n = t?.alias;
    return assertNoReservedFlagCollisions(e, [this.schema.defaultCommand, ...this.schema.commands], this.schema.builtins, false, undefined, n), rebuild(this, { ...this.schema, version: e, versionAlias: n });
  }
  envPrefix(e) {
    return rebuild(this, { ...this.schema, envPrefix: e === undefined ? deriveEnvPrefix(this.schema.name) : normalizeEnvPrefix(e) });
  }
  builtins(e) {
    let t = { ...e.help === undefined ? {} : { help: e.help }, ...e.json === undefined ? {} : { json: e.json }, ...e.quiet === undefined ? {} : { quiet: e.quiet } }, n = normalizeBuiltins({ ...this.schema.builtins, ...t });
    return assertNoReservedFlagCollisions(this.schema.version, [this.schema.defaultCommand, ...this.schema.commands], n, false, undefined, this.schema.versionAlias), rebuild(this, sealCLISchema({ ...this.schema, builtins: n }));
  }
  description(e) {
    return rebuild(this, { ...this.schema, description: e });
  }
  links(e) {
    return rebuild(this, { ...this.schema, helpLinks: { name: toUrlString(e?.name), version: toUrlString(e?.version) } });
  }
  help(e) {
    return rebuild(this, { ...this.schema, helpConfig: { ...this.schema.helpConfig, ...e } });
  }
  config(e, t = {}) {
    let n = isConfigLoaderList(t) ? { loaders: t } : t;
    return n.noConfigFlag === true && assertNoReservedFlagCollisions(this.schema.version, [this.schema.defaultCommand, ...this.schema.commands], this.schema.builtins, true, this.schema.flagSettings, this.schema.versionAlias), rebuild(this, sealCLISchema({ ...this.schema, configSettings: { appName: e, loaders: n.loaders, ...n.noConfigFlag === true ? { noConfigFlag: true } : {} } }));
  }
  configLoader(e) {
    if (this.schema.configSettings === undefined)
      throw new CLIError(`.configLoader() requires .config() to be called first`, { code: `INVALID_BUILDER_STATE`, suggest: `Call .config(appName) before .configLoader()` });
    let t = this.schema.configSettings.loaders ?? [];
    return rebuild(this, sealCLISchema({ ...this.schema, configSettings: { ...this.schema.configSettings, loaders: [...t, e] } }));
  }
  manifest(e) {
    let t = buildManifestSchema(this.schema, e, DEFAULT_MANIFEST_FILES2);
    return assertNoReservedFlagCollisions(t.version, [t.defaultCommand, ...t.commands], t.builtins, false, undefined, t.versionAlias), rebuild(this, t);
  }
  command(t) {
    assertNoTopLevelRouteConflict(this.schema.commands, t.schema, this.schema.defaultCommand), assertNoReservedFlagCollisions(this.schema.version, [t.schema], this.schema.builtins, this.schema.configSettings?.noConfigFlag, this.schema.flagSettings, this.schema.versionAlias), this.schema.completionsFlag !== undefined && assertNoCompletionsFlagCollision(t.schema);
    let n = compiledStateOf(this);
    return e._from({ ...this.schema, commands: [...this.schema.commands, t.schema] }, { ...n, commands: [...n.commands, compileCommand(t)] });
  }
  default(t, n) {
    if (this.schema.defaultCommand !== undefined)
      throw new CLIError(`Only one default command is allowed`, { code: `DUPLICATE_DEFAULT`, suggest: `Call .default() only once when building the CLI` });
    assertNoTopLevelRouteConflict(this.schema.commands, t.schema), assertNoReservedFlagCollisions(this.schema.version, [t.schema], this.schema.builtins, this.schema.configSettings?.noConfigFlag, this.schema.flagSettings, this.schema.versionAlias), this.schema.completionsFlag !== undefined && assertNoCompletionsFlagCollision(t.schema);
    let r = compiledStateOf(this);
    return e._from({ ...this.schema, defaultCommand: t.schema, defaultCommandRouted: n?.route ?? false }, { ...r, defaultCommand: compileCommand(t) });
  }
  plugin(t) {
    let n = compiledStateOf(this);
    return e._from(this.schema, { ...n, plugins: [...n.plugins, t] });
  }
  completions(e) {
    if (this.schema.hasBuiltInCompletions)
      throw new CLIError(`.completions() has already been called`, { code: `DUPLICATE_COMMAND`, suggest: `Call .completions() only once when building the CLI` });
    if (e?.as === `flag`) {
      this.schema.defaultCommand !== undefined && assertNoCompletionsFlagCollision(this.schema.defaultCommand);
      for (let e of this.schema.commands)
        assertNoCompletionsFlagCollision(e);
      return rebuild(this, { ...this.schema, hasBuiltInCompletions: true, completionsFlag: { shells: SHELLS, options: completionGeneratorOptions(e) } });
    }
    let t = completionGeneratorOptions(e), n = command(`completions`).alias(`completion`).description(`Generate shell completion script`).arg(`shell`, arg.custom((e) => {
      let t = normalizeShell(e);
      if (t === undefined)
        throw Error(`Unknown shell '${e}'. Valid shells: ${SHELLS.join(`, `)}`);
      return t;
    }).env(`SHELL`, { absolute: true }).describe(`Target shell (${SHELLS.join(`, `)})`)).action(async ({ args: e, meta: n, out: r }) => {
      let i = completionSchemas.get(n);
      if (i === undefined)
        throw new CLIError(`Missing completion schema`, { code: `INVALID_BUILDER_STATE` });
      let a = { ...i, name: n.bin, commands: i.commands.filter((e) => !completionCommands.has(e)) }, o = (await loadCompletion())(a, e.shell, t);
      r.jsonMode ? r.json({ shell: e.shell, script: o }) : r.log(o);
    });
    completionCommands.add(n.schema);
    let r = this.command(n);
    return rebuild(r, { ...r.schema, hasBuiltInCompletions: true });
  }
  async execute(e, t) {
    return executeCLI(this, e, t);
  }
  async inspect(e, t) {
    if (e[0] === `__complete`)
      return { kind: `dynamic-completion`, argv: e.slice(1) };
    let { planned: n, captured: r, commandRequest: i, helpOptions: a } = prepareCLI(this, e, t);
    switch (n.kind) {
      case `root-version`:
      case `dispatch-error`:
        return n;
      case `root-help`:
        return { kind: `root-help`, schema: this.schema, mode: n.help.showAdvanced ? `all` : `short` };
      case `needs-subcommand`:
        return { kind: `command-help`, schema: n.command.schema, path: n.commandPath.map((e) => e.name), mode: n.help.showAdvanced ? `all` : `short` };
      case `root-completions`: {
        let e = n.shell ?? detectShell(t?.env ?? {});
        return e === undefined ? { kind: `dispatch-error`, error: missingShellError(a.binName) } : { kind: `root-completions`, shell: e };
      }
      case `match`:
        return inspectCommand(i(n.plan), r, n.plan.commandPath.map((e) => e.name));
    }
  }
  async run(e) {
    let t = e?.adapter ?? createAdapter();
    if (t.argv[2] === `__complete`) {
      let n = await (await loadDynamicCompletion())(e?.flags === undefined ? this.schema : { ...this.schema, flagSettings: e.flags }, compiledStateOf(this), t.argv.slice(3), e?.env ?? t.env);
      for (let e of n.candidates)
        t.stdout(`${e}
`);
      return exitAfterFlush(t, n.exitCode);
    }
    let n = this.schema.inheritName ? inferInvocationName(t.argv) : undefined, r = compiledStateOf(this), i = await prepareRuntimePreflight({ schema: this.schema, compiled: r, adapter: t, options: e, inheritedName: n });
    if (i.kind === `startup-error`)
      return i.jsonMode ? t.stdout(`${JSON.stringify({ error: i.error.toJSON() })}
`) : (t.stderr(`Error: ${i.error.message}
`), i.error.suggest !== undefined && t.stderr(`Suggestion: ${i.error.suggest}
`)), exitAfterFlush(t, i.error.exitCode);
    let a = i.schema === this.schema ? this : rebuild(this, sealCLISchema({ ...this.schema, ...i.schema })), o = e?.terminalSize ?? t.getTerminalSize(), s = resolveEffectiveHyperlinkOverride(e?.help, a.schema.helpConfig, t.env, i.filteredArgv), c = { ...e, ...i.inputs, out: createOutput({ stdout: t.stdout, stderr: t.stderr, ...o === undefined ? {} : { terminalSize: o }, getTerminalSize: () => t.getTerminalSize(), jsonMode: i.inputs.jsonMode, isTTY: i.inputs.isTTY, color: resolveExecutionColor({ ...e, ...i.inputs }), ...i.inputs.verbosity === `normal` ? {} : { verbosity: i.inputs.verbosity }, ...hyperlinksOption(s) }) }, l = await executeCLI(a, i.filteredArgv, c);
    for (let e of l.stdout)
      t.stdout(e);
    for (let e of l.stderr)
      t.stderr(e);
    return exitAfterFlush(t, l.exitCode);
  }
}, RUNTIME_BINARIES, DEFAULT_MANIFEST_FILES2;
var init_execution_D2qpoOK2 = __esm(() => {
  init_core_PEuS1fUp();
  init_dist();
  init_feature_loaders();
  emptyMetadata = Object.freeze({ __proto__: null });
  PRECHECK_OUTPUT = { jsonMode: false, isTTY: false, verbosity: `normal` };
  compiledStates = /* @__PURE__ */ new WeakMap;
  completionCommands = /* @__PURE__ */ new WeakSet;
  completionSchemas = /* @__PURE__ */ new WeakMap;
  RUNTIME_BINARIES = /* @__PURE__ */ new Set([`bun`, `deno`, `node`, `tsx`]);
  DEFAULT_MANIFEST_FILES2 = [`package.json`];
});

init_execution_D2qpoOK2();
init_core_PEuS1fUp();

var pipeArguments = (self, args) => {
  let ret = self;
  for (let i = 0;i < args.length; i++)
    ret = args[i](ret);
  return ret;
};
var Prototype = {
  pipe() {
    return pipeArguments(this, arguments);
  }
};
var Class = /* @__PURE__ */ function() {
  function PipeableBase() {}
  PipeableBase.prototype = Prototype;
  return PipeableBase;
}();

var dual = function(arity, body) {
  switch (arity) {
    case 0:
    case 1:
      throw new RangeError(`Invalid arity ${arity}`);
    case 2:
      return function(a, b) {
        if (arguments.length >= 2) {
          return body(a, b);
        }
        return function(self) {
          return body(self, a);
        };
      };
    case 3:
      return function(a, b, c) {
        if (arguments.length >= 3) {
          return body(a, b, c);
        }
        return function(self) {
          return body(self, a, b);
        };
      };
  }
  return function() {
    if (typeof arity === "function" ? arity(arguments) : arguments.length >= arity) {
      return body.apply(this, arguments);
    }
    const args = Array.prototype.slice.call(arguments);
    return (self) => body(self, ...args);
  };
};
var identity = (a) => a;
var constant = (value) => () => value;
var constTrue = /* @__PURE__ */ constant(true);
var constFalse = /* @__PURE__ */ constant(false);
var constUndefined = /* @__PURE__ */ constant(undefined);
var constVoid = constUndefined;
function memoize(f) {
  const cache = new WeakMap;
  return (a) => {
    const cached = cache.get(a);
    if (cached !== undefined)
      return cached;
    const result = f(a);
    cache.set(a, result);
    return result;
  };
}
function memoizeIdempotent(f) {
  const cache = new WeakMap;
  return (a) => {
    const cached = cache.get(a);
    if (cached !== undefined)
      return cached;
    const result = f(a);
    cache.set(a, result);
    if (result !== a) {
      cache.set(result, result);
    }
    return result;
  };
}

var errorSiteKeys = ["line", "column", "sourceURL", "originalLine", "originalColumn"];
var ownKeys = (obj) => {
  const names = Object.getOwnPropertyNames(obj);
  const syms = Object.getOwnPropertySymbols(obj);
  return syms.length > 0 ? [...names, ...syms] : names;
};
var getAllObjectKeys = (obj) => {
  const own = ownKeys(obj);
  const proto = Object.getPrototypeOf(obj);
  if (proto === Object.prototype || proto === null)
    return own;
  const keys = new Set(own);
  if (obj instanceof Error) {
    keys.delete("stack");
    for (const key of errorSiteKeys) {
      if (!Object.prototype.propertyIsEnumerable.call(obj, key))
        keys.delete(key);
    }
  }
  let current = proto;
  while (current !== null && current !== Object.prototype) {
    for (const key of ownKeys(current))
      keys.add(key);
    current = Object.getPrototypeOf(current);
  }
  if (typeof obj.constructor === "function" && proto === obj.constructor.prototype) {
    keys.delete("constructor");
  }
  return keys;
};
var byReferenceInstances = /* @__PURE__ */ new WeakSet;
var isDomReference = (u) => {
  for (let p = Object.getPrototypeOf(u);p !== null; p = Object.getPrototypeOf(p)) {
    if (Object.hasOwn(p, "DOCUMENT_NODE") && Object.hasOwn(p, "nodeType") || Object.getOwnPropertyDescriptor(p, Symbol.toStringTag)?.value === "AbstractRange" || Object.hasOwn(p, "compareBoundaryPoints") && Object.hasOwn(p, "startOffset"))
      return true;
  }
  return false;
};
var objectKind = (u) => Array.isArray(u) ? 5 : ArrayBuffer.isView(u) ? u instanceof DataView ? 7 : 6 : Object.getPrototypeOf(u) === Object.prototype ? 0 : u instanceof Date ? 1 : u instanceof RegExp ? 2 : u instanceof Map ? 3 : u instanceof Set ? 4 : u instanceof ArrayBuffer ? 8 : typeof SharedArrayBuffer !== "undefined" && u instanceof SharedArrayBuffer ? 9 : 0;
var toBytes = (u, kind) => {
  try {
    return kind === 7 ? new Uint8Array(u.buffer, u.byteOffset, u.byteLength) : new Uint8Array(u);
  } catch {
    return;
  }
};
var backEdges = 0;
var addBackEdge = () => {
  backEdges++;
};
var hashCache = /* @__PURE__ */ new WeakMap;
var mix = (h) => {
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  return h ^ h >>> 16;
};
var combine = (self, b) => mix(Math.imul(self, 2654435761) + Math.imul(b, 2246822507));

var hasProperty = (self, property) => (typeof self === "object" && self !== null || typeof self === "function") && (property in self);

var symbol = "~effect/Hash";
var hash = (self) => {
  switch (typeof self) {
    case "number":
      return number(self);
    case "bigint":
      return string(self.toString(10));
    case "string":
      return string(self);
    case "function":
    case "object": {
      if (self === null) {
        break;
      }
      const kind = objectKind(self);
      if (kind === 1) {
        if (Number.isNaN(self.getTime())) {
          return string("Invalid Date");
        }
        return string(self.toISOString());
      } else if (kind === 2) {
        return string(self.toString());
      } else {
        if (byReferenceInstances.has(self)) {
          return random(self);
        }
        const cached = hashCache.get(self);
        if (cached !== undefined) {
          return cached;
        }
        if (visitedObjects.has(self)) {
          addBackEdge();
          return string("[Circular]");
        }
        visitedObjects.add(self);
        const seen = backEdges;
        let h;
        try {
          if (isHash(self)) {
            h = self[symbol]();
          } else if (typeof self === "function") {
            h = random(self);
          } else if (kind >= 7) {
            const bytes = toBytes(self, kind);
            h = bytes === undefined ? random(self) : hashIndexed(bytes);
          } else if (kind >= 5) {
            h = hashIndexed(self);
          } else if (kind === 3) {
            h = hashUnordered(mapSeed, self, hashMapEntry);
          } else if (kind === 4) {
            h = hashUnordered(setSeed, self, hashSetElement);
          } else {
            h = isDomReference(self) ? random(self) : structure(self);
          }
        } finally {
          visitedObjects.delete(self);
        }
        if (seen === backEdges) {
          hashCache.set(self, h);
        }
        return h;
      }
    }
  }
  return optimize(mix(string(String(self))));
};
var random = (self) => {
  let h = randomHashCache.get(self);
  if (h === undefined) {
    randomHashCache.set(self, h = optimize(Math.random() * 4294967296 | 0));
  }
  return h;
};
var combine2 = /* @__PURE__ */ dual(2, combine);
var optimize = (n) => n & 3221225471 | n >>> 1 & 1073741824;
var isHash = (u) => hasProperty(u, symbol) && typeof u[symbol] === "function";
var float64 = /* @__PURE__ */ new DataView(/* @__PURE__ */ new ArrayBuffer(8));
var number = (n) => {
  const h = n | 0;
  if (h === n) {
    return optimize(h);
  }
  float64.setFloat64(0, n !== n ? NaN : n);
  return optimize(combine(float64.getInt32(0), float64.getInt32(4)));
};
var string = (str) => {
  let h = 5381, i = str.length;
  while (i) {
    h = h * 33 ^ str.charCodeAt(--i);
  }
  return optimize(h);
};
var structureKeys = (o, keys) => hashUnordered(12289, keys, (key) => combine(hash(key), hash(o[key])));
var structure = (o) => structureKeys(o, getAllObjectKeys(o));
var hashUnordered = (seed, iter, f) => {
  let h = seed;
  for (const element of iter) {
    h ^= f(element);
  }
  return optimize(h);
};
var array = (arr) => {
  let h = 6151;
  for (const element of arr) {
    h = combine(h, hash(element));
  }
  return optimize(h);
};
var hashIndexed = (arr) => {
  let h = 6151;
  for (let i = 0;i < arr.length; i++) {
    h = combine(h, hash(arr[i]));
  }
  return optimize(h);
};
var mapSeed = /* @__PURE__ */ string("Map");
var setSeed = /* @__PURE__ */ string("Set");
var hashMapEntry = ([k, v]) => combine(hash(k), hash(v));
var hashSetElement = (element) => combine(setSeed, hash(element));
var randomHashCache = /* @__PURE__ */ new WeakMap;
var visitedObjects = /* @__PURE__ */ new WeakSet;

var symbol2 = "~effect/Equal";
function equals() {
  if (arguments.length === 1) {
    return (self) => compareBoth(self, arguments[0]);
  }
  return compareBoth(arguments[0], arguments[1]);
}
function compareBoth(self, that) {
  if (self == null || that == null)
    return self === that;
  const selfType = typeof self;
  if (selfType !== "object" && selfType !== "function") {
    return self === that || self !== self && that !== that;
  }
  if (self === that) {
    if (pathLeft.length > 0 && !hashCache.has(self))
      hash(self);
    return true;
  }
  if (selfType !== typeof that || byReferenceInstances.has(self) || byReferenceInstances.has(that)) {
    return false;
  }
  return compareObjects(self, that);
}
function compareObjects(self, that) {
  const depth = pathLeft.length;
  const prev = seen.get(self);
  if (prev === that)
    return true;
  let known;
  if (!depth || prev !== undefined) {
    known = results.get(self);
    const cached = known?.get(that);
    if (cached !== undefined)
      return cached;
  }
  let revisited = false;
  for (let i = depth;i-- > 0; ) {
    const sameLeft = pathLeft[i] === self;
    if (sameLeft || pathRight[i] === that) {
      addBackEdge();
      if (sameLeft && pathRight[i] === that)
        return true;
      revisited = true;
    }
  }
  if (revisited && hash(self) !== hash(that))
    return false;
  const seenBack = backEdges;
  pathLeft.push(self);
  pathRight.push(that);
  let result;
  try {
    result = compareStructure(self, that);
  } finally {
    pathLeft.pop();
    pathRight.pop();
    if (!depth)
      seen.clear();
  }
  if (seenBack !== backEdges)
    return result && hash(self) === hash(that);
  if (depth && prev === undefined) {
    if (result)
      seen.set(self, that);
  } else {
    if (!known)
      results.set(self, known = new WeakMap);
    known.set(that, result);
  }
  return result;
}
var pathLeft = [];
var pathRight = [];
var seen = /* @__PURE__ */ new Map;
var results = /* @__PURE__ */ new WeakMap;
function compareStructure(self, that) {
  const selfHash = hashCache.get(self);
  if (selfHash !== undefined && selfHash !== (hashCache.get(that) ?? selfHash))
    return false;
  const kind = objectKind(self);
  if (kind === 1 || kind === 2) {
    if (objectKind(that) !== kind)
      return false;
    if (kind === 2)
      return self.toString() === that.toString();
    if (hash(self) !== hash(that))
      return false;
    const a = self.getTime();
    const b = that.getTime();
    return a === b || a !== a && b !== b;
  }
  const bothEquals = isEqual(self);
  if (bothEquals !== isEqual(that) || typeof self === "function" && !bothEquals) {
    return false;
  }
  if ((bothEquals || isHash(self) || isHash(that)) && hash(self) !== hash(that)) {
    return false;
  }
  if (bothEquals) {
    return self[symbol2](that);
  }
  if (kind !== objectKind(that)) {
    return false;
  }
  if (kind >= 7) {
    const selfBytes = toBytes(self, kind);
    const thatBytes = toBytes(that, kind);
    return selfBytes !== undefined && thatBytes !== undefined && compareTypedArrays(selfBytes, thatBytes);
  } else if (kind === 5) {
    return compareArrays(self, that);
  } else if (kind === 6) {
    return self.byteLength === that.byteLength && compareTypedArrays(self, that);
  } else if (kind === 3) {
    return self.size === that.size && compareHashed(self, that, entryHash, equalEntries);
  } else if (kind === 4) {
    return self.size === that.size && compareHashed(self, that, hash, compareBoth);
  }
  return !isDomReference(self) && !isDomReference(that) && compareRecords(self, that);
}
function compareArrays(self, that) {
  if (self.length !== that.length) {
    return false;
  }
  for (let i = 0;i < self.length; i++) {
    if (!compareBoth(self[i], that[i])) {
      return false;
    }
  }
  return true;
}
function compareTypedArrays(self, that) {
  if (self.length !== that.length) {
    return false;
  }
  for (let i = 0;i < self.length; i++) {
    if (self[i] !== that[i]) {
      return false;
    }
  }
  return true;
}
function compareRecords(self, that) {
  const selfKeys = getAllObjectKeys(self);
  const thatKeys = getAllObjectKeys(that);
  const thatIsSet = thatKeys instanceof Set;
  if ((selfKeys instanceof Set ? selfKeys.size : selfKeys.length) !== (thatIsSet ? thatKeys.size : thatKeys.length)) {
    return false;
  }
  for (const key of selfKeys) {
    if (!(thatIsSet ? thatKeys.has(key) : Object.hasOwn(that, key)) || !compareBoth(self[key], that[key])) {
      return false;
    }
  }
  return true;
}
function compareHashed(self, that, hashOf, equivalent) {
  const groups = new Map;
  let remaining = 0;
  for (const item of that) {
    const h = hashOf(item);
    const group = groups.get(h);
    if (group)
      group.push(item);
    else
      groups.set(h, [item]);
    remaining++;
  }
  outer:
    for (const item of self) {
      const group = groups.get(hashOf(item));
      if (group) {
        for (let i = 0;i < group.length; i++) {
          if (equivalent(item, group[i])) {
            group[i] = group[group.length - 1];
            group.pop();
            remaining--;
            continue outer;
          }
        }
      }
      return false;
    }
  return remaining === 0;
}
var entryHash = (entry) => hash(entry[0]);
var equalEntries = (self, that) => compareBoth(self[0], that[0]) && compareBoth(self[1], that[1]);
var isEqual = (u) => hasProperty(u, symbol2) && typeof u[symbol2] === "function";

function ownEnumerableKeys(self) {
  const keys = Object.keys(self);
  for (const key of Object.getOwnPropertySymbols(self)) {
    if (Object.prototype.propertyIsEnumerable.call(self, key)) {
      keys.push(key);
    }
  }
  return keys;
}
function assignProperty(self, key, value) {
  if (key === "__proto__") {
    Object.defineProperty(self, key, {
      value,
      writable: true,
      enumerable: true,
      configurable: true
    });
  } else {
    self[key] = value;
  }
}
function assignProperties(self, source) {
  if (!Object.hasOwn(source, "__proto__")) {
    Object.assign(self, source);
    return;
  }
  for (const key of ownEnumerableKeys(source)) {
    assignProperty(self, key, source[key]);
  }
}

function isString(input) {
  return typeof input === "string";
}
function isNumber(input) {
  return typeof input === "number";
}
function isBoolean(input) {
  return typeof input === "boolean";
}
function isSymbol(input) {
  return typeof input === "symbol";
}
function isPropertyKey(u) {
  return isString(u) || isNumber(u) || isSymbol(u);
}
function isFunction(input) {
  return typeof input === "function";
}
function isNotUndefined(input) {
  return input !== undefined;
}
function isNotNullish(input) {
  return input != null;
}
function isNever(_) {
  return false;
}
function isUnknown(_) {
  return true;
}
function isObject(input) {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}
function isObjectKeyword(input) {
  return typeof input === "object" && input !== null || isFunction(input);
}
var hasProperty2 = /* @__PURE__ */ dual(2, hasProperty);
var isTagged = /* @__PURE__ */ dual(2, (self, tag) => hasProperty2(self, "_tag") && self["_tag"] === tag);

var symbolRedactable = /* @__PURE__ */ Symbol.for("~effect/Redactable");
var isRedactable = (u) => hasProperty2(u, symbolRedactable);
function redact(u) {
  if (isRedactable(u))
    return getRedacted(u);
  return u;
}
function getRedacted(redactable) {
  return redactable[symbolRedactable](globalThis[currentFiberTypeId]?.context ?? emptyContext);
}
var currentFiberTypeId = "~effect/Fiber/currentFiber";
var emptyMap = /* @__PURE__ */ new Map;
var emptyContext = {
  "~effect/Context": {},
  base: emptyMap,
  depth: 0,
  mapUnsafe: emptyMap,
  pipe() {
    return pipeArguments(this, arguments);
  }
};

function format(input, options) {
  const space = options?.space ?? 0;
  const ancestors = new WeakSet;
  const gap = !space ? "" : typeof space === "number" ? " ".repeat(space) : space;
  const ind = (d) => gap.repeat(d);
  const wrap = (v, body) => {
    const ctor = v?.constructor;
    return ctor && ctor !== Object.prototype.constructor && ctor.name ? `${ctor.name}(${body})` : body;
  };
  const ownKeys = (o) => {
    try {
      return Reflect.ownKeys(o);
    } catch {
      return ["[ownKeys threw]"];
    }
  };
  function recur(v, d = 0) {
    try {
      return recurUnsafe(v, d);
    } catch {
      if (typeof v === "object" && v !== null || typeof v === "function")
        ancestors.delete(v);
      return "[inspection threw]";
    }
  }
  function recurUnsafe(v, d = 0) {
    if (typeof v === "string")
      return JSON.stringify(v);
    if (typeof v === "number" || v == null || typeof v === "boolean" || typeof v === "symbol")
      return String(v);
    if (typeof v === "bigint")
      return String(v) + "n";
    if (typeof v === "object" || typeof v === "function") {
      if (ancestors.has(v))
        return CIRCULAR;
      ancestors.add(v);
      let output;
      if (symbolRedactable in v) {
        output = recur(getRedacted(v), d);
      } else if (Array.isArray(v)) {
        output = !gap || v.length <= 1 ? `[${v.map((x) => recur(x, d)).join(",")}]` : `[
${ind(d + 1)}${v.map((x) => recur(x, d + 1)).join(`,
` + ind(d + 1))}
${ind(d)}]`;
      } else if (v instanceof Date) {
        output = formatDate(v);
      } else if (!options?.ignoreToString && hasProperty(v, "toString") && typeof v["toString"] === "function" && v["toString"] !== Object.prototype.toString && v["toString"] !== Array.prototype.toString) {
        const s = safeToString(v);
        output = v instanceof Error && v.cause !== undefined ? `${s} (cause: ${recur(v.cause, d)})` : s;
      } else if (Symbol.iterator in v) {
        output = `${v.constructor.name}(${recur(Array.from(v), d)})`;
      } else {
        const keys = ownKeys(v);
        if (!gap || keys.length <= 1) {
          const body = `{${keys.map((k) => `${formatPropertyKey(k)}:${recur(safeGet(v, k), d)}`).join(",")}}`;
          output = wrap(v, body);
        } else {
          const body = `{
${keys.map((k) => `${ind(d + 1)}${formatPropertyKey(k)}: ${recur(safeGet(v, k), d + 1)}`).join(`,
`)}
${ind(d)}}`;
          output = wrap(v, body);
        }
      }
      ancestors.delete(v);
      return output;
    }
    return String(v);
  }
  return recur(input, 0);
}
var CIRCULAR = "[Circular]";
function formatPropertyKey(name) {
  return typeof name === "string" ? JSON.stringify(name) : String(name);
}
function formatPath(path) {
  return path.map((key) => `[${formatPropertyKey(key)}]`).join("");
}
function formatDate(date) {
  try {
    return date.toISOString();
  } catch {
    return "Invalid Date";
  }
}
function safeToString(input) {
  try {
    const s = input.toString();
    return typeof s === "string" ? s : String(s);
  } catch {
    return "[toString threw]";
  }
}
function safeGet(input, key) {
  try {
    return input[key];
  } catch {
    return "[property access threw]";
  }
}
function formatJson(input, options) {
  const ancestors = [];
  let sources;
  return JSON.stringify(input, function(key, value) {
    const original = Object.getOwnPropertyDescriptor(sources?.get(this) ?? this, key)?.value;
    const redacted = hasProperty(original, symbolRedactable) ? redact(original) : redact(value);
    if (typeof redacted === "bigint") {
      return format(redacted);
    }
    if (typeof redacted !== "object" || redacted === null) {
      return redacted;
    }
    const current = redacted instanceof Error && !hasProperty(redacted, "toJSON") ? {
      ...redacted,
      name: redacted.name,
      message: redacted.message
    } : redacted;
    while (ancestors.length > 0 && ancestors[ancestors.length - 1] !== this) {
      ancestors.pop();
    }
    if (ancestors.includes(redacted)) {
      return;
    }
    ancestors.push(redacted);
    if (current !== redacted) {
      ancestors.push(current);
    }
    if (!hasGetter(current) || isJsonPrimitiveWrapper(current)) {
      return current;
    }
    const view = redactingView(current);
    (sources ??= new WeakMap).set(view, current);
    ancestors.push(view);
    return view;
  }, options?.space) ?? "null";
}
var lookupGetter = Object.prototype.__lookupGetter__;
function hasGetter(object) {
  const keys = Object.getOwnPropertyNames(object);
  for (let i = 0;i < keys.length; i++) {
    const getter = lookupGetter !== undefined ? lookupGetter.call(object, keys[i]) : Object.getOwnPropertyDescriptor(object, keys[i])?.get;
    if (getter !== undefined) {
      return true;
    }
  }
  return false;
}
function redactingView(object) {
  const view = Array.isArray(object) ? [] : {};
  const keys = Array.isArray(object) ? Array.from({
    length: object.length
  }, (_, i) => String(i)) : Object.keys(object);
  for (const key of keys) {
    Object.defineProperty(view, key, {
      enumerable: true,
      get: () => {
        const value = Reflect.get(object, key);
        return Object.getOwnPropertyDescriptor(object, key)?.get !== undefined ? redact(value) : value;
      }
    });
  }
  return view;
}
function isJsonPrimitiveWrapper(object) {
  for (const valueOf of [Number.prototype.valueOf, Boolean.prototype.valueOf, String.prototype.valueOf]) {
    try {
      Reflect.apply(valueOf, object, []);
      return true;
    } catch {}
  }
  return false;
}

var NodeInspectSymbol = /* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom");
var toJson = (input) => {
  try {
    input = redact(input);
    if (hasProperty2(input, "toJSON") && isFunction(input["toJSON"]) && input["toJSON"].length === 0) {
      return input.toJSON();
    } else if (Array.isArray(input)) {
      return input.map(toJson);
    }
    return input;
  } catch {
    return "[toJSON threw]";
  }
};
var toStringUnknown = (u, whitespace = 2) => {
  if (typeof u === "string") {
    return u;
  }
  try {
    return typeof u === "object" ? formatJson(u, {
      space: whitespace
    }) : format(u, {
      space: whitespace
    });
  } catch {
    return String(u);
  }
};
var BaseProto = {
  toJSON() {
    return toJson(this);
  },
  [NodeInspectSymbol]() {
    return this.toJSON();
  },
  toString() {
    return format(this.toJSON());
  }
};

var isStackTraceLimitWritable = () => {
  const desc = Object.getOwnPropertyDescriptor(Error, "stackTraceLimit");
  if (desc === undefined) {
    return Object.isExtensible(Error);
  }
  return Object.hasOwn(desc, "writable") ? desc.writable === true : desc.set !== undefined;
};
var canWriteStackTraceLimit = /* @__PURE__ */ isStackTraceLimitWritable();
var getStackTraceLimit = () => Error.stackTraceLimit;
var setStackTraceLimit = (value) => {
  if (canWriteStackTraceLimit) {
    Error.stackTraceLimit = value;
  }
};

class SingleShotGen {
  constructor(self) {
    this.value = self;
    this.done = false;
  }
  next(a) {
    if (this.done) {
      this.value = a;
      return this;
    }
    this.done = true;
    return {
      value: this.value,
      done: false
    };
  }
}
var pickInternalCall = () => {
  const InternalTypeId = "~effect/Utils/internal";
  const standard = {
    [InternalTypeId]: (body) => {
      return body();
    }
  };
  const forced = {
    [InternalTypeId]: (body) => {
      try {
        return body();
      } finally {}
    }
  };
  const limit = getStackTraceLimit();
  if (limit === 0)
    return forced[InternalTypeId];
  setStackTraceLimit(2);
  const error = standard[InternalTypeId](() => new Error);
  setStackTraceLimit(limit);
  return error.stack?.includes(InternalTypeId) === true ? standard[InternalTypeId] : forced[InternalTypeId];
};
var internalCall = /* @__PURE__ */ pickInternalCall();

var EffectTypeId = `~effect/Effect`;
var ExitTypeId = `~effect/Exit`;
var effectVariance = {
  _A: identity,
  _E: identity,
  _R: identity
};
var identifier = `${EffectTypeId}/identifier`;
var args = `${EffectTypeId}/args`;
var evaluate = `${EffectTypeId}/evaluate`;
var contA = `${EffectTypeId}/successCont`;
var contE = `${EffectTypeId}/failureCont`;
var contAll = `${EffectTypeId}/ensureCont`;
var Yield = /* @__PURE__ */ Symbol.for("effect/Effect/Yield");
var PipeInspectableProto = {
  pipe() {
    return pipeArguments(this, arguments);
  },
  toJSON() {
    return {
      ...this
    };
  },
  toString() {
    return format(this.toJSON(), {
      ignoreToString: true,
      space: 2
    });
  },
  [NodeInspectSymbol]() {
    return this.toJSON();
  }
};
var StructuralProto = {
  [symbol]() {
    return structureKeys(this, ownEnumerableKeys(this));
  },
  [symbol2](that) {
    const selfKeys = ownEnumerableKeys(this);
    if (selfKeys.length !== ownEnumerableKeys(that).length)
      return false;
    for (const key of selfKeys) {
      if (!Object.prototype.propertyIsEnumerable.call(that, key) || !equals(this[key], that[key])) {
        return false;
      }
    }
    return true;
  }
};
var EffectProto = {
  [EffectTypeId]: effectVariance,
  ...PipeInspectableProto,
  [Symbol.iterator]() {
    return new SingleShotGen(this);
  }
};
var isEffect = (u) => hasProperty(u, EffectTypeId);
var isExit = (u) => hasProperty(u, ExitTypeId);
var CauseTypeId = "~effect/Cause";
var CauseReasonTypeId = "~effect/Cause/Reason";
var isCause = (self) => hasProperty(self, CauseTypeId);
class CauseImpl {
  constructor(failures) {
    this[CauseTypeId] = CauseTypeId;
    this.reasons = failures;
  }
  pipe() {
    return pipeArguments(this, arguments);
  }
  toJSON() {
    return {
      _id: "Cause",
      reasons: this.reasons.map((f) => f.toJSON())
    };
  }
  toString() {
    return `Cause(${format(this.reasons)})`;
  }
  [NodeInspectSymbol]() {
    return this.toJSON();
  }
  [symbol2](that) {
    return isCause(that) && this.reasons.length === that.reasons.length && this.reasons.every((e, i) => equals(e, that.reasons[i]));
  }
  [symbol]() {
    return array(this.reasons);
  }
}
var annotationsMap = /* @__PURE__ */ new WeakMap;
var annotateReasonMap = (reason, annotations, options) => {
  if (annotations.size === 0)
    return reason;
  const overwrite = options?.overwrite === true;
  const newAnnotations = new Map(reason.annotations);
  for (const [key, value] of annotations) {
    if (overwrite || !newAnnotations.has(key)) {
      newAnnotations.set(key, value);
    }
  }
  if (!overwrite && newAnnotations.size === reason.annotations.size)
    return reason;
  const self = Object.assign(Object.create(Object.getPrototypeOf(reason)), reason);
  self.annotations = newAnnotations;
  return self;
};

class ReasonBase {
  constructor(_tag, annotations, originalError) {
    if (annotations !== constEmptyAnnotations && typeof originalError === "object" && originalError !== null && annotations.size > 0) {
      const prevAnnotations = annotationsMap.get(originalError);
      if (prevAnnotations) {
        annotations = new Map([...prevAnnotations, ...annotations]);
      }
      annotationsMap.set(originalError, annotations);
    }
    this[CauseReasonTypeId] = CauseReasonTypeId;
    this.annotations = annotations;
    this._tag = _tag;
  }
  annotate(annotations, options) {
    return annotateReasonMap(this, annotations.mapUnsafe, options);
  }
  pipe() {
    return pipeArguments(this, arguments);
  }
  [NodeInspectSymbol]() {
    return this.toString();
  }
}
var constEmptyAnnotations = /* @__PURE__ */ new Map;

class Fail extends ReasonBase {
  constructor(error, annotations = constEmptyAnnotations) {
    super("Fail", annotations, error);
    this.error = error;
  }
  toString() {
    return `Fail(${format(this.error)})`;
  }
  toJSON() {
    return {
      _tag: "Fail",
      error: this.error
    };
  }
  [symbol2](that) {
    return isFailReason(that) && equals(this.error, that.error) && equals(this.annotations, that.annotations);
  }
  [symbol]() {
    const error = hash(this.error);
    return combine(combine(hash(this.annotations), error), string(this._tag));
  }
}
var causeFromReasons = (reasons) => new CauseImpl(reasons);
var dedupeReasons = (self, that) => {
  const buckets = new Map;
  const out = [];
  for (const reason of self.concat(that)) {
    const hash2 = hash(reason);
    const bucket = buckets.get(hash2);
    if (bucket === undefined) {
      buckets.set(hash2, [reason]);
    } else if (bucket.some((previous) => equals(previous, reason))) {
      continue;
    } else {
      bucket.push(reason);
    }
    out.push(reason);
  }
  return out;
};
var causeCombine = /* @__PURE__ */ dual(2, (self, that) => {
  if (self.reasons.length === 0) {
    return that;
  } else if (that.reasons.length === 0) {
    return self;
  }
  const reasons = dedupeReasons(self.reasons, that.reasons);
  return reasons.length === self.reasons.length && reasons.every((reason, i) => reason === self.reasons[i]) ? self : new CauseImpl(reasons);
});
var causeAddInterrupts = (self, interrupts) => {
  const reasons = self.reasons.slice();
  for (const reason of interrupts.reasons) {
    if (isInterruptReason(reason) && !reasons.some((r) => isInterruptReason(r) && r.fiberId === reason.fiberId && r.annotations === reason.annotations)) {
      reasons.push(reason);
    }
  }
  return reasons.length === self.reasons.length ? self : new CauseImpl(reasons);
};
var causeEmpty = /* @__PURE__ */ new CauseImpl([]);
var causeFail = (error) => new CauseImpl([new Fail(error)]);

class Die extends ReasonBase {
  constructor(defect, annotations = constEmptyAnnotations) {
    super("Die", annotations, defect);
    this.defect = defect;
  }
  toString() {
    return `Die(${format(this.defect)})`;
  }
  toJSON() {
    return {
      _tag: "Die",
      defect: this.defect
    };
  }
  [symbol2](that) {
    return isDieReason(that) && equals(this.defect, that.defect) && equals(this.annotations, that.annotations);
  }
  [symbol]() {
    const defect = hash(this.defect);
    return combine(combine(hash(this.annotations), defect), string(this._tag));
  }
}
var causeDie = (defect) => new CauseImpl([new Die(defect)]);
var causeAnnotateMap = (self, annotations, options) => {
  if (annotations.size === 0)
    return self;
  return new CauseImpl(self.reasons.map((f) => annotateReasonMap(f, annotations, options)));
};
var isFailReason = (self) => self._tag === "Fail";
var isDieReason = (self) => self._tag === "Die";
var isInterruptReason = (self) => self._tag === "Interrupt";
function defaultEvaluate(_fiber) {
  return exitDie(`Effect.evaluate: Not implemented`);
}
var makePrimitiveProto = (options) => ({
  ...EffectProto,
  toJSON() {
    return {
      _id: "Effect",
      op: this[identifier],
      ...args in this ? {
        args: this[args]
      } : undefined
    };
  },
  [identifier]: options.op,
  [evaluate]: options[evaluate] ?? defaultEvaluate,
  [contA]: options[contA],
  [contE]: options[contE],
  [contAll]: options[contAll]
});
var makePrimitive = (options) => {
  const Proto = makePrimitiveProto(options);
  const PrimitiveImpl = function(value) {
    this[args] = value;
  };
  PrimitiveImpl.prototype = Proto;
  return function(value) {
    return new PrimitiveImpl(value);
  };
};
var makeExit = (options) => {
  const opHash = string(options.op);
  const Proto = {
    [ExitTypeId]: ExitTypeId,
    _tag: options.op,
    get [options.prop]() {
      return this[args];
    },
    ...EffectProto,
    [identifier]: options.op,
    [evaluate]: options[evaluate],
    toString() {
      return `${options.op}(${format(this[args])})`;
    },
    toJSON() {
      return {
        _id: "Exit",
        _tag: options.op,
        [options.prop]: this[args]
      };
    },
    [symbol2](that) {
      return isExit(that) && that._tag === this._tag && equals(this[args], that[args]);
    },
    [symbol]() {
      return combine(opHash, hash(this[args]));
    }
  };
  const ExitPrimitive = function(value) {
    this[args] = value;
  };
  ExitPrimitive.prototype = Proto;
  return function(value) {
    return new ExitPrimitive(value);
  };
};
var exitSucceed = /* @__PURE__ */ makeExit({
  op: "Success",
  prop: "value",
  [evaluate](fiber) {
    const cont = fiber.getCont(contA);
    return cont ? cont[contA](this[args], fiber, this) : fiber.yieldWith(this);
  }
});
var StackTraceKey = "effect/Cause/StackTrace";
var InterruptorStackTrace = {
  key: "effect/Cause/InterruptorStackTrace"
};
var needsStackFrame = (cause) => {
  for (let i = 0;i < cause.reasons.length; i++) {
    if (!cause.reasons[i].annotations.has(StackTraceKey))
      return true;
  }
  return false;
};
var exitFailCause = /* @__PURE__ */ makeExit({
  op: "Failure",
  prop: "cause",
  [evaluate](fiber) {
    let cause = this[args];
    let annotated = false;
    if (fiber.cache.stackFrame && needsStackFrame(cause)) {
      cause = causeAnnotateMap(cause, new Map([[StackTraceKey, fiber.cache.stackFrame]]));
      annotated = true;
    }
    let cont = fiber.getCont(contE);
    const interruptedCause = fiber._interruptedCause;
    if (interruptedCause && fiber.interruptible) {
      let skippedHandler = false;
      while (cont && fiber.interruptible) {
        skippedHandler ||= identifier in cont;
        cont = fiber.getCont(contE);
      }
      if (skippedHandler) {
        cause = causeFromReasons(cause.reasons.filter((reason) => reason._tag !== "Fail"));
      }
      cause = causeAddInterrupts(cause, interruptedCause);
      annotated = true;
    }
    return cont ? cont[contE](cause, fiber, annotated ? undefined : this) : fiber.yieldWith(annotated ? exitFailCause(cause) : this);
  }
});
var exitFail = (e) => exitFailCause(causeFail(e));
var exitDie = (defect) => exitFailCause(causeDie(defect));
var withFiber = /* @__PURE__ */ makePrimitive({
  op: "WithFiber",
  [evaluate](fiber) {
    return this[args](fiber);
  }
});
var withFiberSucceed = /* @__PURE__ */ makePrimitive({
  op: "WithFiberSucceed",
  [evaluate](fiber) {
    const value = this[args](fiber);
    const cont = fiber.getCont(contA);
    return cont ? cont[contA](value, fiber) : fiber.yieldWith(exitSucceed(value));
  }
});
var YieldableError = /* @__PURE__ */ function() {

  class YieldableError extends globalThis.Error {
  }
  const proto = /* @__PURE__ */ makePrimitiveProto({
    op: "YieldableError",
    [evaluate]() {
      return exitFail(this);
    }
  });
  delete proto.toString;
  Object.assign(YieldableError.prototype, proto);
  return YieldableError;
}();
var Error2 = /* @__PURE__ */ function() {
  const plainArgsSymbol = /* @__PURE__ */ Symbol.for("effect/Data/Error/plainArgs");
  return class Base extends YieldableError {
    constructor(args) {
      super(args?.message, args?.cause ? {
        cause: args.cause
      } : undefined);
      if (args) {
        assignProperties(this, args);
        Object.defineProperty(this, plainArgsSymbol, {
          value: args,
          enumerable: false
        });
      }
    }
    toJSON() {
      return {
        ...this[plainArgsSymbol],
        ...this
      };
    }
  };
}();
var TaggedError = (tag) => {

  class Base extends Error2 {
    _tag = tag;
  }
  Base.prototype.name = tag;
  return Base;
};
var NoSuchElementErrorTypeId = "~effect/Cause/NoSuchElementError";
class NoSuchElementError extends (/* @__PURE__ */ TaggedError("NoSuchElementError")) {
  [NoSuchElementErrorTypeId] = NoSuchElementErrorTypeId;
  constructor(message) {
    super({
      message
    });
  }
}
var DoneTypeId = "~effect/Cause/Done";
var isDone = (u) => hasProperty(u, DoneTypeId);
var DoneVoid = {
  [DoneTypeId]: DoneTypeId,
  _tag: "Done",
  value: undefined
};
var Done = (value) => {
  if (value === undefined)
    return DoneVoid;
  return {
    [DoneTypeId]: DoneTypeId,
    _tag: "Done",
    value
  };
};
var doneVoid = /* @__PURE__ */ exitFail(DoneVoid);
var done = (value) => {
  if (value === undefined)
    return doneVoid;
  return exitFail(Done(value));
};

var Prototype2 = (options) => makePrimitiveProto({
  op: options.label,
  [evaluate]: options.evaluate
});

var SchedulerKey = "effect/Scheduler";
var MaxOpsBeforeYieldKey = "effect/Scheduler/MaxOpsBeforeYield";
var PreventSchedulerYieldKey = "effect/Scheduler/PreventSchedulerYield";
var TracerKey = "effect/Tracer";
var ParentSpanKey = "effect/Tracer/ParentSpan";
var TracerEnabledKey = "effect/References/TracerEnabled";
var CurrentStackFrameKey = "effect/References/CurrentStackFrame";
var CurrentLogLevelKey = "effect/References/CurrentLogLevel";
var MinimumLogLevelKey = "effect/References/MinimumLogLevel";
var FiberRuntimeMetricsKey = "effect/Metric/FiberRuntimeMetrics";
var SupervisorKey = "effect/Supervisor";
var defaultMaxOpsBeforeYield = 2048;
var defaultPreventSchedulerYield = false;
var defaultTracerEnabled = true;
var defaultCurrentLogLevel = "Info";
var defaultMinimumLogLevel = "Info";
var runtimeKeys = [SchedulerKey, TracerKey, TracerEnabledKey, ParentSpanKey, CurrentLogLevelKey, MinimumLogLevelKey, CurrentStackFrameKey, FiberRuntimeMetricsKey, SupervisorKey, MaxOpsBeforeYieldKey, PreventSchedulerYieldKey];
var fiberCachedKeys = /* @__PURE__ */ new Set(runtimeKeys);

var TypeId = "~effect/Option";
var CommonProto = {
  [TypeId]: {
    _A: (_) => _
  },
  ...PipeInspectableProto,
  [Symbol.iterator]() {
    return new SingleShotGen(this);
  }
};
var SomeProto = /* @__PURE__ */ Object.defineProperty(/* @__PURE__ */ Object.assign(/* @__PURE__ */ Object.create(CommonProto), {
  _tag: "Some",
  _op: "Some",
  [symbol2](that) {
    return isOption(that) && isSome(that) && equals(this.value, that.value);
  },
  [symbol]() {
    return combine2(hash(this._tag))(hash(this.value));
  },
  toString() {
    return `some(${format(this.value)})`;
  },
  toJSON() {
    return {
      _id: "Option",
      _tag: this._tag,
      value: toJson(this.value)
    };
  }
}), "valueOrUndefined", {
  get() {
    return this.value;
  }
});
var NoneHash = /* @__PURE__ */ hash("None");
var NoneProto = /* @__PURE__ */ Object.assign(/* @__PURE__ */ Object.create(CommonProto), {
  _tag: "None",
  _op: "None",
  valueOrUndefined: undefined,
  [symbol2](that) {
    return isOption(that) && isNone(that);
  },
  [symbol]() {
    return NoneHash;
  },
  toString() {
    return `none()`;
  },
  toJSON() {
    return {
      _id: "Option",
      _tag: this._tag
    };
  }
});
var isOption = (input) => hasProperty2(input, TypeId);
var isNone = (fa) => fa._tag === "None";
var isSome = (fa) => fa._tag === "Some";
var none = /* @__PURE__ */ Object.create(NoneProto);
var SomeImpl = function(value) {
  this.value = value;
};
SomeImpl.prototype = SomeProto;
var some = (value) => new SomeImpl(value);

var TypeId2 = "~effect/Result";
var CommonProto2 = {
  [TypeId2]: {
    _A: (_) => _,
    _E: (_) => _
  },
  ...PipeInspectableProto,
  [Symbol.iterator]() {
    return new SingleShotGen(this);
  }
};
var SuccessProto = /* @__PURE__ */ Object.assign(/* @__PURE__ */ Object.create(CommonProto2), {
  _tag: "Success",
  _op: "Success",
  [symbol2](that) {
    return isResult(that) && isSuccess(that) && equals(this.success, that.success);
  },
  [symbol]() {
    return combine2(hash(this._tag))(hash(this.success));
  },
  toString() {
    return `success(${format(this.success)})`;
  },
  toJSON() {
    return {
      _id: "Result",
      _tag: this._tag,
      success: toJson(this.success)
    };
  }
});
var FailureProto = /* @__PURE__ */ Object.assign(/* @__PURE__ */ Object.create(CommonProto2), {
  _tag: "Failure",
  _op: "Failure",
  [symbol2](that) {
    return isResult(that) && isFailure(that) && equals(this.failure, that.failure);
  },
  [symbol]() {
    return combine2(hash(this._tag))(hash(this.failure));
  },
  toString() {
    return `failure(${format(this.failure)})`;
  },
  toJSON() {
    return {
      _id: "Result",
      _tag: this._tag,
      failure: toJson(this.failure)
    };
  }
});
var isResult = (input) => hasProperty2(input, TypeId2);
var isFailure = (result) => result._tag === "Failure";
var isSuccess = (result) => result._tag === "Success";
var FailureImpl = function(failure) {
  this.failure = failure;
};
FailureImpl.prototype = FailureProto;
var fail = (failure) => new FailureImpl(failure);
var SuccessImpl = function(success) {
  this.success = success;
};
SuccessImpl.prototype = SuccessProto;
var succeed = (success) => new SuccessImpl(success);

function make(compare) {
  return (self, that) => self === that ? 0 : compare(self, that);
}
var Number2 = /* @__PURE__ */ make((self, that) => {
  if (globalThis.Number.isNaN(self) && globalThis.Number.isNaN(that))
    return 0;
  if (globalThis.Number.isNaN(self))
    return -1;
  if (globalThis.Number.isNaN(that))
    return 1;
  return self < that ? -1 : 1;
});
var mapInput = /* @__PURE__ */ dual(2, (self, f) => make((b1, b2) => self(f(b1), f(b2))));
var isGreaterThan = (O) => dual(2, (self, that) => O(self, that) === 1);
var isLessThanOrEqualTo = (O) => dual(2, (self, that) => O(self, that) !== 1);
var isGreaterThanOrEqualTo = (O) => dual(2, (self, that) => O(self, that) !== -1);

var none2 = () => none;
var some2 = some;
var isNone2 = isNone;
var isSome2 = isSome;
var getOrElse = /* @__PURE__ */ dual(2, (self, onNone) => isNone2(self) ? onNone() : self.value);
var getOrUndefined = /* @__PURE__ */ getOrElse(constUndefined);
var filter = /* @__PURE__ */ dual(2, (self, predicate) => isNone2(self) ? none2() : predicate(self.value) ? some2(self.value) : none2());

var ServiceTypeId = "~effect/Context/Service";
var Service = function() {
  function KeyClass() {}
  const self = KeyClass;
  Object.setPrototypeOf(self, ServiceProto);
  const init = (key, options) => {
    self.key = key;
    if (options?.defaultValue) {
      self[ReferenceTypeId] = ReferenceTypeId;
      self.defaultValue = options.defaultValue;
    }
    if (options?.make) {
      self.make = options.make;
    }
    if (options?.fiberCached) {
      fiberCachedKeys.add(key);
    }
    return self;
  };
  return arguments.length > 0 ? init(arguments[0], arguments[1]) : init;
};
var ServiceProto = /* @__PURE__ */ Object.assign({
  [ServiceTypeId]: ServiceTypeId
}, /* @__PURE__ */ Prototype2({
  label: "Service",
  evaluate(fiber) {
    return exitSucceed(get(fiber.context, this));
  }
}), {
  toJSON() {
    return {
      _id: "Service",
      key: this.key
    };
  },
  of(self) {
    return self;
  },
  context(self) {
    return make2(this, self);
  },
  use(f) {
    return withFiber((fiber) => f(get(fiber.context, this)));
  },
  useSync(f) {
    return withFiber((fiber) => exitSucceed(f(get(fiber.context, this))));
  }
});
var ReferenceTypeId = "~effect/Context/Reference";
var TypeId3 = "~effect/Context";
var FlattenAfterBaseHits = 8;
var makeFlat = (cacheRoot, base, maxDepth) => {
  const self = Object.create(Proto);
  self.cacheRoot = cacheRoot ?? {};
  self.base = base;
  self.depth = 0;
  self.maxDepth = maxDepth;
  return self;
};
var makeOverlay = (cacheRoot, base, overlay, depth, maxDepth) => {
  const self = Object.create(OverlayProto);
  self.cacheRoot = cacheRoot ?? {};
  self.base = base;
  self.overlay = overlay;
  self.depth = depth;
  self._flat = undefined;
  self.baseHits = 0;
  self.maxDepth = maxDepth;
  return self;
};
var applyOverlays = (map, overlay) => {
  if (!overlay)
    return;
  applyOverlays(map, overlay.parent);
  map.set(overlay.key, overlay.value);
};
var replaceOverlay = (overlay, key, value) => {
  let target = overlay;
  while (target !== undefined && target.key !== key)
    target = target.parent;
  if (target === undefined)
    return;
  const replaced = {
    key,
    value,
    parent: target.parent
  };
  let head;
  let tail;
  for (let node = overlay;node !== target; node = node.parent) {
    const copy = {
      key: node.key,
      value: node.value,
      parent: replaced
    };
    if (tail === undefined)
      head = copy;
    else
      tail.parent = copy;
    tail = copy;
  }
  return head ?? replaced;
};
var flatten = (self) => {
  if (self._flat)
    return self._flat;
  if (!self.overlay)
    return self._flat = self.base;
  const map = new Map(self.base);
  applyOverlays(map, self.overlay);
  return self._flat = map;
};
var copyMap = (self) => {
  const map = new Map(self._flat ?? self.base);
  if (!self._flat)
    applyOverlays(map, self.overlay);
  return map;
};
var notFound = /* @__PURE__ */ Symbol();
var lookup = (self, key) => {
  const impl = self;
  if (impl.overlay !== undefined)
    return overlayLookup(impl, key);
  const value = impl.base.get(key);
  return value === undefined && !impl.base.has(key) ? notFound : value;
};
var overlayLookup = (self, key) => {
  for (let overlay = self.overlay;overlay; overlay = overlay.parent) {
    if (overlay.key === key)
      return overlay.value;
  }
  const value = self.base.get(key);
  if (value === undefined && !self.base.has(key))
    return notFound;
  if (++self.baseHits >= self.base.size && self.baseHits >= FlattenAfterBaseHits) {
    self.base = self.mapUnsafe;
    self.overlay = undefined;
    self.depth = 0;
  }
  return value;
};
var makeUnsafe = (mapUnsafe, options) => {
  const maxDepth = options?.maxDepth;
  return makeFlat(undefined, mapUnsafe, Number.isInteger(maxDepth) && maxDepth >= 0 ? maxDepth : 8);
};
var Proto = {
  get mapUnsafe() {
    return this.base;
  },
  ...PipeInspectableProto,
  [TypeId3]: {
    _Services: identity
  },
  toJSON() {
    return {
      _id: "Context",
      services: Array.from(this.mapUnsafe, ([key, value]) => ({
        key,
        value
      }))
    };
  },
  [symbol2](that) {
    if (!isContext(that))
      return false;
    const self = this.mapUnsafe;
    const other = that.mapUnsafe;
    if (self.size !== other.size)
      return false;
    for (const [key, value] of self) {
      if (!other.has(key) || !equals(value, other.get(key)))
        return false;
    }
    return true;
  },
  [symbol]() {
    return number(this.mapUnsafe.size);
  }
};
var OverlayProto = /* @__PURE__ */ Object.create(Proto, {
  mapUnsafe: {
    get() {
      return flatten(this);
    },
    enumerable: true,
    configurable: true
  }
});
var hasSameCache = (self, that) => self.cacheRoot === that.cacheRoot;
var isContext = (u) => hasProperty(u, TypeId3);
var isReference = (u) => !!u[ReferenceTypeId];
var empty = () => emptyContext2;
var emptyContext2 = /* @__PURE__ */ makeUnsafe(/* @__PURE__ */ new Map);
var make2 = (key, service) => makeUnsafe(new Map([[key.key, service]]));
var add = /* @__PURE__ */ dual(3, (self, key, service) => addUnsafe(self, key.key, service));
var addUnsafe = (self, key, service) => {
  const impl = self;
  const cacheRoot = fiberCachedKeys.has(key) ? undefined : impl.cacheRoot;
  const overlay = replaceOverlay(impl.overlay, key, service);
  if (overlay !== undefined) {
    return makeOverlay(cacheRoot, impl.base, overlay, impl.depth, impl.maxDepth);
  }
  if (impl.depth >= impl.maxDepth) {
    const map = copyMap(impl);
    map.set(key, service);
    return makeFlat(cacheRoot, map, impl.maxDepth);
  }
  return makeOverlay(cacheRoot, impl.base, {
    key,
    value: service,
    parent: impl.overlay
  }, impl.depth + 1, impl.maxDepth);
};
var getOrUndefinedUnsafe = (self, key) => {
  const value = lookup(self, key);
  return value === notFound ? undefined : value;
};
var getUnsafe = /* @__PURE__ */ dual(2, (self, service) => {
  const value = lookup(self, service.key);
  if (value === notFound) {
    if (isReference(service))
      return getDefaultValue(service);
    throw serviceNotFoundError(service);
  }
  return value;
});
var get = getUnsafe;
var defaultValueCacheKey = "~effect/Context/defaultValue";
var getDefaultValue = (ref) => {
  if (defaultValueCacheKey in ref) {
    return ref[defaultValueCacheKey];
  }
  return ref[defaultValueCacheKey] = ref.defaultValue();
};
var getReferenceUnsafe = (self, ref) => {
  const value = lookup(self, ref.key);
  return value === notFound ? getDefaultValue(ref) : value;
};
var ServiceNotFoundErrorTypeId = "~effect/Context/ServiceNotFoundError";
var serviceNotFoundError = (service) => {
  const error = Object.assign(new Error(`Service not found${service.key ? `: ${service.key}` : ""}`), {
    key: service.key
  });
  Object.defineProperty(error, ServiceNotFoundErrorTypeId, {
    value: ServiceNotFoundErrorTypeId
  });
  if (error.stack) {
    const lines = error.stack.split(`
`);
    lines.splice(1, 3);
    error.stack = lines.join(`
`);
  }
  return error;
};
var merge = /* @__PURE__ */ dual(2, (self, that) => {
  const impl = self;
  if (impl.overlay === undefined && impl.base.size === 0)
    return that;
  const right = that.mapUnsafe;
  if (right.size === 0)
    return self;
  let cacheRoot = isContext(impl.cacheRoot) ? undefined : impl.cacheRoot;
  right.forEach((_, key) => {
    if (fiberCachedKeys.has(key))
      cacheRoot = undefined;
  });
  if (right.size <= impl.maxDepth) {
    const entries = new Map;
    applyOverlays(entries, impl.overlay);
    right.forEach((value, key) => entries.set(key, value));
    let overlay;
    for (const [key, value] of entries) {
      if (entries.size > impl.maxDepth || impl.base.has(key)) {
        overlay = undefined;
        break;
      }
      overlay = {
        key,
        value,
        parent: overlay
      };
    }
    if (overlay)
      return makeOverlay(cacheRoot, impl.base, overlay, entries.size, impl.maxDepth);
  }
  const map = copyMap(impl);
  right.forEach((value, key) => map.set(key, value));
  return makeFlat(cacheRoot, map, impl.maxDepth);
});
var Reference = Service;

var isArrayNonEmpty = (self) => self.length > 0;

var succeed2 = succeed;
var fail2 = fail;
var try_ = (evaluate) => {
  if (isFunction(evaluate)) {
    try {
      return succeed2(evaluate());
    } catch (e) {
      return fail2(e);
    }
  } else {
    try {
      return succeed2(evaluate.try());
    } catch (e) {
      return fail2(evaluate.catch(e));
    }
  }
};
var isFailure2 = isFailure;
var mapError = /* @__PURE__ */ dual(2, (self, f) => isFailure2(self) ? fail2(f(self.failure)) : self);
var match = /* @__PURE__ */ dual(2, (self, {
  onFailure,
  onSuccess
}) => isFailure2(self) ? onFailure(self.failure) : onSuccess(self.success));
var getOrElse2 = /* @__PURE__ */ dual(2, (self, onFailure) => isFailure2(self) ? onFailure(self.failure) : self.success);
var getOrUndefined2 = /* @__PURE__ */ getOrElse2(constUndefined);
var flatMap = /* @__PURE__ */ dual(2, (self, f) => isFailure2(self) ? fail2(self.failure) : f(self.success));
var all = (input) => {
  if (Symbol.iterator in input) {
    const out = [];
    for (const e of input) {
      if (isFailure2(e)) {
        return e;
      }
      out.push(e.success);
    }
    return succeed2(out);
  }
  const fields = input;
  const out = {};
  for (const key of ownEnumerableKeys(fields)) {
    const e = fields[key];
    if (isFailure2(e)) {
      return e;
    }
    assignProperty(out, key, e.success);
  }
  return succeed2(out);
};
var gen = (...args) => {
  const f = args.length === 1 ? args[0] : args[1].bind(args[0]);
  const iterator = f();
  let state = iterator.next();
  while (!state.done) {
    const current = state.value;
    if (isFailure2(current)) {
      return current;
    }
    state = iterator.next(current.success);
  }
  return succeed2(state.value);
};

var Array2 = globalThis.Array;
var fromIterable = (collection) => Array2.isArray(collection) ? collection : Array2.from(collection);
var isArray = Array2.isArray;
var isArrayNonEmpty2 = isArrayNonEmpty;
var isReadonlyArrayNonEmpty = isArrayNonEmpty;
var empty2 = () => [];
var map = /* @__PURE__ */ dual(2, (self, f) => self.map(f));

var TypeId4 = "~effect/Duration";
var bigint0 = /* @__PURE__ */ BigInt(0);
var bigint1 = /* @__PURE__ */ BigInt(1);
var bigint2 = /* @__PURE__ */ BigInt(2);
var bigint10 = /* @__PURE__ */ BigInt(10);
var bigint24 = /* @__PURE__ */ BigInt(24);
var bigint60 = /* @__PURE__ */ BigInt(60);
var bigint1e3 = /* @__PURE__ */ BigInt(1000);
var bigint1e6 = /* @__PURE__ */ BigInt(1e6);
var bigint1e9 = /* @__PURE__ */ BigInt(1e9);
var bigintNanosPerMinute = /* @__PURE__ */ BigInt(60000000000);
var bigintNanosPerHour = /* @__PURE__ */ BigInt(3600000000000);
var bigintNanosPerDay = /* @__PURE__ */ BigInt(86400000000000);
var bigintNanosPerWeek = /* @__PURE__ */ BigInt(604800000000000);
var roundTiesAwayFromZero = (input) => BigInt(Math.sign(input) * Math.round(Math.abs(input)));
var roundMillisToNanos = (millis) => Number.isInteger(millis) ? BigInt(millis) * bigint1e6 : roundTiesAwayFromZero(millis * 1e6);
var fromNanosNumber = (nanos) => make3(Number.isFinite(nanos) ? roundTiesAwayFromZero(nanos) : nanos);
var nanosToUnit = (nanos, divisor) => {
  const value = Number(nanos);
  if (Number.isFinite(value))
    return value / divisor;
  const scale = BigInt(divisor);
  return Number(nanos / scale) + Number(nanos % scale) / divisor;
};
var parseNanos = (input, scale) => {
  const decimalIndex = input.indexOf(".");
  if (decimalIndex === -1)
    return BigInt(input) * scale;
  const isNegative = input[0] === "-";
  const fractional = input.slice(decimalIndex + 1);
  const fractionalScale = bigint10 ** BigInt(fractional.length);
  const scaled = (BigInt(input.slice(isNegative ? 1 : 0, decimalIndex)) * fractionalScale + BigInt(fractional)) * scale;
  return divideTiesAwayFromZero(isNegative ? -scaled : scaled, fractionalScale);
};
var divideTiesAwayFromZero = (numerator, denominator) => {
  const absolute = numerator < bigint0 ? -numerator : numerator;
  const rounded = absolute / denominator + (absolute % denominator * bigint2 >= denominator ? bigint1 : bigint0);
  return numerator < bigint0 ? -rounded : rounded;
};
var fromMillisString = (input, scale) => {
  const millis = Number(input) * scale;
  if (!Number.isFinite(millis))
    return make3(millis);
  const nanos = parseNanos(input, BigInt(scale) * bigint1e6);
  return make3(Number.isInteger(millis) && BigInt(millis) * bigint1e6 === nanos ? millis : nanos);
};
var DURATION_REGEXP = /^(-?\d+(?:\.\d+)?)\s+(nanos?|micros?|millis?|seconds?|minutes?|hours?|days?|weeks?)$/;
var fromInputUnsafe = (input) => {
  switch (typeof input) {
    case "number":
      return millis(input);
    case "bigint":
      return nanos(input);
    case "string": {
      if (input === "Infinity") {
        return infinity;
      }
      if (input === "-Infinity") {
        return negativeInfinity;
      }
      const match = DURATION_REGEXP.exec(input);
      if (!match)
        break;
      const [_, valueStr, unit] = match;
      if (unit === "nano" || unit === "nanos") {
        return nanos(parseNanos(valueStr, bigint1));
      }
      if (unit === "micro" || unit === "micros") {
        return nanos(parseNanos(valueStr, bigint1e3));
      }
      switch (unit) {
        case "milli":
        case "millis":
          return fromMillisString(valueStr, 1);
        case "second":
        case "seconds":
          return fromMillisString(valueStr, 1000);
        case "minute":
        case "minutes":
          return fromMillisString(valueStr, 60000);
        case "hour":
        case "hours":
          return fromMillisString(valueStr, 3600000);
        case "day":
        case "days":
          return fromMillisString(valueStr, 86400000);
        case "week":
        case "weeks":
          return fromMillisString(valueStr, 604800000);
      }
      break;
    }
    case "object": {
      if (input === null)
        break;
      if (TypeId4 in input)
        return input;
      if (Array.isArray(input)) {
        if (input.length !== 2 || !input.every(isNumber)) {
          return invalid(input);
        }
        if (Number.isNaN(input[0]) || Number.isNaN(input[1])) {
          return zero;
        }
        if (input[0] === -Infinity || input[1] === -Infinity) {
          return negativeInfinity;
        }
        if (input[0] === Infinity || input[1] === Infinity) {
          return infinity;
        }
        const nanos = input[0] * 1e9 + input[1];
        return Number.isFinite(nanos) && Number.isInteger(input[0]) && Number.isInteger(input[1]) ? make3(BigInt(input[0]) * bigint1e9 + BigInt(input[1])) : fromNanosNumber(nanos);
      }
      const obj = input;
      let millis = 0;
      if (obj.weeks)
        millis += obj.weeks * 604800000;
      if (obj.days)
        millis += obj.days * 86400000;
      if (obj.hours)
        millis += obj.hours * 3600000;
      if (obj.minutes)
        millis += obj.minutes * 60000;
      if (obj.seconds)
        millis += obj.seconds * 1000;
      if (obj.milliseconds)
        millis += obj.milliseconds;
      if (!obj.microseconds && !obj.nanoseconds) {
        if (!Number.isFinite(millis))
          return make3(millis);
        const exact = sumObjectNanos(obj);
        return exact === undefined || BigInt(millis) * bigint1e6 === exact ? make3(millis) : make3(exact);
      }
      const nanos = millis * 1e6 + (obj.microseconds ?? 0) * 1000 + (obj.nanoseconds ?? 0);
      const exact = Number.isFinite(nanos) ? sumObjectNanos(obj) : undefined;
      return exact === undefined ? fromNanosNumber(nanos) : make3(exact);
    }
  }
  return invalid(input);
};
var isIntegerOrUnset = (n) => !n || Number.isInteger(n);
var sumObjectNanos = (obj) => {
  if (!isIntegerOrUnset(obj.weeks) || !isIntegerOrUnset(obj.days) || !isIntegerOrUnset(obj.hours) || !isIntegerOrUnset(obj.minutes) || !isIntegerOrUnset(obj.seconds) || !isIntegerOrUnset(obj.milliseconds) || !isIntegerOrUnset(obj.microseconds) || !isIntegerOrUnset(obj.nanoseconds))
    return;
  let nanos = bigint0;
  if (obj.weeks)
    nanos += BigInt(obj.weeks) * bigintNanosPerWeek;
  if (obj.days)
    nanos += BigInt(obj.days) * bigintNanosPerDay;
  if (obj.hours)
    nanos += BigInt(obj.hours) * bigintNanosPerHour;
  if (obj.minutes)
    nanos += BigInt(obj.minutes) * bigintNanosPerMinute;
  if (obj.seconds)
    nanos += BigInt(obj.seconds) * bigint1e9;
  if (obj.milliseconds)
    nanos += BigInt(obj.milliseconds) * bigint1e6;
  if (obj.microseconds)
    nanos += BigInt(obj.microseconds) * bigint1e3;
  if (obj.nanoseconds)
    nanos += BigInt(obj.nanoseconds);
  return nanos;
};
var invalid = (input) => {
  throw new Error(`Invalid Input: ${input}`);
};
var zeroDurationValue = {
  _tag: "Millis",
  millis: 0
};
var infinityDurationValue = {
  _tag: "Infinity"
};
var negativeInfinityDurationValue = {
  _tag: "NegativeInfinity"
};
var DurationProto = {
  [TypeId4]: TypeId4,
  [symbol]() {
    switch (this.value._tag) {
      case "Millis":
        return hash(roundMillisToNanos(this.value.millis));
      case "Nanos":
        return hash(this.value.nanos);
      default:
        return structure(this.value);
    }
  },
  [symbol2](that) {
    return isDuration(that) && equals2(this, that);
  },
  toString() {
    switch (this.value._tag) {
      case "Infinity":
        return "Infinity";
      case "NegativeInfinity":
        return "-Infinity";
      case "Nanos":
        return `${this.value.nanos} nanos`;
      case "Millis":
        return `${this.value.millis} millis`;
    }
  },
  toJSON() {
    switch (this.value._tag) {
      case "Millis":
        return {
          _id: "Duration",
          _tag: "Millis",
          millis: this.value.millis
        };
      case "Nanos":
        return {
          _id: "Duration",
          _tag: "Nanos",
          nanos: String(this.value.nanos)
        };
      case "Infinity":
        return {
          _id: "Duration",
          _tag: "Infinity"
        };
      case "NegativeInfinity":
        return {
          _id: "Duration",
          _tag: "NegativeInfinity"
        };
    }
  },
  [NodeInspectSymbol]() {
    return this.toJSON();
  },
  pipe() {
    return pipeArguments(this, arguments);
  }
};
var make3 = (input) => {
  const duration = Object.create(DurationProto);
  if (typeof input === "number") {
    if (isNaN(input) || input === 0 || Object.is(input, -0)) {
      duration.value = zeroDurationValue;
    } else if (!Number.isFinite(input)) {
      duration.value = input > 0 ? infinityDurationValue : negativeInfinityDurationValue;
    } else if (!Number.isInteger(input)) {
      duration.value = {
        _tag: "Nanos",
        nanos: roundMillisToNanos(input)
      };
    } else {
      duration.value = {
        _tag: "Millis",
        millis: input
      };
    }
  } else if (input === bigint0) {
    duration.value = zeroDurationValue;
  } else {
    duration.value = {
      _tag: "Nanos",
      nanos: input
    };
  }
  return duration;
};
var isDuration = (u) => hasProperty2(u, TypeId4);
var isZero = (self) => {
  switch (self.value._tag) {
    case "Millis":
      return self.value.millis === 0;
    case "Nanos":
      return self.value.nanos === bigint0;
    case "Infinity":
    case "NegativeInfinity":
      return false;
  }
};
var isNegative = (self) => {
  switch (self.value._tag) {
    case "Millis":
      return self.value.millis < 0;
    case "Nanos":
      return self.value.nanos < bigint0;
    case "NegativeInfinity":
      return true;
    case "Infinity":
      return false;
  }
};
var abs = (self) => {
  switch (self.value._tag) {
    case "Infinity":
    case "NegativeInfinity":
      return infinity;
    case "Millis":
      return self.value.millis < 0 ? make3(-self.value.millis) : self;
    case "Nanos":
      return self.value.nanos < bigint0 ? make3(-self.value.nanos) : self;
  }
};
var zero = /* @__PURE__ */ make3(0);
var infinity = /* @__PURE__ */ make3(Infinity);
var negativeInfinity = /* @__PURE__ */ make3(-Infinity);
var nanos = (nanos) => make3(nanos);
var millis = (millis) => make3(millis);
var toMillis = (self) => match2(fromInputUnsafe(self), {
  onMillis: identity,
  onNanos: (nanos) => nanosToUnit(nanos, 1e6),
  onInfinity: () => Infinity,
  onNegativeInfinity: () => -Infinity
});
var toNanosUnsafe = (input) => {
  const self = fromInputUnsafe(input);
  switch (self.value._tag) {
    case "Infinity":
    case "NegativeInfinity":
      throw new Error("Cannot convert infinite duration to nanos");
    case "Nanos":
      return self.value.nanos;
    case "Millis":
      return roundMillisToNanos(self.value.millis);
  }
};
var match2 = /* @__PURE__ */ dual(2, (self, options) => {
  switch (self.value._tag) {
    case "Millis":
      return options.onMillis(self.value.millis);
    case "Nanos":
      return options.onNanos(self.value.nanos);
    case "Infinity":
      return options.onInfinity();
    case "NegativeInfinity":
      return (options.onNegativeInfinity ?? options.onInfinity)();
  }
});
var matchPair = /* @__PURE__ */ dual(3, (self, that, options) => {
  if (self.value._tag === "Infinity" || self.value._tag === "NegativeInfinity" || that.value._tag === "Infinity" || that.value._tag === "NegativeInfinity")
    return options.onInfinity(self, that);
  if (self.value._tag === "Millis") {
    return that.value._tag === "Millis" ? options.onMillis(self.value.millis, that.value.millis) : options.onNanos(toNanosUnsafe(self), that.value.nanos);
  } else {
    return options.onNanos(self.value.nanos, toNanosUnsafe(that));
  }
});
var Equivalence = (self, that) => matchPair(self, that, {
  onMillis: (self, that) => self === that,
  onNanos: (self, that) => self === that,
  onInfinity: (self, that) => self.value._tag === that.value._tag
});
var equals2 = /* @__PURE__ */ dual(2, (self, that) => Equivalence(self, that));
var parts = (self) => {
  if (self.value._tag === "Infinity") {
    return {
      days: Infinity,
      hours: Infinity,
      minutes: Infinity,
      seconds: Infinity,
      millis: Infinity,
      nanos: Infinity
    };
  }
  if (self.value._tag === "NegativeInfinity") {
    return {
      days: -Infinity,
      hours: -Infinity,
      minutes: -Infinity,
      seconds: -Infinity,
      millis: -Infinity,
      nanos: -Infinity
    };
  }
  const n = toNanosUnsafe(self);
  const neg = n < bigint0;
  const a = neg ? -n : n;
  const ms = a / bigint1e6;
  const sec = ms / bigint1e3;
  const min = sec / bigint60;
  const hr = min / bigint60;
  const d = hr / bigint24;
  const sign = neg ? -1 : 1;
  return {
    days: sign * Number(d),
    hours: sign * Number(hr % bigint24),
    minutes: sign * Number(min % bigint60),
    seconds: sign * Number(sec % bigint60),
    millis: sign * Number(ms % bigint1e3),
    nanos: sign * Number(a % bigint1e6)
  };
};
var format2 = (self) => {
  if (self.value._tag === "Infinity") {
    return "Infinity";
  }
  if (self.value._tag === "NegativeInfinity") {
    return "-Infinity";
  }
  if (isZero(self)) {
    return "0";
  }
  if (isNegative(self)) {
    return "-" + format2(abs(self));
  }
  const fragments = parts(self);
  const pieces = [];
  if (fragments.days !== 0) {
    pieces.push(`${fragments.days}d`);
  }
  if (fragments.hours !== 0) {
    pieces.push(`${fragments.hours}h`);
  }
  if (fragments.minutes !== 0) {
    pieces.push(`${fragments.minutes}m`);
  }
  if (fragments.seconds !== 0) {
    pieces.push(`${fragments.seconds}s`);
  }
  if (fragments.millis !== 0) {
    pieces.push(`${fragments.millis}ms`);
  }
  if (fragments.nanos !== 0) {
    pieces.push(`${fragments.nanos}ns`);
  }
  return pieces.join(" ");
};

var defaultScheduler;
var getDefaultScheduler = () => defaultScheduler ??= new MixedScheduler;
var setMicrotask = (f) => {
  let cancelled = false;
  Promise.resolve().then(() => {
    if (!cancelled)
      f();
  });
  return () => {
    cancelled = true;
  };
};
var postTask = (scheduler, f) => {
  let cancelled = false;
  scheduler.postTask(() => {
    if (cancelled)
      return;
    try {
      f();
    } catch (error) {
      setTimeout(() => {
        throw error;
      }, 0);
    }
  });
  return () => {
    cancelled = true;
  };
};
var channel;
var makeChannel = () => {
  const tasks = [];
  const {
    port1,
    port2
  } = new MessageChannel;
  port1.onmessage = () => tasks.shift()();
  return {
    postTask(task) {
      port2.postMessage(0);
      tasks.push(task);
    }
  };
};
var setTimer = typeof globalThis.setImmediate === "function" ? (f) => {
  const timer = globalThis.setImmediate(f);
  return () => globalThis.clearImmediate(timer);
} : (f) => {
  const scheduler = globalThis.scheduler;
  if (typeof scheduler?.postTask === "function")
    return postTask(scheduler, f);
  if ("onmessage" in globalThis && typeof MessageChannel === "function") {
    return postTask(channel ??= makeChannel(), f);
  }
  const timer = setTimeout(f, 0);
  return () => clearTimeout(timer);
};
var setImmediate = (f) => {
  try {
    return setTimer(f);
  } catch {
    return setMicrotask(f);
  }
};

class MixedScheduler {
  executionMode;
  setImmediate;
  constructor(executionMode = "async", setImmediateFn) {
    this.executionMode = executionMode;
    this.setImmediate = setImmediateFn ?? (executionMode === "sync" ? setMicrotask : setImmediate);
  }
  shouldYield(fiber) {
    return fiber.currentOpCount >= fiber.cache.maxOpsBeforeYield;
  }
  makeDispatcher() {
    return new MixedSchedulerDispatcher(this.setImmediate);
  }
}

class MixedSchedulerDispatcher {
  buckets = [];
  running = undefined;
  setImmediate;
  constructor(setImmediateFn) {
    this.setImmediate = setImmediateFn;
  }
  scheduleTask(task, priority) {
    const buckets = this.buckets;
    let index = 0;
    while (index < buckets.length && buckets[index][0] < priority)
      index++;
    if (index === buckets.length) {
      buckets.push([priority, [task]]);
    } else if (buckets[index][0] === priority) {
      buckets[index][1].push(task);
    } else {
      buckets.splice(index, 0, [priority, [task]]);
    }
    this.running ??= this.setImmediate(this.afterScheduled);
  }
  afterScheduled = () => {
    this.running = undefined;
    this.runTasks();
  };
  runTasks() {
    const buckets = this.buckets;
    this.buckets = [];
    for (let i = 0;i < buckets.length; i++) {
      const toRun = buckets[i][1];
      for (let j = 0;j < toRun.length; j++) {
        toRun[j]();
      }
    }
  }
  flush() {
    while (this.buckets.length > 0) {
      this.running?.();
      this.running = undefined;
      this.runTasks();
    }
  }
}

var TaggedError2 = TaggedError;

var EncodingErrorTypeId = "~effect/encoding/EncodingError";

class EncodingError extends (/* @__PURE__ */ TaggedError2("EncodingError")) {
  [EncodingErrorTypeId] = EncodingErrorTypeId;
}

var random2 = (length) => {
  switch (length) {
    case 16:
      return random16();
    case 32:
      return random32();
    default: {
      let result = "";
      for (let i = length >>> 3;i > 0; i--) {
        result += random8();
      }
      return result;
    }
  }
};
var hexCharCodes = /* @__PURE__ */ Uint8Array.from("0123456789abcdef", (c) => c.charCodeAt(0));
var randomWord = () => Math.random() * 4294967296 >>> 0;
var random8 = () => {
  const a = randomWord();
  return String.fromCharCode(hexCharCodes[a >>> 28], hexCharCodes[a >>> 24 & 15], hexCharCodes[a >>> 20 & 15], hexCharCodes[a >>> 16 & 15], hexCharCodes[a >>> 12 & 15], hexCharCodes[a >>> 8 & 15], hexCharCodes[a >>> 4 & 15], hexCharCodes[a & 15]);
};
var random16 = () => {
  const a = randomWord();
  const b = randomWord();
  return String.fromCharCode(hexCharCodes[a >>> 28], hexCharCodes[a >>> 24 & 15], hexCharCodes[a >>> 20 & 15], hexCharCodes[a >>> 16 & 15], hexCharCodes[a >>> 12 & 15], hexCharCodes[a >>> 8 & 15], hexCharCodes[a >>> 4 & 15], hexCharCodes[a & 15], hexCharCodes[b >>> 28], hexCharCodes[b >>> 24 & 15], hexCharCodes[b >>> 20 & 15], hexCharCodes[b >>> 16 & 15], hexCharCodes[b >>> 12 & 15], hexCharCodes[b >>> 8 & 15], hexCharCodes[b >>> 4 & 15], hexCharCodes[b & 15]);
};
var random32 = () => {
  const a = randomWord();
  const b = randomWord();
  const c = randomWord();
  const d = randomWord();
  return String.fromCharCode(hexCharCodes[a >>> 28], hexCharCodes[a >>> 24 & 15], hexCharCodes[a >>> 20 & 15], hexCharCodes[a >>> 16 & 15], hexCharCodes[a >>> 12 & 15], hexCharCodes[a >>> 8 & 15], hexCharCodes[a >>> 4 & 15], hexCharCodes[a & 15], hexCharCodes[b >>> 28], hexCharCodes[b >>> 24 & 15], hexCharCodes[b >>> 20 & 15], hexCharCodes[b >>> 16 & 15], hexCharCodes[b >>> 12 & 15], hexCharCodes[b >>> 8 & 15], hexCharCodes[b >>> 4 & 15], hexCharCodes[b & 15], hexCharCodes[c >>> 28], hexCharCodes[c >>> 24 & 15], hexCharCodes[c >>> 20 & 15], hexCharCodes[c >>> 16 & 15], hexCharCodes[c >>> 12 & 15], hexCharCodes[c >>> 8 & 15], hexCharCodes[c >>> 4 & 15], hexCharCodes[c & 15], hexCharCodes[d >>> 28], hexCharCodes[d >>> 24 & 15], hexCharCodes[d >>> 20 & 15], hexCharCodes[d >>> 16 & 15], hexCharCodes[d >>> 12 & 15], hexCharCodes[d >>> 8 & 15], hexCharCodes[d >>> 4 & 15], hexCharCodes[d & 15]);
};

var ParentSpanKey2 = "effect/Tracer/ParentSpan";

class ParentSpan extends (/* @__PURE__ */ Service()(ParentSpanKey2)) {
}
var make4 = (options) => options;
var DisablePropagation = /* @__PURE__ */ Reference("effect/Tracer/DisablePropagation", {
  defaultValue: constFalse
});
var CurrentTraceLevel = /* @__PURE__ */ Reference("effect/Tracer/CurrentTraceLevel", {
  defaultValue: () => "Info"
});
var MinimumTraceLevel = /* @__PURE__ */ Reference("effect/Tracer/MinimumTraceLevel", {
  defaultValue: () => "All"
});
var nativeTracer = /* @__PURE__ */ make4({
  span: (options) => new NativeSpan(options)
});

class NativeSpan {
  _tag = "Span";
  sampled;
  name;
  parent;
  annotations;
  links;
  startTime;
  kind;
  status;
  _traceId = undefined;
  _spanId = undefined;
  _attributes = undefined;
  _events = undefined;
  constructor(options) {
    this.name = options.name;
    this.parent = options.parent;
    this.annotations = options.annotations;
    this.links = options.links;
    this.startTime = options.startTime;
    this.kind = options.kind;
    this.sampled = options.sampled;
    this.status = {
      _tag: "Started",
      startTime: options.startTime
    };
  }
  get traceId() {
    return this._traceId ??= getOrUndefined(this.parent)?.traceId ?? random2(32);
  }
  get spanId() {
    return this._spanId ??= random2(16);
  }
  get attributes() {
    return this._attributes ??= new Map;
  }
  get events() {
    return this._events ??= [];
  }
  end(endTime, exit) {
    if (this.status._tag === "Ended")
      return;
    this.status = {
      _tag: "Ended",
      endTime,
      exit,
      startTime: this.status.startTime
    };
  }
  attribute(key, value) {
    if (this.status._tag === "Ended")
      return;
    this.attributes.set(key, value);
  }
  event(name, startTime, attributes) {
    if (this.status._tag === "Ended")
      return;
    this.events.push([name, startTime, attributes ?? {}]);
  }
  addLinks(links) {
    if (this.status._tag === "Ended")
      return;
    this.links.push(...links);
  }
}

var CurrentStackFrame = /* @__PURE__ */ Reference(CurrentStackFrameKey, {
  defaultValue: constUndefined
});
var TracerTimingEnabled = /* @__PURE__ */ Reference("effect/References/TracerTimingEnabled", {
  defaultValue: constTrue
});
var TracerSpanAnnotations = /* @__PURE__ */ Reference("effect/References/TracerSpanAnnotations", {
  defaultValue: () => ({})
});
var TracerSpanLinks = /* @__PURE__ */ Reference("effect/References/TracerSpanLinks", {
  defaultValue: () => []
});
var CurrentLogAnnotations = /* @__PURE__ */ Reference("effect/References/CurrentLogAnnotations", {
  defaultValue: () => ({})
});
var UnhandledLogLevel = /* @__PURE__ */ Reference("effect/References/UnhandledLogLevel", {
  defaultValue: () => "Error"
});
var CurrentLogSpans = /* @__PURE__ */ Reference("effect/References/CurrentLogSpans", {
  defaultValue: () => []
});

var makeStackCleaner = (line) => (stack) => {
  let cache;
  return () => {
    if (cache !== undefined)
      return cache;
    const trace = stack();
    if (!trace)
      return;
    const lines = trace.split(`
`);
    if (lines[line] !== undefined) {
      cache = lines[line].trim();
      return cache;
    }
  };
};

class Interrupt extends ReasonBase {
  constructor(fiberId, annotations = constEmptyAnnotations) {
    super("Interrupt", annotations, "Interrupted");
    this.fiberId = fiberId;
  }
  toString() {
    return `Interrupt(${this.fiberId})`;
  }
  toJSON() {
    return {
      _tag: "Interrupt",
      fiberId: this.fiberId
    };
  }
  [symbol2](that) {
    return isInterruptReason(that) && this.fiberId === that.fiberId && this.annotations === that.annotations;
  }
  [symbol]() {
    return string(`${this._tag}:${this.fiberId}`);
  }
}
var causeInterrupt = (fiberId) => new CauseImpl([new Interrupt(fiberId)]);
var hasFails = (self) => self.reasons.some(isFailReason);
var findError = (self) => {
  for (let i = 0;i < self.reasons.length; i++) {
    const reason = self.reasons[i];
    if (reason._tag === "Fail") {
      return succeed2(reason.error);
    }
  }
  return fail2(self);
};
var hasDies = (self) => self.reasons.some(isDieReason);
var causeElectDefects = (self) => hasDies(self) && hasFails(self) ? causeFromReasons(self.reasons.map((reason) => reason._tag === "Fail" && !isDone(reason.error) ? new Die(reason.error, reason.annotations) : reason)) : self;
var findRecoverableError = (self) => hasDies(self) ? fail2(causeElectDefects(self)) : findError(self);
var hasInterrupts = (self) => self.reasons.some(isInterruptReason);
var hasInterruptsOnly = (self) => self.reasons.length > 0 && self.reasons.every(isInterruptReason);
var causeMap = /* @__PURE__ */ dual(2, (self, f) => {
  let hasFail = false;
  const failures = self.reasons.map((failure) => {
    if (isFailReason(failure)) {
      hasFail = true;
      return new Fail(f(failure.error), failure.annotations);
    }
    return failure;
  });
  return hasFail ? causeFromReasons(failures) : self;
});
var causeSquash = (self) => {
  let die;
  for (const reason of self.reasons) {
    if (reason._tag === "Fail")
      return reason.error;
    if (reason._tag === "Die")
      die ??= reason;
  }
  if (die !== undefined)
    return die.defect;
  if (self.reasons.length > 0)
    return new globalThis.Error("All fibers interrupted without error");
  return new globalThis.Error("Empty cause");
};
var causePrettyErrors = (self, options) => {
  const errors = [];
  const interrupts = [];
  if (self.reasons.length === 0)
    return errors;
  const prevStackLimit = getStackTraceLimit();
  if (prevStackLimit !== 0)
    setStackTraceLimit(1);
  try {
    for (const failure of self.reasons) {
      if (failure._tag === "Interrupt") {
        interrupts.push(failure);
        continue;
      }
      errors.push(causePrettyError(failure._tag === "Die" ? failure.defect : failure.error, failure.annotations, options));
    }
    if (errors.length === 0) {
      const cause = new Error("The fiber was interrupted by:");
      cause.name = "InterruptCause";
      cause.stack = interruptCauseStack(cause, interrupts);
      const error = new globalThis.Error("All fibers interrupted without error", {
        cause
      });
      error.name = "InterruptError";
      error.stack = `${error.name}: ${error.message}`;
      errors.push(causePrettyError(error, interrupts[0].annotations, options));
    }
  } finally {
    if (prevStackLimit !== 0)
      setStackTraceLimit(prevStackLimit);
  }
  return errors;
};
var causePrettyError = (original, annotations, options, seen = new Set) => {
  const kind = typeof original;
  let error;
  if (original && kind === "object") {
    seen.add(original);
    const cause = original.cause;
    error = new globalThis.Error(causePrettyMessage(original), {
      cause: cause !== undefined && !seen.has(cause) ? causePrettyError(cause, undefined, undefined, seen) : undefined
    });
    if (typeof original.name === "string") {
      error.name = original.name;
    }
    if (typeof original.stack === "string") {
      error.stack = cleanErrorStack(original.stack, error, annotations);
    } else {
      const stack = `${error.name}: ${error.message}`;
      error.stack = annotations ? addStackAnnotations(stack, annotations) : stack;
    }
    if (options?.includeCauseInStack) {
      error.stack = renderPrettyError(error);
    }
    for (const key of Object.keys(original)) {
      if (!(key in error)) {
        error[key] = original[key];
      }
    }
  } else {
    error = new globalThis.Error(!original ? `Unknown error: ${original}` : kind === "string" ? original : formatJson(original));
    const stack = `${error.name}: ${error.message}`;
    error.stack = annotations ? addStackAnnotations(stack, annotations) : stack;
  }
  return error;
};
var causePrettyMessage = (u) => {
  if (typeof u.message === "string") {
    return u.message;
  } else if (typeof u.toString === "function" && u.toString !== Object.prototype.toString && u.toString !== Array.prototype.toString) {
    try {
      return u.toString();
    } catch {}
  }
  return formatJson(u);
};
var locationRegExp = /\((.*)\)/g;
var cleanErrorStack = (stack, error, annotations) => {
  const message = `${error.name}: ${error.message}`;
  const lines = (stack.startsWith(message) ? stack.slice(message.length) : stack).split(`
`);
  const out = [message];
  for (let i = 1;i < lines.length; i++) {
    if (/Generator\.next|~effect\/(?:Effect|Utils)/.test(lines[i])) {
      break;
    }
    out.push(lines[i]);
  }
  return annotations ? addStackAnnotations(out.join(`
`), annotations) : out.join(`
`);
};
var addStackAnnotations = (stack, annotations) => {
  const frame = annotations?.get(StackTraceKey);
  if (frame) {
    stack = `${stack}
${currentStackTrace(frame)}`;
  }
  return stack;
};
var interruptCauseStack = (error, interrupts) => {
  const out = [`${error.name}: ${error.message}`];
  for (const current of interrupts) {
    const fiberId = current.fiberId !== undefined ? `#${current.fiberId}` : "unknown";
    const frame = current.annotations.get(InterruptorStackTrace.key);
    out.push(`    at fiber (${fiberId})`);
    if (frame)
      out.push(currentStackTrace(frame));
  }
  return out.join(`
`);
};
var currentStackTrace = (frame) => {
  const out = [];
  let current = frame;
  let i = 0;
  while (current && i < 10) {
    const stack = current.stack();
    if (stack) {
      const locationMatchAll = stack.matchAll(locationRegExp);
      let match = false;
      for (const [, location] of locationMatchAll) {
        match = true;
        out.push(`    at ${current.name} (${location})`);
      }
      if (!match) {
        out.push(`    at ${current.name} (${stack.replace(/^at /, "")})`);
      }
    } else {
      out.push(`    at ${current.name}`);
    }
    current = current.parent;
    i++;
  }
  return out.join(`
`);
};
var causePretty = (cause) => causePrettyErrors(cause).map(renderPrettyError).join(`
`);
var renderPrettyError = (e) => e.cause ? `${e.stack} {
${renderErrorCause(e.cause, "  ")}
}` : e.stack;
var renderErrorCause = (cause, prefix) => {
  const lines = cause.stack.split(`
`);
  let stack = `${prefix}[cause]: ${lines[0]}`;
  for (let i = 1, len = lines.length;i < len; i++) {
    stack += `
${prefix}${lines[i]}`;
  }
  if (cause.cause) {
    stack += ` {
${renderErrorCause(cause.cause, `${prefix}  `)}
${prefix}}`;
  }
  return stack;
};
var FiberTypeId = "~effect/Fiber";
var fiberVariance = {
  _A: identity,
  _E: identity
};
var nextFiberId = 0;
var AsyncResource = /* @__PURE__ */ (() => {
  try {
    return globalThis.process?.getBuiltinModule?.("node:async_hooks")?.AsyncResource;
  } catch {
    return;
  }
})();
var captureAsyncContext = () => AsyncResource === undefined ? undefined : new AsyncResource("effect/Fiber");
var getCurrentFiber = () => globalThis[currentFiberTypeId];

class FiberImpl {
  constructor(context, interruptible = true, parent) {
    this.setContext(context);
    this.id = ++nextFiberId;
    this.currentOpCount = 0;
    this.interruptible = interruptible;
    this._stack = [];
    this._observers = undefined;
    this._exit = undefined;
    this._children = undefined;
    this._interruptedCause = undefined;
    this._yielded = undefined;
    this._autoYielded = false;
    this._running = false;
    this._deferredInterrupt = false;
    this._parent = undefined;
    this._asyncContext = undefined;
    this.cache.runtimeMetrics?.recordFiberStart(this.context);
    this.supervisor = this.cache.supervisor;
    this.supervisor?.onStart(this, parent);
  }
  get [FiberTypeId]() {
    return fiberVariance;
  }
  get currentDispatcher() {
    return this._dispatcher ??= this.cache.scheduler.makeDispatcher();
  }
  getRef(ref) {
    return getReferenceUnsafe(this.context, ref);
  }
  addObserver(cb) {
    if (this._exit) {
      cb(this._exit);
      return constVoid;
    }
    (this._observers ??= []).push(cb);
    return () => this.removeObserver(cb);
  }
  removeObserver(cb) {
    if (this._exit || this._observers === undefined)
      return;
    const index = this._observers.indexOf(cb);
    if (index >= 0) {
      this._observers.splice(index, 1);
    }
  }
  interruptUnsafe(fiberId, annotations) {
    if (this._exit) {
      return;
    }
    let cause = causeInterrupt(fiberId);
    if (this.cache.stackFrame) {
      cause = causeAnnotateMap(cause, new Map([[StackTraceKey, this.cache.stackFrame]]));
    }
    if (annotations) {
      cause = causeAnnotateMap(cause, annotations.mapUnsafe);
    }
    this._interruptedCause = this._interruptedCause ? causeAddInterrupts(this._interruptedCause, cause) : cause;
    if (this.interruptible) {
      if (this._running) {
        this._deferredInterrupt = true;
      } else {
        this.evaluate(failCause(this._interruptedCause));
      }
    }
  }
  pollUnsafe() {
    return this._exit;
  }
  evaluate(effect) {
    if (this._exit) {
      return;
    } else if (this._asyncContext !== undefined) {
      const asyncContext = this._asyncContext;
      this._asyncContext = undefined;
      let entered = false;
      try {
        return asyncContext.runInAsyncScope(() => {
          entered = true;
          return this.evaluate(effect);
        });
      } catch (error) {
        if (entered)
          throw error;
      } finally {
        asyncContext.emitDestroy();
      }
      return this.evaluate(effect);
    } else if (this._yielded !== undefined) {
      const yielded = this._yielded;
      this._yielded = undefined;
      yielded();
    }
    const exit = this.runLoop(effect);
    if (exit === Yield) {
      this._asyncContext = captureAsyncContext();
      return;
    }
    const interruptChildren = fiberMiddleware.interruptChildren && fiberMiddleware.interruptChildren(this, exit);
    if (interruptChildren !== undefined) {
      this.interruptible = false;
      return this.evaluate(interruptChildren);
    }
    this._exit = exit;
    this.cache.runtimeMetrics?.recordFiberEnd(this.context, exit);
    if (this._parent) {
      this._parent._children?.delete(this);
      this._parent = undefined;
    }
    this.supervisor?.onEnd(this, exit);
    if (this._observers !== undefined) {
      const observers = this._observers;
      this._observers = undefined;
      for (let i = 0;i < observers.length; i++) {
        observers[i](exit);
      }
    }
    this._children = undefined;
    this.context = empty();
    const cache = this.cache;
    if (cache.span !== undefined || cache.stackFrame !== undefined) {
      this.cache = {
        ...cache,
        span: undefined,
        stackFrame: undefined
      };
    }
  }
  runLoop(effect) {
    const prevFiber = globalThis[currentFiberTypeId];
    globalThis[currentFiberTypeId] = this;
    const prevRunning = this._running;
    this._running = true;
    let yielding = false;
    let resuming = this._autoYielded;
    this._autoYielded = false;
    let current = effect;
    this.currentOpCount = resuming ? 1 : 0;
    try {
      while (true) {
        try {
          if (this._deferredInterrupt) {
            this._deferredInterrupt = false;
            current = failCause(this._interruptedCause);
          }
          this.currentOpCount++;
          const cache = this.cache;
          if (!resuming && !yielding && !cache.preventYield && cache.scheduler.shouldYield(this)) {
            yielding = true;
            current = this.yieldNow(current, 0, true);
          } else {
            resuming = false;
            current = cache.tracerContext ? cache.tracerContext(current, this) : current[evaluate](this);
          }
          if (current === Yield) {
            const yielded = this._yielded;
            if (ExitTypeId in yielded) {
              this._deferredInterrupt = false;
              this._yielded = undefined;
              return yielded;
            } else if (this._deferredInterrupt) {
              this._yielded = undefined;
              yielded();
              continue;
            }
            return Yield;
          }
        } catch (error) {
          if (!hasProperty(current, evaluate)) {
            this._stack.length = 0;
            return exitDie(`Fiber.runLoop: Not a valid effect: ${String(current)}`);
          }
          current = exitDie(error);
        }
      }
    } finally {
      this._running = prevRunning;
      globalThis[currentFiberTypeId] = prevFiber;
    }
  }
  getCont(symbol) {
    if (this._deferredInterrupt) {
      this._deferredInterrupt = false;
      return deferredInterruptCont;
    }
    while (true) {
      const op = this._stack.pop();
      if (!op)
        return;
      const all = op[contAll];
      if (all !== undefined) {
        const cont = all.call(op, this);
        if (cont) {
          cont[symbol] = cont;
          return cont;
        }
      }
      if (op[symbol])
        return op;
    }
  }
  succeedWith(value) {
    if ((++this.currentOpCount & maxInlineSteps - 1) === 0) {
      return exitSucceed(value);
    }
    const cont = this.getCont(contA);
    return cont ? cont[contA](value, this) : this.yieldWith(exitSucceed(value));
  }
  yieldWith(value) {
    this._yielded = value;
    return Yield;
  }
  yieldNow(effect, priority = 0, automatic = false, dispatcher = this.currentDispatcher) {
    let resumed = false;
    dispatcher.scheduleTask(() => {
      if (resumed)
        return;
      this._autoYielded = automatic;
      this.evaluate(effect);
    }, priority);
    return this.yieldWith(() => {
      resumed = true;
    });
  }
  children() {
    return this._children ??= new Set;
  }
  pipe() {
    return pipeArguments(this, arguments);
  }
  setContext(context) {
    const previous = this.context;
    this.context = context;
    if (previous !== undefined && hasSameCache(previous, context))
      return;
    const root = context.cacheRoot;
    const cache = root._fiberCache ??= deriveFiberContextCache(previous, context) ?? makeFiberContextCache(context);
    if (this.cache?.scheduler !== cache.scheduler) {
      this._dispatcher = undefined;
    }
    this.cache = cache;
  }
  get currentSpanLocal() {
    const span = this.cache.span;
    return span?._tag === "Span" ? span : undefined;
  }
}
var deriveFiberContextCache = (previous, context) => {
  const overlay = context.overlay;
  const cache = previous?.cacheRoot._fiberCache;
  if (cache === undefined || overlay === undefined || overlay.parent !== previous.overlay || context.base !== previous.base)
    return;
  if (overlay.key === ParentSpanKey)
    return {
      ...cache,
      span: overlay.value
    };
  if (overlay.key === CurrentStackFrameKey)
    return {
      ...cache,
      stackFrame: overlay.value
    };
};
var makeFiberContextCache = (context) => {
  const get = (key) => getOrUndefinedUnsafe(context, key);
  const currentTracer = get(TracerKey);
  return {
    scheduler: get(SchedulerKey) ?? getDefaultScheduler(),
    tracer: currentTracer,
    tracerContext: currentTracer?.["context"],
    tracerEnabled: get(TracerEnabledKey) ?? defaultTracerEnabled,
    span: get(ParentSpanKey),
    logLevel: get(CurrentLogLevelKey) ?? defaultCurrentLogLevel,
    minimumLogLevel: get(MinimumLogLevelKey) ?? defaultMinimumLogLevel,
    stackFrame: get(CurrentStackFrameKey),
    runtimeMetrics: get(FiberRuntimeMetricsKey),
    supervisor: get(SupervisorKey),
    maxOpsBeforeYield: get(MaxOpsBeforeYieldKey) ?? defaultMaxOpsBeforeYield,
    preventYield: get(PreventSchedulerYieldKey) ?? defaultPreventSchedulerYield
  };
};
var deferredInterruptCont = {
  [contA](_value, fiber) {
    return failCause(fiber._interruptedCause);
  },
  [contE](_cause, fiber) {
    return failCause(fiber._interruptedCause);
  }
};
var maxInlineSteps = 32;
var fiberMiddleware = {
  interruptChildren: undefined
};
var fiberStackAnnotations = (fiber) => {
  if (!fiber.cache.stackFrame)
    return;
  const annotations = new Map;
  annotations.set(InterruptorStackTrace.key, fiber.cache.stackFrame);
  return makeUnsafe(annotations);
};
var fiberAwaitAll = (self) => suspend(() => {
  const fibers = Array.from(self);
  return callbackNoSignal((resume) => {
    const exits = [];
    let cancel = undefined;
    function loop() {
      while (exits.length < fibers.length) {
        const fiber = fibers[exits.length];
        if (fiber._exit) {
          exits.push(fiber._exit);
          continue;
        }
        cancel = fiber.addObserver((exit) => {
          exits.push(exit);
          loop();
        });
        return;
      }
      resume(succeed3(exits));
    }
    loop();
    return sync(() => cancel?.());
  }, fibers);
});
var fiberInterruptAll = (fibers) => withFiber((parent) => {
  const annotations = fiberStackAnnotations(parent);
  let fiberArr = empty2();
  for (const fiber of fibers) {
    fiber.interruptUnsafe(parent.id, annotations);
    fiberArr.push(fiber);
  }
  return asVoid(fiberAwaitAll(fiberArr));
});
var succeed3 = exitSucceed;
var failCause = exitFailCause;
var fail3 = exitFail;
var sync = /* @__PURE__ */ makePrimitive({
  op: "Sync",
  [evaluate](fiber) {
    const thunk = this[args];
    const value = thunk();
    const cont = fiber.getCont(contA);
    return cont ? cont[contA](value, fiber) : fiber.yieldWith(exitSucceed(value));
  }
});
var suspend = /* @__PURE__ */ makePrimitive({
  op: "Suspend",
  [evaluate](_fiber) {
    const thunk = this[args];
    return thunk();
  }
});
var fromResult = /* @__PURE__ */ match({
  onFailure: fail3,
  onSuccess: succeed3
});
var yieldNowWith = /* @__PURE__ */ makePrimitive({
  op: "Yield",
  [evaluate](fiber) {
    return fiber.yieldNow(exitVoid, this[args] ?? 0);
  }
});
var yieldNow = /* @__PURE__ */ yieldNowWith(0);
var succeedSome = (a) => succeed3(some2(a));
var failCauseSync = (evaluate) => suspend(() => failCause(evaluate()));
var die = (defect) => exitDie(defect);
var void_ = /* @__PURE__ */ succeed3(undefined);
var try_2 = (options) => {
  const evaluate = typeof options === "function" ? options : options.try;
  const catcher = typeof options === "function" ? (cause) => new UnknownError(cause, "An error occurred in Effect.try") : options.catch;
  return suspend(() => {
    try {
      return succeed3(evaluate());
    } catch (err) {
      return fail3(catcher(err));
    }
  });
};
var promise = (evaluate) => callbackOptions(function(resume, signal) {
  evaluate(signal).then((a) => resume(succeed3(a)), (e) => resume(die(e)));
}, evaluate.length !== 0);
var tryPromise = (options) => {
  const f = typeof options === "function" ? options : options.try;
  const catcher = typeof options === "function" ? (cause) => new UnknownError(cause, "An error occurred in Effect.tryPromise") : options.catch;
  return callbackOptions(function(resume, signal) {
    const failWithCatch = (cause) => suspend(() => {
      try {
        return fail3(internalCall(() => catcher(cause)));
      } catch (err) {
        return die(err);
      }
    });
    try {
      f(signal).then((a) => resume(succeed3(a)), (e) => resume(failWithCatch(e)));
    } catch (err) {
      resume(failWithCatch(err));
    }
  }, f.length !== 0);
};
var callbackOptions = /* @__PURE__ */ function() {
  const Proto = /* @__PURE__ */ makePrimitiveProto({
    op: "Async",
    [evaluate](fiber) {
      let resumed = false;
      let yielded = false;
      const controller = this.withSignal ? new AbortController : undefined;
      const onCancel = this.register.call(fiber.cache.scheduler, (effect) => {
        if (resumed)
          return;
        resumed = true;
        if (yielded) {
          fiber.evaluate(effect);
        } else {
          yielded = effect;
        }
      }, controller?.signal);
      if (yielded !== false)
        return yielded;
      yielded = true;
      fiber.supervisor?.onBlock(fiber, this.blockedOn);
      fiber.yieldWith(() => {
        resumed = true;
        fiber.supervisor?.onUnblock(fiber);
      });
      const cancel = controller === undefined ? onCancel : suspend(() => {
        controller.abort();
        return onCancel ?? exitVoid;
      });
      if (cancel !== undefined)
        fiber._stack.push(asyncFinalizer(cancel));
      return Yield;
    }
  });
  const AsyncImpl = function(register, withSignal, blockedOn) {
    this.register = register;
    this.withSignal = withSignal;
    this.blockedOn = blockedOn;
  };
  AsyncImpl.prototype = Proto;
  return function(register, withSignal, blockedOn) {
    return new AsyncImpl(register, withSignal, blockedOn);
  };
}();
var asyncFinalizer = /* @__PURE__ */ makePrimitive({
  op: "AsyncFinalizer",
  [contAll](fiber) {
    if (fiber.interruptible) {
      fiber.interruptible = false;
      fiber._stack.push(setInterruptibleTrue);
    }
  },
  [contE](cause, _fiber) {
    return hasInterrupts(cause) ? new ContImpl(combineFinalizerCause(exitFailCause(cause), this[args]), returnPayload, failCause(cause)) : failCause(cause);
  }
});
var callback = (register, options) => callbackOptions(register, register.length >= 2, options?.blockedOn);
var callbackNoSignal = (register, blockedOn) => callbackOptions(register, false, blockedOn);
var never = /* @__PURE__ */ (() => {
  const self = /* @__PURE__ */ callback(constVoid);
  self.blockedOn = self;
  return self;
})();
var gen2 = (...args) => {
  if (args.length === 1) {
    const body = args[0];
    return suspend(() => fromIteratorUnsafe(body()));
  }
  const [options, body] = args;
  return suspend(() => fromIteratorUnsafe(body.call(options.self)));
};
var fnBody = (bodyOrOptions, pipeables) => typeof bodyOrOptions === "function" ? bodyOrOptions : pipeables.shift().bind(bodyOrOptions.self);
var fnUntraced = (bodyOrOptions, ...pipeables) => {
  const body = fnBody(bodyOrOptions, pipeables);
  const fn = pipeables.length === 0 ? function() {
    return suspend(() => fromIteratorUnsafe(body.apply(this, arguments)));
  } : function(...args) {
    let effect = suspend(() => fromIteratorUnsafe(body.apply(this, args)));
    for (let i = 0;i < pipeables.length; i++) {
      effect = pipeables[i](effect, ...args);
    }
    return effect;
  };
  return defineFunctionLength(body.length, fn);
};
var defineFunctionLength = (length, fn) => Object.defineProperty(fn, "length", {
  value: length,
  configurable: true
});
var fnStackCleaner = /* @__PURE__ */ makeStackCleaner(2);
var fn = function() {
  const nameFirst = typeof arguments[0] === "string";
  const curried = nameFirst || arguments.length === 1 && typeof arguments[0] === "object";
  const name = nameFirst ? arguments[0] : "Effect.fn";
  const options = nameFirst ? arguments[1] : curried ? arguments[0] : undefined;
  const prevLimit = getStackTraceLimit();
  let defError;
  if (prevLimit !== 0) {
    setStackTraceLimit(2);
    defError = new globalThis.Error;
    setStackTraceLimit(prevLimit);
  }
  if (curried) {
    return (body, ...pipeables) => makeFn(name, body, defError, pipeables, nameFirst, options);
  }
  return makeFn(name, arguments[0], defError, Array.prototype.slice.call(arguments, 1), nameFirst, options);
};
var makeFn = (name, bodyOrOptions, defError, pipeables, addSpan, options) => {
  const body = fnBody(bodyOrOptions, pipeables);
  const definitionName = `${name} (definition)`;
  const definitionStack = defError ? fnStackCleaner(() => defError.stack) : constUndefined;
  const definitionFrame = (prev) => ({
    name: definitionName,
    stack: definitionStack,
    parent: prev
  });
  const makeCallFrame = (callError) => (prev) => ({
    name,
    stack: callError ? fnStackCleaner(() => callError.stack) : constUndefined,
    parent: definitionFrame(prev)
  });
  const captureCallSite = options?.captureStackTrace !== false;
  return defineFunctionLength(body.length, function(...args) {
    let result = suspend(() => {
      const iter = body.apply(this, args);
      return isEffect(iter) ? iter : fromIteratorUnsafe(iter);
    });
    for (let i = 0;i < pipeables.length; i++) {
      result = pipeables[i](result, ...args);
    }
    if (!isEffect(result)) {
      return result;
    }
    let frame = definitionFrame;
    if (captureCallSite) {
      const prevLimit = getStackTraceLimit();
      let callError;
      if (prevLimit !== 0) {
        setStackTraceLimit(2);
        callError = new globalThis.Error;
        setStackTraceLimit(prevLimit);
      }
      frame = makeCallFrame(callError);
    }
    return addSpan ? withSpanAndFrame(result, name, options, frame) : updateService(result, CurrentStackFrame, frame);
  });
};
var fnUntracedEager = (bodyOrOptions, ...pipeables) => {
  const body = fnBody(bodyOrOptions, pipeables);
  return defineFunctionLength(body.length, pipeables.length === 0 ? function() {
    return fromIteratorEagerUnsafe(() => body.apply(this, arguments));
  } : function(...args) {
    let effect = fromIteratorEagerUnsafe(() => body.apply(this, args));
    for (const pipeable of pipeables) {
      effect = pipeable(effect, ...args);
    }
    return effect;
  });
};
var fromIteratorEagerUnsafe = (evaluate) => {
  try {
    const iterator = evaluate();
    let value = undefined;
    while (true) {
      const state = iterator.next(value);
      if (state.done) {
        return succeed3(state.value);
      }
      const primitive = state.value;
      if (primitive && primitive._tag === "Success") {
        value = primitive.value;
        continue;
      } else if (primitive && primitive._tag === "Failure") {
        return state.value;
      } else {
        let isFirstExecution = true;
        return suspend(() => {
          if (isFirstExecution) {
            isFirstExecution = false;
            return flatMap2(state.value, (value) => fromIteratorUnsafe(iterator, value));
          } else {
            return suspend(() => fromIteratorUnsafe(evaluate()));
          }
        });
      }
    }
  } catch (error) {
    return die(error);
  }
};
var fromIteratorUnsafe = /* @__PURE__ */ function() {
  const Proto = /* @__PURE__ */ makePrimitiveProto({
    op: "Iterator",
    [contA](value, fiber) {
      const iter = this.iterator;
      while (true) {
        const state = iter.next(value);
        if (state.done)
          return fiber.succeedWith(state.value);
        if (!effectIsExit(state.value)) {
          fiber._stack.push(this);
          return state.value;
        } else if (state.value._tag === "Failure") {
          return state.value;
        }
        value = state.value.value;
      }
    },
    [evaluate](fiber) {
      return this[contA](this.initial, fiber);
    }
  });
  const IteratorImpl = function(iterator, initial) {
    this.iterator = iterator;
    this.initial = initial;
  };
  IteratorImpl.prototype = Proto;
  return function(iterator, initial) {
    return new IteratorImpl(iterator, initial);
  };
}();
var as = /* @__PURE__ */ dual(2, (self, value) => new ContImpl(self, returnPayload, succeed3(value)));
var evaluateCont = function(fiber) {
  fiber._stack.push(this);
  return this[args];
};
var OnSuccessProto = /* @__PURE__ */ makePrimitiveProto({
  op: "OnSuccess",
  [evaluate]: evaluateCont
});
var ContImpl = function(self, cont, payload) {
  this[args] = self;
  this[contA] = cont;
  this.payload = payload;
};
ContImpl.prototype = OnSuccessProto;
var returnPayload = function() {
  return this.payload;
};
var succeedPayload = function(_value, fiber) {
  return fiber.succeedWith(this.payload);
};
var continuationMarksStack = /* @__PURE__ */ (() => {
  const limit = /* @__PURE__ */ getStackTraceLimit();
  if (limit === 0)
    return false;
  const marker = "~effect/Effect/stackProbe";
  const probe = {
    [marker]: function stackProbe() {
      return new Error;
    }
  };
  setStackTraceLimit(1);
  const error = /* @__PURE__ */ probe[marker]();
  setStackTraceLimit(limit);
  return error.stack?.includes("[as " + marker + "]") === true;
})();
var mapCont = function(value, fiber) {
  const f = this.payload;
  return fiber.succeedWith(continuationMarksStack ? f(value) : internalCall(() => f(value)));
};
var andThenCont = function(value) {
  const f = this.payload;
  return f(value);
};
var tapCont = function(value) {
  const f = this.payload;
  return new ContImpl(f(value), succeedPayload, value);
};
var tapEffectCont = function(value) {
  return new ContImpl(this.payload, succeedPayload, value);
};
var asSome = (self) => map2(self, some2);
var andThen = /* @__PURE__ */ dual(2, (self, f) => new ContImpl(self, isEffect(f) ? returnPayload : andThenCont, f));
var tap = /* @__PURE__ */ dual(2, (self, f) => new ContImpl(self, isEffect(f) ? tapEffectCont : tapCont, f));
var asVoid = (self) => new ContImpl(self, returnPayload, exitVoid);
var raceAllFirst = (all, options) => withFiber((parent) => {
  const fibers = new Set;
  onExitUnsafe(parent, () => fibers.size === 0 ? undefined : fiberInterruptAll(fibers));
  return callbackNoSignal((resume) => {
    let done = false;
    let i = 0;
    for (const effect of all) {
      if (done)
        break;
      const index = i++;
      const fiber = new FiberImpl(parent.context);
      fibers.add(fiber);
      fiber.addObserver((exit) => {
        fibers.delete(fiber);
        const isWinner = !done;
        done = true;
        resume(exit);
        if (isWinner) {
          interruptRaceLosers(fibers, parent);
          options?.onWinner?.({
            fiber,
            index,
            parentFiber: parent
          });
        }
      });
      if (done)
        fiber.interruptUnsafe(parent.id, fiberStackAnnotations(parent));
      else
        fiber.evaluate(effect);
      if (done)
        break;
    }
  }, fibers);
});
var interruptRaceLosers = (fibers, parent) => {
  const annotations = fiberStackAnnotations(parent);
  for (const fiber of fibers) {
    fiber.interruptUnsafe(parent.id, annotations);
  }
};
var raceFirst = /* @__PURE__ */ dual((args) => isEffect(args[1]), (self, that, options) => raceAllFirst([self, that], options));
var flatMap2 = /* @__PURE__ */ dual(2, (self, f) => new ContImpl(self, andThenCont, f));
var effectIsExit = (effect) => effect[ExitTypeId] !== undefined;
var flatMapEager = /* @__PURE__ */ dual(2, (self, f) => {
  if (effectIsExit(self)) {
    return self._tag === "Success" ? f(self.value) : self;
  }
  return flatMap2(self, f);
});
var map2 = /* @__PURE__ */ dual(2, (self, f) => new ContImpl(self, mapCont, f));
var mapEager = /* @__PURE__ */ dual(2, (self, f) => effectIsExit(self) ? exitMap(self, f) : map2(self, f));
var mapErrorEager = /* @__PURE__ */ dual(2, (self, f) => effectIsExit(self) ? exitMapError(self, f) : mapError2(self, f));
var catchEager = /* @__PURE__ */ dual(2, (self, f) => {
  if (effectIsExit(self)) {
    if (self._tag === "Success")
      return self;
    const error = findRecoverableError(self.cause);
    if (isFailure2(error))
      return exitFailCause(error.failure);
    return f(error.success);
  }
  return catch_(self, f);
});
var exitIsSuccess = (self) => self._tag === "Success";
var exitVoid = /* @__PURE__ */ exitSucceed(undefined);
var exitMap = /* @__PURE__ */ dual(2, (self, f) => self._tag === "Success" ? exitSucceed(f(self.value)) : self);
var exitMapError = /* @__PURE__ */ dual(2, (self, f) => {
  if (self._tag === "Success")
    return self;
  return exitFailCause(causeMap(self.cause, f));
});
var exitAsVoidAll = (exits) => {
  const failures = [];
  for (const exit of exits) {
    if (exit._tag === "Failure") {
      failures.push(...exit.cause.reasons);
    }
  }
  return failures.length === 0 ? exitVoid : exitFailCause(causeFromReasons(failures));
};
var updateContext = /* @__PURE__ */ dual(2, (self, f) => withFiber((fiber) => {
  const prevContext = fiber.context;
  const nextContext = f(prevContext);
  if (prevContext === nextContext)
    return self;
  fiber.setContext(nextContext);
  onExitUnsafe(fiber, () => {
    fiber.setContext(prevContext);
    return;
  });
  return self;
}));
var updateService = /* @__PURE__ */ dual(3, (self, service, f) => updateContext(self, (s) => {
  const prev = getUnsafe(s, service);
  const next = f(prev);
  if (prev === next)
    return s;
  return add(s, service, next);
}));
var contextWith = (f) => withFiber((fiber) => f(fiber.context));
var provideContext = /* @__PURE__ */ dual(2, (self, context) => {
  if (effectIsExit(self))
    return self;
  return updateContext(self, merge(context));
});
var provideService = function(first, second, third) {
  switch (arguments.length) {
    case 1:
      return dual(2, (self, implementation) => provideServiceImpl(self, first, implementation));
    case 2:
      return (self) => provideServiceImpl(self, first, second);
  }
  return provideServiceImpl(first, second, third);
};
var provideServiceImpl = (self, service, implementation) => updateContext(self, add(service, implementation));
var filterOrFail = /* @__PURE__ */ dual((args) => isEffect(args[0]), (self, predicate, orFailWith) => filterOrElse(self, predicate, orFailWith ? (a) => fail3(orFailWith(a)) : () => fail3(new NoSuchElementError)));
var catchCause = /* @__PURE__ */ dual(2, (self, f) => catchCauseUnary(self, f.length !== 1 ? (cause) => f(cause) : f));
var catchCauseUnary = (self, f) => new OnFailureImpl(self, f);
var OnFailureProto = /* @__PURE__ */ makePrimitiveProto({
  op: "OnFailure",
  [evaluate]: evaluateCont
});
var OnFailureImpl = function(self, f) {
  this[args] = self;
  this[contE] = f;
};
OnFailureImpl.prototype = OnFailureProto;
var catchCauseFilter = /* @__PURE__ */ dual(3, (self, filter, f) => catchCauseUnary(self, (cause) => {
  const eb = filter(cause);
  return isFailure2(eb) ? failCause(eb.failure) : f(eb.success, cause);
}));
var catch_ = /* @__PURE__ */ dual(2, (self, f) => catchCauseFilter(self, findRecoverableError, (e) => f(e)));
var catchIf = /* @__PURE__ */ dual((args) => isEffect(args[0]), (self, predicate, f, orElse) => catchCauseUnary(self, (cause) => {
  const error = findRecoverableError(cause);
  if (isFailure2(error))
    return failCause(error.failure);
  if (!predicate(error.success)) {
    return orElse ? orElse(error.success) : failCause(cause);
  }
  return f(error.success);
}));
var catchTag = /* @__PURE__ */ dual((args) => isEffect(args[0]), (self, k, f, orElse) => {
  const pred = Array.isArray(k) ? (e) => hasProperty(e, "_tag") && k.includes(e._tag) : isTagged(k);
  return catchIf(self, pred, f, orElse);
});
var mapError2 = /* @__PURE__ */ dual(2, (self, f) => catchCauseUnary(self, (cause) => failCause(causeMap(cause, f))));
var orElseSucceed = /* @__PURE__ */ dual(2, (self, f) => catch_(self, (error) => sync(() => f(error))));
var ignoreCauseLogger = (log) => log === "Unhandled" ? (...message) => withFiber((fiber) => {
  const level = fiber.getRef(UnhandledLogLevel);
  return level === undefined ? void_ : logWithLevel(level)(...message);
}) : logWithLevel(log === true ? undefined : log);
var ignore = /* @__PURE__ */ dual((args) => isEffect(args[0]), (self, options) => {
  if (!options?.log) {
    return matchEffect(self, {
      onFailure: (_) => void_,
      onSuccess: (_) => void_
    });
  }
  const logEffect = ignoreCauseLogger(options.log);
  return matchCauseEffect(self, {
    onFailure(cause) {
      const error = findRecoverableError(cause);
      return isFailure2(error) ? failCause(error.failure) : options.message === undefined ? logEffect(cause) : logEffect(options.message, cause);
    },
    onSuccess: (_) => void_
  });
});
var result = (self) => matchEager(self, {
  onFailure: fail2,
  onSuccess: succeed2
});
var matchCauseEffect = /* @__PURE__ */ dual(2, (self, options) => new OnSuccessAndFailureImpl(self, options.onSuccess.length !== 1 ? (a) => options.onSuccess(a) : options.onSuccess, options.onFailure.length !== 1 ? (cause) => options.onFailure(cause) : options.onFailure));
var OnSuccessAndFailureProto = /* @__PURE__ */ makePrimitiveProto({
  op: "OnSuccessAndFailure",
  [evaluate]: evaluateCont
});
var OnSuccessAndFailureImpl = function(self, onSuccess, onFailure) {
  this[args] = self;
  this[contA] = onSuccess;
  this[contE] = onFailure;
};
OnSuccessAndFailureImpl.prototype = OnSuccessAndFailureProto;
var matchSuccess = function(value, fiber) {
  const handlers = this.payload;
  return fiber.succeedWith(continuationMarksStack ? handlers.onSuccess(value) : internalCall(() => handlers.onSuccess(value)));
};
var makeMatch = (op, onFailure) => {
  const Proto = makePrimitiveProto({
    op,
    [evaluate]: evaluateCont,
    [contA]: matchSuccess,
    [contE]: onFailure
  });
  const MatchImpl = function(self, handlers) {
    this[args] = self;
    this.payload = handlers;
  };
  MatchImpl.prototype = Proto;
  return MatchImpl;
};
var MatchImpl = /* @__PURE__ */ makeMatch("Match", function(cause, fiber) {
  const error = findRecoverableError(cause);
  if (isFailure2(error))
    return failCause(error.failure);
  const handlers = this.payload;
  return fiber.succeedWith(continuationMarksStack ? handlers.onFailure(error.success) : internalCall(() => handlers.onFailure(error.success)));
});
var matchEffect = /* @__PURE__ */ dual(2, (self, options) => matchCauseEffect(self, {
  onFailure: (cause) => {
    const error = findRecoverableError(cause);
    return isFailure2(error) ? failCause(error.failure) : options.onFailure(error.success);
  },
  onSuccess: options.onSuccess
}));
var match3 = /* @__PURE__ */ dual(2, (self, options) => new MatchImpl(self, options));
var matchEager = /* @__PURE__ */ dual(2, (self, options) => {
  if (effectIsExit(self)) {
    if (self._tag === "Success")
      return exitSucceed(options.onSuccess(self.value));
    const error = findRecoverableError(self.cause);
    if (isFailure2(error))
      return exitFailCause(error.failure);
    return exitSucceed(options.onFailure(error.success));
  }
  return match3(self, options);
});
var exit = (self) => effectIsExit(self) ? exitSucceed(self) : exitPrimitive(self);
var exitPrimitive = /* @__PURE__ */ makePrimitive({
  op: "Exit",
  [evaluate](fiber) {
    fiber._stack.push(this);
    return this[args];
  },
  [contA](value, fiber, exit) {
    return fiber.succeedWith(exit ?? exitSucceed(value));
  },
  [contE](cause, fiber, exit) {
    return fiber.succeedWith(exit ?? exitFailCause(cause));
  }
});
var timeoutOrElse = /* @__PURE__ */ dual(2, (self, options) => flatMap2(timeoutOption(self, options.duration), (option) => isNone2(option) ? options.orElse() : succeed3(option.value)));
var timeoutErrorFromDuration = (duration) => new TimeoutError(`Operation timed out after '${format2(duration)}'`);
var timeout = /* @__PURE__ */ dual(2, (self, duration) => {
  const decoded = fromInputUnsafe(duration);
  return timeoutOrElse(self, {
    duration: decoded,
    orElse: () => fail3(timeoutErrorFromDuration(decoded))
  });
});
var timeoutOption = /* @__PURE__ */ dual(2, (self, duration) => raceFirst(asSome(self), as(sleep(duration), none2())));
var ScopeTypeId = "~effect/Scope";
var ScopeCloseableTypeId = "~effect/Scope/Closeable";
var scopeTag = /* @__PURE__ */ Service("effect/Scope");
var scopeCloseUnsafe = (self, exit_) => {
  const state = self.state;
  if (state._tag === "Closed")
    return;
  self.state = {
    _tag: "Closed",
    exit: exit_
  };
  if (self.parent !== undefined) {
    scopeRemoveFinalizerUnsafe(self.parent, self);
  }
  if (state._tag === "Empty")
    return;
  if (state.finalizer !== undefined) {
    return runFinalizer(state.finalizer, exit_);
  }
  const finalizers = state.finalizers;
  if (finalizers.size === 1) {
    return runFinalizer(finalizers.values().next().value, exit_);
  }
  return scopeCloseFinalizers(self, finalizers, exit_);
};
var runFinalizer = (finalizer, exit_) => {
  try {
    return finalizer(exit_);
  } catch (defect) {
    return exitDie(defect);
  }
};
var combineFinalizerCause = (exit_, finalizer) => exitIsSuccess(exit_) ? finalizer : catchCauseUnary(finalizer, (cause) => failCause(causeElectDefects(causeCombine(exit_.cause, cause))));
var scopeCloseFinalizers = /* @__PURE__ */ fnUntraced(function* (self, finalizers, exit_) {
  let exits = [];
  const fibers = [];
  const arr = Array.from(finalizers);
  const parent = getCurrentFiber();
  for (let i = arr.length - 1;i >= 0; i--) {
    const [key, finalizer] = arr[i];
    if (self.strategy === "sequential") {
      exits.push(yield* exit(runFinalizer(finalizer, exit_)));
    } else if (key !== parent) {
      fibers.push(forkUnsafe(parent, runFinalizer(finalizer, exit_), true, true, "inherit"));
    }
  }
  if (fibers.length > 0) {
    exits = yield* fiberAwaitAll(fibers);
  }
  return yield* exitAsVoidAll(exits);
});
var scopeAddFinalizerExit = (scope, finalizer) => {
  return suspend(() => {
    if (scope.state._tag === "Closed") {
      return finalizer(scope.state.exit);
    }
    scopeAddFinalizerUnsafe(scope, {}, finalizer);
    return void_;
  });
};
var scopeAddFinalizerUnsafe = (scope, key, finalizer) => {
  if (scope.state._tag === "Empty") {
    scope.state = {
      _tag: "Open",
      finalizerKey: key,
      finalizer,
      finalizers: undefined
    };
  } else if (scope.state._tag === "Open") {
    const state = scope.state;
    if (state.finalizer !== undefined) {
      state.finalizers = new Map([[state.finalizerKey, state.finalizer]]);
      state.finalizerKey = undefined;
      state.finalizer = undefined;
      state.finalizers.set(key, finalizer);
    } else {
      state.finalizers.set(key, finalizer);
    }
  }
};
var scopeRemoveFinalizerUnsafe = (scope, key) => {
  if (scope.state._tag !== "Open")
    return;
  const state = scope.state;
  if (state.finalizerKey === key) {
    scope.state = constScopeEmpty;
  } else if (state.finalizers !== undefined) {
    state.finalizers.delete(key);
    if (state.finalizers.size === 0) {
      scope.state = constScopeEmpty;
    }
  }
};
var scopeMakeUnsafe = (finalizerStrategy) => makeScope(finalizerStrategy, undefined);
var makeScope = (finalizerStrategy = "sequential", parent) => ({
  [ScopeCloseableTypeId]: ScopeCloseableTypeId,
  [ScopeTypeId]: ScopeTypeId,
  strategy: finalizerStrategy,
  parent,
  state: constScopeEmpty
});
var constScopeEmpty = {
  _tag: "Empty"
};
var scope = scopeTag;
var scoped = (self) => withFiber((fiber) => {
  const prev = fiber.context;
  const scope = scopeMakeUnsafe();
  fiber.setContext(add(fiber.context, scopeTag, scope));
  onExitUnsafe(fiber, (exit) => {
    fiber.setContext(prev);
    return scopeCloseUnsafe(scope, exit);
  });
  return self;
});
var acquireRelease = (acquire, release, options) => contextWith((context) => uninterruptibleMask((restore) => flatMap2(scope, (scope) => tap(options?.interruptible ? restore(acquire) : acquire, (a) => scopeAddFinalizerExit(scope, (exit) => provideContext(release(a, exit), context))))));
var OnExitImpl = /* @__PURE__ */ function() {
  const Proto = /* @__PURE__ */ makePrimitiveProto({
    op: "OnExit",
    [evaluate](fiber) {
      fiber._stack.push(this);
      return this.effect;
    },
    [contAll](fiber) {
      if (fiber.interruptible && this.interruptible !== true) {
        fiber._stack.push(setInterruptibleTrue);
        fiber.interruptible = false;
      }
    },
    [contA](value, _, exit) {
      exit ??= exitSucceed(value);
      let eff;
      try {
        eff = this.onExit(exit);
      } catch (defect) {
        eff = exitDie(defect);
      }
      return eff ? new ContImpl(eff, returnPayload, exit) : exit;
    },
    [contE](cause, _, exit) {
      exit ??= exitFailCause(cause);
      let eff;
      try {
        eff = this.onExit(exit);
      } catch (defect) {
        eff = exitDie(defect);
      }
      return eff ? new ContImpl(combineFinalizerCause(exit, eff), returnPayload, exit) : exit;
    }
  });
  const OnExitImpl = function(effect, onExit, interruptible) {
    this.effect = effect;
    this.onExit = onExit;
    this.interruptible = interruptible;
  };
  OnExitImpl.prototype = Proto;
  return OnExitImpl;
}();
var onExitPrimitive = (effect, onExit, interruptible) => new OnExitImpl(effect, onExit, interruptible);
var onExitUnsafe = (fiber, f) => {
  fiber._stack.push(new OnExitImpl(undefined, f, undefined));
};
var onExit = /* @__PURE__ */ dual(2, onExitPrimitive);
var ensuring = /* @__PURE__ */ dual(2, (self, finalizer) => onExit(self, (_) => finalizer));
var acquireUseRelease = (acquire, use, release) => uninterruptibleMask((restore) => flatMap2(acquire, (a) => onExitPrimitive(suspend(() => restore(use(a))), (exit) => release(a, exit), true)));
var uninterruptible = (self) => withFiber((fiber) => {
  if (!fiber.interruptible)
    return self;
  fiber.interruptible = false;
  fiber._stack.push(setInterruptibleTrue);
  return self;
});
var setInterruptible = /* @__PURE__ */ makePrimitive({
  op: "SetInterruptible",
  [contAll](fiber) {
    fiber.interruptible = this[args];
    if (fiber._interruptedCause && fiber.interruptible) {
      return () => failCause(fiber._interruptedCause);
    }
  }
});
var setInterruptibleTrue = /* @__PURE__ */ setInterruptible(true);
var setInterruptibleFalse = /* @__PURE__ */ setInterruptible(false);
var setFiberInterruptible = (fiber) => {
  fiber.interruptible = true;
  fiber._stack.push(setInterruptibleFalse);
  if (fiber._interruptedCause)
    return failCause(fiber._interruptedCause);
};
var interruptible = (self) => withFiber((fiber) => {
  if (fiber.interruptible)
    return self;
  return setFiberInterruptible(fiber) ?? self;
});
var uninterruptibleMask = (f) => withFiber((fiber) => {
  if (!fiber.interruptible)
    return f(identity);
  fiber.interruptible = false;
  fiber._stack.push(setInterruptibleTrue);
  return f(interruptible);
});
var whileLoop = /* @__PURE__ */ makePrimitive({
  op: "While",
  [contA](value, fiber) {
    this[args].step(value);
    if (this[args].while()) {
      fiber._stack.push(this);
      return this[args].body();
    }
    return exitVoid;
  },
  [evaluate](fiber) {
    if (this[args].while()) {
      fiber._stack.push(this);
      return this[args].body();
    }
    return exitVoid;
  }
});
var forEach = /* @__PURE__ */ dual((args) => typeof args[1] === "function", (iterable, f, options) => suspend(() => {
  const concurrency = resolveConcurrency(options?.concurrency);
  if (concurrency === 1) {
    return forEachSequential(iterable, f, options);
  }
  const items = fromIterable(iterable);
  let length = items.length;
  if (length === 0) {
    return options?.discard ? void_ : succeed3([]);
  }
  const out = options?.discard ? undefined : new Array(length);
  const eff = forEachConcurrent({
    f,
    out
  }, items, {
    concurrency
  });
  return eff ? as(eff, out) : succeed3(out);
}));
var arrayValues = Array.prototype[Symbol.iterator];
var noArgs = [];
var forEachSequential = (iterable, f, options) => {
  const out = options?.discard ? undefined : [];
  const iterate = iterable[Symbol.iterator];
  let index = 0;
  let loop;
  if (iterate === arrayValues && Array.isArray(iterable)) {
    const items = iterable;
    let length = Math.trunc(items.length);
    if (!(length > 0))
      return out ? succeed3(out) : void_;
    loop = whileLoop({
      while: () => index < length,
      body: () => f(items[index], index++),
      step: (b) => {
        if (out)
          out.push(b);
        length = Math.trunc(items.length);
      }
    });
  } else {
    const iterator = Reflect.apply(iterate, iterable, noArgs);
    let state = iterator.next();
    loop = whileLoop({
      while: () => !state.done,
      body: () => f(state.value, index++),
      step: (b) => {
        if (out)
          out.push(b);
        state = iterator.next();
      }
    });
  }
  return out ? as(loop, out) : loop;
};
var resolveConcurrency = (concurrency) => concurrency === "unbounded" ? Number.POSITIVE_INFINITY : Math.max(1, concurrency ?? 1);
var iterateEager = () => (options) => {
  const onItem = options.onItem;
  const step = options.step;
  const resumeSequential = (state, items, index, end, effect) => flatMap2(exit(effect), (itemExit) => step(state, items[index], itemExit, index) ?? runSequential(state, items, index + 1, end) ?? void_);
  const runSequential = (state, items, index = 0, end = items.length) => {
    for (;index < end; index++) {
      const item = items[index];
      const effect = onItem(state, item, index);
      if (!effectIsExit(effect)) {
        return resumeSequential(state, items, index, end, effect);
      }
      const terminal = step(state, item, effect, index);
      if (terminal)
        return terminal._tag === "Failure" ? terminal : undefined;
    }
  };
  return runSequential;
};
var iterateConcurrentImpl = (options) => {
  const onItem = options.onItem;
  const step = options.step;
  return (state, items, opts) => {
    let index = 0;
    const end = opts.end ?? items.length;
    const concurrency = opts.concurrency;
    let done = false;
    let parentFiber;
    let fibers;
    let resume;
    let terminal;
    let effect;
    const failDefect = (error) => {
      const defect = exitDie(error);
      terminal = defect;
      done = true;
      return fibers && fibers.size > 0 ? flatMap2(uninterruptible(fiberInterruptAll(Array.from(fibers))), () => terminal ?? defect) : defect;
    };
    const go = () => {
      let paused = false;
      for (;!terminal && index < end; index++) {
        const item = items[index];
        const eff = effect ?? onItem(state, item, index);
        if (effectIsExit(eff)) {
          terminal = step(state, item, eff, index);
          if (terminal)
            break;
        } else if (!parentFiber) {
          fibers = new Set;
          return callbackNoSignal((cb) => {
            parentFiber = getCurrentFiber();
            effect = eff;
            resume = cb;
            let result;
            try {
              result = go();
            } catch (error) {
              return cb(failDefect(error));
            }
            if (result)
              return cb(result);
            return suspend(() => {
              terminal ??= exitVoid;
              return flatMap2(fibers ? fiberInterruptAll(fibers) : void_, () => terminal?._tag === "Failure" ? terminal : void_);
            });
          }, fibers);
        } else {
          effect = undefined;
          const fiber = forkUnsafe(parentFiber, eff, true, true, "inherit");
          if (fiber._exit) {
            terminal = step(state, item, fiber._exit, index);
            if (terminal)
              break;
            continue;
          }
          fibers.add(fiber);
          const currentIndex = index;
          fiber.addObserver((exit) => {
            fibers.delete(fiber);
            try {
              if (terminal) {
                if (exit._tag === "Failure") {
                  const reasons = exit.cause.reasons.filter((reason) => reason._tag !== "Interrupt");
                  if (reasons.length > 0) {
                    const cause = causeFromReasons(reasons);
                    terminal = exitFailCause(terminal._tag === "Failure" ? causeElectDefects(causeCombine(terminal.cause, cause)) : cause);
                  }
                }
              } else {
                const result = step(state, item, exit, currentIndex);
                if (result) {
                  terminal = result;
                  go();
                }
              }
              if (paused) {
                const eff = go();
                if (eff)
                  resume(eff);
              } else if (done && fibers.size === 0) {
                resume(terminal ?? void_);
              }
            } catch (error) {
              resume(failDefect(error));
            }
          });
          if (fibers.size < concurrency)
            continue;
          paused = true;
          index++;
          return;
        }
      }
      done = true;
      if (terminal) {
        if (fibers && fibers.size > 0) {
          const annotations = fiberStackAnnotations(parentFiber);
          fibers.forEach((f) => f.interruptUnsafe(parentFiber.id, annotations));
          return;
        }
        if (resume || terminal._tag === "Failure") {
          return terminal;
        }
      } else if (resume) {
        if (!fibers) {
          return exitVoid;
        } else if (fibers.size === 0) {
          resume(void_);
        }
      }
    };
    return go();
  };
};
var iterateConcurrent = () => (options) => iterateConcurrentImpl(options);
var forEachConcurrent = /* @__PURE__ */ iterateConcurrentImpl({
  onItem(state, item, index) {
    return state.f(item, index);
  },
  step(state, _, exit, index) {
    if (exit._tag === "Failure")
      return exit;
    else if (state.out) {
      state.out[index] = exit.value;
    }
  }
});
var filterOrElse = /* @__PURE__ */ dual(3, (self, predicate, orElse) => flatMap2(self, (a) => predicate(a) ? succeed3(a) : orElse(a)));
var forkUnsafe = (parent, effect, immediate = false, daemon = false, uninterruptible = false) => {
  const parentRuntime = parent;
  const interruptible = uninterruptible === "inherit" ? parentRuntime.interruptible : !uninterruptible;
  const child = new FiberImpl(parentRuntime.context, interruptible, parentRuntime);
  if (!daemon) {
    parentRuntime.children().add(child);
    child._parent = parentRuntime;
  }
  if (immediate) {
    child.evaluate(effect);
  } else {
    child._asyncContext = captureAsyncContext();
    child.yieldNow(effect, 0, false, parentRuntime.currentDispatcher);
  }
  return child;
};
var runFiber = (context, effect, options) => {
  const fiber = new FiberImpl(context, options?.uninterruptible !== true);
  fiber.evaluate(effect);
  if (!fiber._exit) {
    const signal = options?.signal;
    if (signal) {
      if (signal.aborted) {
        fiber.interruptUnsafe();
      } else {
        const abort = () => fiber.interruptUnsafe();
        signal.addEventListener("abort", abort, {
          once: true
        });
        fiber.addObserver(() => signal.removeEventListener("abort", abort));
      }
    }
    options?.onFiberStart?.(fiber);
  }
  return fiber;
};
var runForkWith = (context) => (effect, options) => runFiber(options?.scheduler ? addUnsafe(context, SchedulerKey, options.scheduler) : context, effect, options);
var runPromiseExitWith = (context) => {
  const runFork = runForkWith(context);
  return (effect, options) => {
    const fiber = runFork(effect, options);
    return new Promise((resolve) => {
      fiber.addObserver((exit) => resolve(exit));
    });
  };
};
var runPromiseExit = /* @__PURE__ */ runPromiseExitWith(/* @__PURE__ */ empty());
var runPromiseWith = (context) => {
  const runPromiseExit = runPromiseExitWith(context);
  return (effect, options) => runPromiseExit(effect, options).then((exit) => {
    if (exit._tag === "Failure") {
      throw causeSquash(exit.cause);
    }
    return exit.value;
  });
};
var runPromise = /* @__PURE__ */ runPromiseWith(/* @__PURE__ */ empty());
var runSyncExitWith = (context) => {
  const runFork = runForkWith(context);
  return (effect) => {
    if (effectIsExit(effect))
      return effect;
    const scheduler = new MixedScheduler("sync");
    const fiber = runFork(effect, {
      scheduler
    });
    fiber._dispatcher?.flush();
    return fiber._exit ?? exitDie(new AsyncFiberError(fiber));
  };
};
var runSyncExit = /* @__PURE__ */ runSyncExitWith(/* @__PURE__ */ empty());
var runSyncWith = (context) => {
  const runSyncExit = runSyncExitWith(context);
  return (effect) => {
    const exit = runSyncExit(effect);
    if (exit._tag === "Failure")
      throw causeSquash(exit.cause);
    return exit.value;
  };
};
var runSync = /* @__PURE__ */ runSyncWith(/* @__PURE__ */ empty());
var bigint02 = /* @__PURE__ */ BigInt(0);
var NoopSpanProto = {
  _tag: "Span",
  spanId: "noop",
  traceId: "noop",
  sampled: false,
  status: {
    _tag: "Ended",
    startTime: bigint02,
    endTime: bigint02,
    exit: exitVoid
  },
  attributes: /* @__PURE__ */ new Map,
  links: [],
  kind: "internal",
  attribute() {},
  event() {},
  end() {},
  addLinks() {}
};
var noopSpan = (options) => Object.assign(Object.create(NoopSpanProto), options);
var filterDisablePropagation = (span) => {
  if (!span)
    return none2();
  return get(span.annotations, DisablePropagation) ? span._tag === "Span" ? filterDisablePropagation(getOrUndefined(span.parent)) : none2() : some2(span);
};
var makeSpanUnsafe = (fiber, name, options) => {
  const disablePropagation = !fiber.cache.tracerEnabled || options?.annotations && get(options.annotations, DisablePropagation);
  const parent = options?.parent !== undefined ? some2(options.parent) : options?.root ? none2() : filterDisablePropagation(fiber.cache.span);
  let span;
  if (disablePropagation) {
    span = noopSpan({
      name,
      parent,
      annotations: add(options?.annotations ?? empty(), DisablePropagation, true)
    });
  } else {
    const tracer = fiber.cache.tracer ?? nativeTracer;
    const clock = fiber.getRef(ClockRef);
    const timingEnabled = fiber.getRef(TracerTimingEnabled);
    const annotationsFromEnv = fiber.getRef(TracerSpanAnnotations);
    const linksFromEnv = fiber.getRef(TracerSpanLinks);
    const level = options?.level ?? fiber.getRef(CurrentTraceLevel);
    const links = options?.links !== undefined ? [...linksFromEnv, ...options.links] : linksFromEnv.length === 0 ? [] : linksFromEnv.slice();
    span = tracer.span({
      name,
      parent,
      annotations: options?.annotations ?? empty(),
      links,
      startTime: timingEnabled ? clock.currentTimeNanosUnsafe() : bigint02,
      kind: options?.kind ?? "internal",
      root: options?.root ?? false,
      sampled: options?.sampled ?? (isSome2(parent) && parent.value.sampled === false ? false : !isLogLevelGreaterThan(fiber.getRef(MinimumTraceLevel), level))
    });
    for (const key in annotationsFromEnv) {
      span.attribute(key, annotationsFromEnv[key]);
    }
    if (options?.attributes !== undefined) {
      for (const key in options.attributes) {
        span.attribute(key, options.attributes[key]);
      }
    }
  }
  return span;
};
var endSpanUnsafe = (span, exit, clock, timingEnabled) => {
  if (span.status._tag === "Ended")
    return;
  span.end(timingEnabled ? clock.currentTimeNanosUnsafe() : bigint02, exit);
};
var endSpan = (span, exit, clock, timingEnabled) => sync(() => endSpanUnsafe(span, exit, clock, timingEnabled));
var withSpanAndFrame = (self, name, options, frame) => withFiber((fiber) => {
  const span = makeSpanUnsafe(fiber, name, options);
  const clock = fiber.getRef(ClockRef);
  const timingEnabled = fiber.getRef(TracerTimingEnabled);
  const context = fiber.context;
  onExitUnsafe(fiber, (exit) => {
    fiber.setContext(context);
    if (fiber.cache.tracerContext)
      return endSpan(span, exit, clock, timingEnabled);
    endSpanUnsafe(span, exit, clock, timingEnabled);
  });
  fiber.setContext(add(add(context, ParentSpan, span), CurrentStackFrame, frame(fiber.cache.stackFrame, span)));
  return self;
});
var ClockRef = /* @__PURE__ */ Reference("effect/Clock", {
  defaultValue: () => new ClockImpl
});
var MAX_TIMER_MILLIS = 2 ** 31 - 1;

class ClockImpl {
  currentTimeMillisUnsafe() {
    return Date.now();
  }
  currentTimeMillis = /* @__PURE__ */ sync(() => this.currentTimeMillisUnsafe());
  currentTimeNanosUnsafe() {
    return wallTimeNanos();
  }
  currentTimeNanos = /* @__PURE__ */ sync(() => this.currentTimeNanosUnsafe());
  monotonicTimeNanosUnsafe() {
    return monotonicNowNanos();
  }
  monotonicTimeNanos = /* @__PURE__ */ sync(() => this.monotonicTimeNanosUnsafe());
  sleep(duration) {
    return this.sleepMillis(toMillis(duration));
  }
  sleepMillis(millis) {
    if (millis <= 0)
      return yieldNow;
    else if (!Number.isFinite(millis))
      return never;
    return callbackNoSignal((resume) => {
      const continuation = millis > MAX_TIMER_MILLIS ? this.sleepMillis(millis - MAX_TIMER_MILLIS) : void_;
      const handle = setTimeout(() => resume(continuation), Math.min(millis, MAX_TIMER_MILLIS));
      return sync(() => clearTimeout(handle));
    });
  }
}
var nanosPerMilli = /* @__PURE__ */ BigInt(1e6);
var monotonicNowNanos = /* @__PURE__ */ function() {
  const processHrtime = globalThis.process?.hrtime;
  if (typeof processHrtime?.bigint === "function") {
    return () => processHrtime.bigint();
  }
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return () => BigInt(Math.round(performance.now() * 1e6));
  }
  let previous = /* @__PURE__ */ BigInt(0);
  return () => {
    const current = BigInt(Date.now()) * nanosPerMilli;
    if (current > previous) {
      previous = current;
    }
    return previous;
  };
}();
var wallTimeNanos = /* @__PURE__ */ function() {
  const reanchorThresholdNanos = /* @__PURE__ */ BigInt(1e9);
  let origin;
  return () => {
    const monotonic = monotonicNowNanos();
    const wall = BigInt(Date.now()) * nanosPerMilli;
    if (origin === undefined) {
      origin = wall - monotonic;
    } else {
      const projected = origin + monotonic;
      const skew = wall > projected ? wall - projected : projected - wall;
      if (skew > reanchorThresholdNanos) {
        origin = wall - monotonic;
      }
    }
    return origin + monotonic;
  };
}();
var clockWith = (f) => withFiber((fiber) => f(fiber.getRef(ClockRef)));
var sleep = (duration) => clockWith((clock) => clock.sleep(fromInputUnsafe(duration)));
var currentTimeMillis = /* @__PURE__ */ clockWith((clock) => clock.currentTimeMillis);
var TimeoutErrorTypeId = "~effect/Cause/TimeoutError";
class TimeoutError extends (/* @__PURE__ */ TaggedError("TimeoutError")) {
  [TimeoutErrorTypeId] = TimeoutErrorTypeId;
  constructor(message) {
    super({
      message
    });
  }
}
var AsyncFiberErrorTypeId = "~effect/Cause/AsyncFiberError";
class AsyncFiberError extends (/* @__PURE__ */ TaggedError("AsyncFiberError")) {
  [AsyncFiberErrorTypeId] = AsyncFiberErrorTypeId;
  constructor(fiber) {
    super({
      message: "An asynchronous Effect was executed with Effect.runSync",
      fiber
    });
  }
}
var UnknownErrorTypeId = "~effect/Cause/UnknownError";
class UnknownError extends (/* @__PURE__ */ TaggedError("UnknownError")) {
  [UnknownErrorTypeId] = UnknownErrorTypeId;
  constructor(cause, message) {
    super({
      message,
      cause
    });
  }
}
var ConsoleRef = /* @__PURE__ */ Reference("effect/Console", {
  defaultValue: () => globalThis.console
});
var logLevelToOrder = (level) => {
  switch (level) {
    case "All":
      return Number.MIN_SAFE_INTEGER;
    case "Fatal":
      return 50000;
    case "Error":
      return 40000;
    case "Warn":
      return 30000;
    case "Info":
      return 20000;
    case "Debug":
      return 1e4;
    case "Trace":
      return 0;
    case "None":
      return Number.MAX_SAFE_INTEGER;
  }
};
var LogLevelOrder = /* @__PURE__ */ mapInput(Number2, logLevelToOrder);
var isLogLevelGreaterThan = /* @__PURE__ */ isGreaterThan(LogLevelOrder);
var CurrentLoggers = /* @__PURE__ */ Reference("effect/Logger/CurrentLoggers", {
  defaultValue: () => new Set([defaultLogger, tracerLogger])
});
var LogToStderr = /* @__PURE__ */ Reference("effect/Logger/LogToStderr", {
  defaultValue: constFalse
});
var LoggerTypeId = "~effect/Logger";
var LoggerProto = {
  [LoggerTypeId]: {
    _Message: identity,
    _Output: identity
  },
  pipe() {
    return pipeArguments(this, arguments);
  }
};
var loggerMake = (log) => {
  const self = Object.create(LoggerProto);
  self.log = log;
  return self;
};
var formatLabel = (key) => key.replace(/[\s="]/g, "_");
var formatLogSpan = (self, now) => {
  const label = formatLabel(self[0]);
  return `${label}=${now - self[1]}ms`;
};
var logWithLevel = (level) => (...message) => {
  let cause = undefined;
  for (let i = 0, len = message.length;i < len; i++) {
    const msg = message[i];
    if (isCause(msg)) {
      if (cause) {
        message.splice(i, 1);
      } else {
        message = message.slice(0, i).concat(message.slice(i + 1));
      }
      cause = cause ? causeFromReasons(cause.reasons.concat(msg.reasons)) : msg;
      i--;
    }
  }
  if (cause === undefined) {
    cause = causeEmpty;
  }
  return withFiber((fiber) => {
    const logLevel = level ?? fiber.cache.logLevel;
    if (isLogLevelGreaterThan(fiber.cache.minimumLogLevel, logLevel)) {
      return void_;
    }
    const clock = fiber.getRef(ClockRef);
    const loggers = fiber.getRef(CurrentLoggers);
    if (loggers.size > 0) {
      const date = new Date(clock.currentTimeMillisUnsafe());
      for (const logger of loggers) {
        logger.log({
          cause,
          fiber,
          date,
          logLevel,
          message
        });
      }
    }
    return void_;
  });
};
var colors = {
  bold: "1",
  red: "31",
  green: "32",
  yellow: "33",
  blue: "34",
  cyan: "36",
  white: "37",
  gray: "90",
  black: "30",
  bgBrightRed: "101"
};
var logLevelColors = {
  None: [],
  All: [],
  Trace: [colors.gray],
  Debug: [colors.blue],
  Info: [colors.green],
  Warn: [colors.yellow],
  Error: [colors.red],
  Fatal: [colors.bgBrightRed, colors.black]
};
var defaultDateFormat = (date) => `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}:${date.getSeconds().toString().padStart(2, "0")}.${date.getMilliseconds().toString().padStart(3, "0")}`;
var defaultLogger = /* @__PURE__ */ loggerMake(({
  cause,
  date,
  fiber,
  logLevel,
  message
}) => {
  const message_ = Array.isArray(message) ? message.slice() : [message];
  if (cause.reasons.length > 0) {
    message_.push(causePretty(cause));
  }
  const now = date.getTime();
  const spans = fiber.getRef(CurrentLogSpans);
  let spanString = "";
  for (const span of spans) {
    spanString += ` ${formatLogSpan(span, now)}`;
  }
  const annotations = fiber.getRef(CurrentLogAnnotations);
  if (Object.keys(annotations).length > 0) {
    message_.push(annotations);
  }
  const console = fiber.getRef(ConsoleRef);
  const log = fiber.getRef(LogToStderr) ? console.error : console.log;
  log(`[${defaultDateFormat(date)}] ${logLevel.toUpperCase()} (#${fiber.id})${spanString}:`, ...message_);
});
var tracerLogger = /* @__PURE__ */ loggerMake(({
  cause,
  fiber,
  logLevel,
  message
}) => {
  const clock = fiber.getRef(ClockRef);
  const annotations = fiber.getRef(CurrentLogAnnotations);
  const span = fiber.cache.span;
  if (span === undefined || span._tag === "ExternalSpan" || span.status._tag === "Ended")
    return;
  const attributes = {};
  for (const [key, value] of Object.entries(annotations)) {
    assignProperty(attributes, key, value);
  }
  attributes["effect.fiberId"] = fiber.id;
  attributes["effect.logLevel"] = logLevel.toUpperCase();
  if (cause.reasons.length > 0) {
    attributes["effect.cause"] = causePretty(cause);
  }
  span.event(toStringUnknown(Array.isArray(message) && message.length === 1 ? message[0] : message), clock.currentTimeNanosUnsafe(), attributes);
});
var undefined_ = /* @__PURE__ */ succeed3(undefined);

var isFailReason2 = isFailReason;
var fromReasons = causeFromReasons;
var die2 = causeDie;
var hasInterruptsOnly2 = hasInterruptsOnly;
var map3 = causeMap;
var hasDies2 = hasDies;
var pretty = causePretty;
var isDone2 = isDone;
var done2 = done;

var succeed4 = exitSucceed;
var failCause2 = exitFailCause;
var fail4 = exitFail;
var void_2 = exitVoid;
var isSuccess3 = exitIsSuccess;

var String2 = globalThis.String;
var loneSurrogate = /[\uD800-\uDFFF]/u;
var isWellFormed = (self) => self.isWellFormed?.() ?? !loneSurrogate.test(self);

var catchDone = /* @__PURE__ */ dual(2, (effect, f) => catchCauseFilter(effect, filterDoneLeftover, (l) => f(l)));
var isDoneFailure = (failure) => failure._tag === "Fail" && isDone2(failure.error);
var filterDone = (cause) => {
  let done;
  let hasFailure = false;
  for (const reason of cause.reasons) {
    if (isDoneFailure(reason)) {
      done ??= reason.error;
    } else if (reason._tag !== "Interrupt") {
      hasFailure = true;
    }
  }
  if (done === undefined)
    return fail2(cause);
  return hasFailure ? fail2(fromReasons(cause.reasons.filter((reason) => !isDoneFailure(reason)))) : succeed2(done);
};
var filterDoneLeftover = (cause) => {
  const done = filterDone(cause);
  return isFailure2(done) ? done : succeed2(done.success.value);
};
var matchEffect2 = /* @__PURE__ */ dual(2, (self, options) => matchCauseEffect(self, {
  onSuccess: options.onSuccess,
  onFailure: (cause) => {
    const halt = filterDone(cause);
    return !isFailure2(halt) ? options.onDone(halt.success.value) : options.onFailure(halt.failure);
  }
}));

var TypeId5 = "~effect/Schedule";
var CurrentMetadata = /* @__PURE__ */ Reference("effect/Schedule/CurrentMetadata", {
  defaultValue: /* @__PURE__ */ constant({
    input: undefined,
    output: undefined,
    duration: zero,
    attempt: 0,
    start: 0,
    now: 0,
    elapsed: 0,
    elapsedSincePrevious: 0
  })
});
var ScheduleProto = {
  [TypeId5]: {
    _Out: identity,
    _In: identity,
    _Env: identity
  },
  pipe() {
    return pipeArguments(this, arguments);
  }
};
var isSchedule = (u) => hasProperty2(u, TypeId5);
var fromStep = (step) => {
  const self = Object.create(ScheduleProto);
  self.step = step;
  return self;
};
var metadataFn = () => {
  let n = 0;
  let previous;
  let start;
  return (now, input) => {
    if (start === undefined)
      start = now;
    const elapsed = now - start;
    const elapsedSincePrevious = previous === undefined ? 0 : now - previous;
    previous = now;
    return {
      input,
      attempt: ++n,
      start,
      now,
      elapsed,
      elapsedSincePrevious
    };
  };
};
var fromStepWithMetadata = (step) => fromStep(map2(step, (f) => {
  const meta = metadataFn();
  return (now, input) => f(meta(now, input));
}));
var toStep = (schedule) => catchCause(schedule.step, (cause) => succeed3(() => failCause(cause)));
var toStepWithMetadata = (schedule) => clockWith((clock) => map2(toStep(schedule), (step) => {
  const metaFn = metadataFn();
  return (input) => suspend(() => {
    const now = clock.currentTimeMillisUnsafe();
    return flatMap2(step(now, input), ([output, duration]) => {
      const meta = metaFn(now, input);
      meta.output = output;
      meta.duration = duration;
      return as(sleep(duration), meta);
    });
  });
}));
var exponential = (base, factor = 2) => {
  const baseMillis = toMillis(fromInputUnsafe(base));
  return fromStepWithMetadata(succeed3((meta) => {
    const duration = millis(baseMillis * Math.pow(factor, meta.attempt - 1));
    return succeed3([duration, duration]);
  }));
};
var passthrough = (self) => fromStep(map2(toStep(self), (step) => (now, input) => matchEffect2(step(now, input), {
  onSuccess: (result) => succeed3([input, result[1]]),
  onFailure: failCause,
  onDone: () => done2(input)
})));
var spaced = (duration) => {
  const decoded = fromInputUnsafe(duration);
  return fromStepWithMetadata(succeed3((meta) => succeed3([meta.attempt - 1, decoded])));
};
var while_ = /* @__PURE__ */ dual(2, (self, predicate) => fromStep(map2(toStep(self), (step) => {
  const meta = metadataFn();
  return (now, input) => flatMap2(step(now, input), (result) => {
    const [output, duration] = result;
    const eff = predicate({
      ...meta(now, input),
      output,
      duration
    });
    return flatMap2(isEffect(eff) ? eff : succeed3(eff), (check) => check ? succeed3(result) : done2(output));
  });
})));
var forever = /* @__PURE__ */ spaced(zero);

var retryOrElse = /* @__PURE__ */ dual(3, (self, policy, orElse) => flatMap2(toStepWithMetadata(policy), (step) => {
  let meta = CurrentMetadata.defaultValue();
  let lastError;
  const loop = catchCauseFilter(suspend(() => provideService(self, CurrentMetadata, meta)), findRecoverableError, (error) => {
    lastError = error;
    return flatMap2(step(error), (meta_) => {
      meta = meta_;
      return loop;
    });
  });
  return catchDone(loop, (out) => internalCall(() => orElse(lastError, out)));
}));
var retry = /* @__PURE__ */ dual(2, (self, options) => {
  const schedule = typeof options === "function" ? options(identity) : isSchedule(options) ? options : buildFromOptions(options);
  return retryOrElse(self, schedule, fail3);
});
var passthroughForever = /* @__PURE__ */ passthrough(forever);
var buildFromOptions = (options) => {
  let schedule = options.schedule ? passthrough(options.schedule) : passthroughForever;
  if (options.while) {
    schedule = while_(schedule, ({
      input
    }) => {
      const applied = options.while(input);
      return isEffect(applied) ? applied : succeed3(applied);
    });
  }
  if (options.until) {
    schedule = while_(schedule, ({
      input
    }) => {
      const applied = options.until(input);
      return isEffect(applied) ? map2(applied, (b) => !b) : succeed3(!applied);
    });
  }
  if (options.times !== undefined) {
    schedule = while_(schedule, ({
      attempt
    }) => succeed3(attempt <= options.times));
  }
  return schedule;
};

var forEach2 = forEach;
var promise2 = promise;
var tryPromise2 = tryPromise;
var succeed5 = succeed3;
var succeedSome2 = succeedSome;
var suspend2 = suspend;
var sync2 = sync;
var void_3 = void_;
var undefined_2 = undefined_;
var gen3 = gen2;
var fail5 = fail3;
var failCauseSync2 = failCauseSync;
var die3 = die;
var try_3 = try_2;
var fromResult2 = fromResult;
var flatMap3 = flatMap2;
var andThen2 = andThen;
var tap2 = tap;
var result2 = result;
var exit2 = exit;
var map4 = map2;
var as2 = as;
var catchTag2 = catchTag;
var catchCause2 = catchCause;
var mapError3 = mapError2;
var retry2 = retry;
var ignore2 = ignore;
var orElseSucceed2 = orElseSucceed;
var timeout2 = timeout;
var sleep2 = sleep;
var filterOrFail2 = filterOrFail;
var scoped2 = scoped;
var acquireRelease2 = acquireRelease;
var acquireUseRelease2 = acquireUseRelease;
var ensuring2 = ensuring;
var interruptible2 = interruptible;
var runPromise2 = runPromise;
var runPromiseExit2 = runPromiseExit;
var runSync2 = runSync;
var runSyncExit2 = runSyncExit;
var fnUntraced2 = fnUntraced;
var fn2 = fn;
var mapEager2 = mapEager;
var mapErrorEager2 = mapErrorEager;
var flatMapEager2 = flatMapEager;
var catchEager2 = catchEager;
var fnUntracedEager2 = fnUntracedEager;

var decodeNative = (str, decodedLength, options) => {
  if (str.length < 128)
    return;
  const NativeUint8Array = Uint8Array;
  if (typeof NativeUint8Array.fromBase64 !== "function") {
    const Buffer = getBuffer();
    if (Buffer === undefined)
      return;
    const encoding = options?.alphabet ?? "base64";
    const bytes = new Uint8Array(decodedLength);
    const buffer = Buffer.from(bytes.buffer);
    const canonical = options !== undefined && str.endsWith("=") ? str.slice(0, str.indexOf("=")) : str;
    return buffer.write(str, encoding) === decodedLength && buffer.toString(encoding) === canonical ? bytes : null;
  }
  try {
    const bytes = NativeUint8Array.fromBase64(str, options);
    return bytes.length === decodedLength ? bytes : null;
  } catch {
    return null;
  }
};
var typedArrayPrototype = /* @__PURE__ */ Object.getPrototypeOf(Uint8Array.prototype);
var typedArrayBuffer = Object.getOwnPropertyDescriptor(typedArrayPrototype, "buffer").get;
var typedArrayByteOffset = Object.getOwnPropertyDescriptor(typedArrayPrototype, "byteOffset").get;
var typedArrayByteLength = Object.getOwnPropertyDescriptor(typedArrayPrototype, "byteLength").get;
var getBuffer = () => {
  const global = globalThis;
  return typeof global.process?.versions?.node === "string" && typeof global.Buffer === "function" ? global.Buffer : undefined;
};
var encodeBuffer = (bytes, encoding) => {
  const Buffer = getBuffer();
  if (Buffer === undefined)
    return;
  const byteLength = typedArrayByteLength.call(bytes);
  if (byteLength < 32)
    return;
  return Buffer.from(typedArrayBuffer.call(bytes), typedArrayByteOffset.call(bytes), byteLength).toString(encoding);
};
var stripCrlf = (str) => str.indexOf(`
`) === -1 && str.indexOf("\r") === -1 ? str : str.replace(/[\n\r]/g, "");

var encode = (input) => encodeBytes(typeof input === "string" ? encoder.encode(input) : input);
var decode = (str) => {
  const stripped = stripCrlf(str);
  const length = stripped.length;
  if (length % 4 !== 0) {
    return fail2(new EncodingError({
      kind: "Decode",
      module: "Base64",
      input: stripped,
      message: `Length must be a multiple of 4, but is ${length}`
    }));
  }
  const index = stripped.indexOf("=");
  if (index !== -1 && (index < length - 2 || index === length - 2 && stripped[length - 1] !== "=")) {
    return fail2(new EncodingError({
      kind: "Decode",
      module: "Base64",
      input: stripped,
      message: "Found a '=' character, but it is not at the end"
    }));
  }
  const missingOctets = stripped.endsWith("==") ? 2 : stripped.endsWith("=") ? 1 : 0;
  const decodedLength = 3 * (length / 4) - missingOctets;
  const native = decodeNative(stripped, decodedLength, undefined);
  if (native)
    return succeed2(native);
  if (native === null) {
    const invalid = invalidCharacter.exec(stripped);
    if (invalid !== null) {
      return fail2(new EncodingError({
        kind: "Decode",
        module: "Base64",
        input: stripped,
        message: `Invalid character ${invalid[0]}`
      }));
    }
  }
  try {
    const result = new Uint8Array(decodedLength);
    for (let i = 0, j = 0;i < length; i += 4, j += 3) {
      const buffer = getCode(stripped.charCodeAt(i)) << 18 | getCode(stripped.charCodeAt(i + 1)) << 12 | getCode(stripped.charCodeAt(i + 2)) << 6 | getCode(stripped.charCodeAt(i + 3));
      result[j] = buffer >> 16;
      result[j + 1] = buffer >> 8 & 255;
      result[j + 2] = buffer & 255;
    }
    return succeed2(result);
  } catch (cause) {
    return fail2(new EncodingError({
      kind: "Decode",
      module: "Base64",
      input: stripped,
      message: cause instanceof Error ? cause.message : "Invalid input"
    }));
  }
};
var encodeBytes = (bytes) => {
  const length = bytes.length;
  const toBase64 = Uint8Array.prototype.toBase64;
  if (length >= 32) {
    if (typeof toBase64 === "function")
      return toBase64.call(bytes);
    const encoded = encodeBuffer(bytes, "base64");
    if (encoded !== undefined)
      return encoded;
  }
  return length < 128 ? encodeShort(bytes) : encodeLong(bytes);
};
var encodeShort = (bytes) => {
  const length = bytes.length;
  let result = "";
  let i;
  for (i = 2;i < length; i += 3) {
    result += alphabet[bytes[i - 2] >> 2];
    result += alphabet[(bytes[i - 2] & 3) << 4 | bytes[i - 1] >> 4];
    result += alphabet[(bytes[i - 1] & 15) << 2 | bytes[i] >> 6];
    result += alphabet[bytes[i] & 63];
  }
  if (i === length + 1) {
    result += alphabet[bytes[i - 2] >> 2];
    result += alphabet[(bytes[i - 2] & 3) << 4];
    result += "==";
  }
  if (i === length) {
    result += alphabet[bytes[i - 2] >> 2];
    result += alphabet[(bytes[i - 2] & 3) << 4 | bytes[i - 1] >> 4];
    result += alphabet[(bytes[i - 1] & 15) << 2];
    result += "=";
  }
  return result;
};
var encodeLong = (bytes) => {
  const length = bytes.length;
  const result = new Uint8Array(Math.ceil(length / 3) * 4);
  let i;
  let j = 0;
  for (i = 2;i < length; i += 3, j += 4) {
    result[j] = alphabetCodes[bytes[i - 2] >> 2];
    result[j + 1] = alphabetCodes[(bytes[i - 2] & 3) << 4 | bytes[i - 1] >> 4];
    result[j + 2] = alphabetCodes[(bytes[i - 1] & 15) << 2 | bytes[i] >> 6];
    result[j + 3] = alphabetCodes[bytes[i] & 63];
  }
  if (i === length + 1) {
    result[j] = alphabetCodes[bytes[i - 2] >> 2];
    result[j + 1] = alphabetCodes[(bytes[i - 2] & 3) << 4];
    result[j + 2] = paddingCode;
    result[j + 3] = paddingCode;
  }
  if (i === length) {
    result[j] = alphabetCodes[bytes[i - 2] >> 2];
    result[j + 1] = alphabetCodes[(bytes[i - 2] & 3) << 4 | bytes[i - 1] >> 4];
    result[j + 2] = alphabetCodes[(bytes[i - 1] & 15) << 2];
    result[j + 3] = paddingCode;
  }
  return decoder.decode(result);
};
var encoder = /* @__PURE__ */ new TextEncoder;
var decoder = /* @__PURE__ */ new TextDecoder("utf-8", {
  ignoreBOM: true
});
var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var alphabetCodes = /* @__PURE__ */ encoder.encode(alphabet);
var paddingCode = 61;
var invalidCharacter = /[^A-Za-z0-9+/=]/;
var codes = /* @__PURE__ */ new Uint8Array(123).fill(255);
for (let i = 0;i < alphabet.length; i++)
  codes[/* @__PURE__ */ alphabet.charCodeAt(i)] = i;
codes[61] = 0;
var getCode = (charCode) => {
  if (charCode >= codes.length || codes[charCode] === 255) {
    throw new TypeError(`Invalid character ${String.fromCharCode(charCode)}`);
  }
  return codes[charCode];
};

function resolve2(ast) {
  return ast.checks ? ast.checks[ast.checks.length - 1].annotations : ast.annotations;
}
function resolveAt(key) {
  return (ast) => resolve2(ast)?.[key];
}
var STRUCTURAL_ANNOTATION_KEY = "~structural";
var IDENTIFIER_FALLBACK_KEY = "~identifier";
var SENTINELS_ANNOTATION_KEY = "~sentinels";
var CONSTRUCTOR_ANNOTATION_KEY = "~constructor";
var jsonSchemaAnnotationKeys = ["title", "description", "default", "examples", "readOnly", "writeOnly", "format", "contentEncoding", "contentMediaType", "contentSchema"];
var resolveIdentifier = /* @__PURE__ */ resolveAt("identifier");
var resolveIdentifierFallback = /* @__PURE__ */ resolveAt(IDENTIFIER_FALLBACK_KEY);
var getExpected = /* @__PURE__ */ memoize((ast) => {
  const identifier = resolve2(ast)?.identifier;
  if (typeof identifier === "string")
    return identifier;
  return ast.getExpected(getExpected);
});
var annotationExcludedKeys = /* @__PURE__ */ new Set([SENTINELS_ANNOTATION_KEY, STRUCTURAL_ANNOTATION_KEY, "representation", "arbitraryConstraint", "toJsonSchema", "toCode", "toEquivalence", "toFormatter", "toCodec", "toCodecJson", "toCodecStringTree", "toCodecIso", "toCodecArbitrary"]);

var missing = /* @__PURE__ */ Symbol.for("effect/schema/parser/missing");
var succeed6 = succeed4;
var missingExit = /* @__PURE__ */ succeed6(missing);
var sameExit = /* @__PURE__ */ Object.assign(/* @__PURE__ */ succeed6(missing), {
  [missing]: true
});
var isSameExit = (result) => result[missing] === true;
var toOption = (value) => value === missing ? none2() : some2(value);
var fromOptionExit = (option) => option._tag === "None" ? missingExit : succeed6(option.value);

var TypeId6 = "~effect/SchemaIssue/Issue";
function isIssue(u) {
  return hasProperty2(u, TypeId6) && u[TypeId6] === TypeId6;
}
function hasInput(issue) {
  return Object.hasOwn(issue, "input");
}

class IssueNodeImpl {
  [TypeId6] = TypeId6;
  constructor(input, options) {
    if (options?.reportInput === true && input !== missing) {
      this.input = input;
    }
  }
}
var Filter = class extends IssueNodeImpl {
  _tag = "Filter";
  filter;
  issue;
  constructor(filter, issue, input, options) {
    super(input, options);
    this.filter = filter;
    this.issue = issue;
  }
};
var Encoding = class extends IssueNodeImpl {
  _tag = "Encoding";
  ast;
  issue;
  constructor(ast, issue, input, options) {
    super(input, options);
    this.ast = ast;
    this.issue = issue;
  }
};
var Pointer = class extends IssueNodeImpl {
  _tag = "Pointer";
  path;
  issue;
  constructor(path, issue) {
    super();
    this.path = path;
    this.issue = issue;
  }
};
var MissingKey = class extends IssueNodeImpl {
  _tag = "MissingKey";
  annotations;
  constructor(annotations) {
    super();
    this.annotations = annotations;
  }
};
var UnexpectedKey = class extends IssueNodeImpl {
  _tag = "UnexpectedKey";
  ast;
  constructor(ast, input, options) {
    super(input, options);
    this.ast = ast;
  }
};
var Composite = class extends IssueNodeImpl {
  _tag = "Composite";
  ast;
  issues;
  constructor(ast, issues, input, options) {
    super(input, options);
    this.ast = ast;
    this.issues = issues;
  }
};
var InvalidType = class extends IssueNodeImpl {
  _tag = "InvalidType";
  ast;
  constructor(ast, input, options) {
    super(input, options);
    this.ast = ast;
  }
};
var InvalidValue = class extends IssueNodeImpl {
  _tag = "InvalidValue";
  annotations;
  constructor(annotations, input, options) {
    super(input, options);
    this.annotations = annotations;
  }
};
var AnyOf = class extends IssueNodeImpl {
  _tag = "AnyOf";
  ast;
  issues;
  constructor(ast, issues, input, options) {
    super(input, options);
    this.ast = ast;
    this.issues = issues;
  }
};
var OneOf = class extends IssueNodeImpl {
  _tag = "OneOf";
  ast;
  successes;
  constructor(ast, successes, input, options) {
    super(input, options);
    this.ast = ast;
    this.successes = successes;
  }
};
function makeFilterIssue(entry, input, options) {
  if (isIssue(entry)) {
    return entry;
  }
  if (typeof entry === "string") {
    return new InvalidValue({
      message: entry
    }, input, options);
  }
  const inner = typeof entry.issue === "string" ? new InvalidValue({
    message: entry.issue
  }, input, options) : entry.issue;
  return new Pointer(entry.path, inner);
}
function makeSingle(out, input, options) {
  if (out === undefined) {
    return;
  }
  if (typeof out === "boolean") {
    return out ? undefined : new InvalidValue(undefined, input, options);
  }
  return makeFilterIssue(out, input, options);
}
function normalizeFilterOutput(ast, out, input, options) {
  if (Array.isArray(out)) {
    if (!isReadonlyArrayNonEmpty(out)) {
      return;
    }
    return out.length === 1 ? makeFilterIssue(out[0], input, options) : new Composite(ast, map(out, (entry) => makeFilterIssue(entry, input, options)), input, options);
  }
  return makeSingle(out, input, options);
}
var defaultLeafHook = (issue) => {
  const message = findMessage(issue);
  if (message !== undefined)
    return message;
  switch (issue._tag) {
    case "InvalidType":
      return getExpectedMessage(getExpected(issue.ast), issue);
    case "InvalidValue": {
      const expected = findExpected(issue);
      if (expected !== undefined)
        return getExpectedMessage(expected, issue);
      const input = formatInput(issue);
      return input === undefined ? "Expected a valid value" : `Invalid data ${input}`;
    }
    case "MissingKey":
      return "Missing key";
    case "UnexpectedKey": {
      const input = formatInput(issue);
      return input === undefined ? "Expected no excess property" : `Unexpected key with value ${input}`;
    }
    case "Forbidden":
      return "Forbidden operation";
    case "OneOf": {
      const input = formatInput(issue);
      return input === undefined ? "Expected exactly one member to match" : `Expected exactly one member to match the input ${input}`;
    }
  }
};
var defaultCheckHook = (issue) => findMessage(issue) ?? findMessage(issue.issue);
function formatInput(issue) {
  return hasInput(issue) ? format(issue.input) : undefined;
}
function findExpected(issue) {
  const expected = issue.annotations?.expected;
  return typeof expected === "string" ? expected : undefined;
}
function getExpectedMessage(expected, issue) {
  const input = formatInput(issue);
  return input === undefined ? `Expected ${expected}` : `Expected ${expected}, got ${input}`;
}
function getFilterMessage(issue, checkHook) {
  const message = checkHook(issue);
  if (message !== undefined || issue.issue._tag !== "InvalidValue")
    return message;
  const expected = findExpected(issue.issue);
  return expected === undefined ? getExpectedMessage(formatCheck(issue.filter), issue) : getExpectedMessage(expected, issue.issue);
}
function formatCheck(check) {
  const expected = check.annotations?.expected;
  if (typeof expected === "string")
    return expected;
  switch (check._tag) {
    case "Filter":
      return "<filter>";
    case "FilterGroup":
      return check.checks.map((check) => formatCheck(check)).join(" & ");
  }
}
function makeFormatterDefault() {
  return (issue) => formatIssue(issue, "");
}
var defaultFormatter = /* @__PURE__ */ makeFormatterDefault();
function formatIssue(issue, path, messageOverride) {
  let message;
  switch (issue._tag) {
    case "Filter":
      return formatIssue(issue.issue, path, messageOverride ?? getFilterMessage(issue, defaultCheckHook));
    case "Encoding":
      return formatIssue(issue.issue, path, messageOverride);
    case "Pointer":
      return formatIssue(issue.issue, path + formatPath(issue.path), messageOverride);
    case "Composite":
    case "AnyOf": {
      if (issue._tag === "Composite" || issue.issues.length > 0) {
        return issue.issues.map((issue) => formatIssue(issue, path, messageOverride)).join(`
`);
      }
      message = messageOverride ?? findMessage(issue) ?? getExpectedMessage(getExpected(issue.ast), issue);
      break;
    }
    default:
      message = messageOverride ?? defaultLeafHook(issue);
      break;
  }
  return path ? `${message}
  at ${path}` : message;
}
function findMessage(issue) {
  if (issue._tag === "Pointer" || issue._tag === "Composite")
    return;
  if (issue._tag === "Encoding")
    return findMessage(issue.issue);
  const annotations = issue._tag === "Filter" ? issue.filter.annotations : ("annotations" in issue) ? issue.annotations : issue.ast.annotations;
  const message = annotations?.[issue._tag === "MissingKey" ? "messageMissingKey" : issue._tag === "UnexpectedKey" ? "messageUnexpectedKey" : "message"];
  if (typeof message === "string")
    return message;
}

function getSchemaIssue(cause) {
  let issue;
  for (const reason of cause.reasons) {
    if (!isFailReason2(reason) || !isIssue(reason.error)) {
      return;
    }
    issue ??= reason.error;
  }
  return issue;
}
function getSchemaIssueOrThrow(cause, message) {
  const issue = getSchemaIssue(cause);
  if (issue === undefined) {
    throw new Error(message, {
      cause
    });
  }
  return issue;
}

var makeGetter = (fields) => Object.assign(Object.create(Prototype), fields);
var passthrough_ = /* @__PURE__ */ makeGetter({
  _tag: "Passthrough"
});
function passthrough2() {
  return passthrough_;
}
function transform(f) {
  return makeGetter({
    _tag: "Transform",
    transform: f
  });
}
function transformEffect(f) {
  return makeGetter({
    _tag: "TransformEffect",
    transform: f
  });
}
function transformOptional(f) {
  return makeGetter({
    _tag: "TransformOptional",
    transform: f
  });
}
function transformOptionalEffect(f) {
  return makeGetter({
    _tag: "TransformOptionalEffect",
    transform: f
  });
}
function omit() {
  return transformOptional(() => none2());
}
function withDefault(defaultValue) {
  return transformOptionalEffect((o) => {
    const filtered = filter(o, isNotUndefined);
    return isSome2(filtered) ? succeed5(filtered) : mapEager2(defaultValue, some2);
  });
}
function Number3() {
  return transform(globalThis.Number);
}
function split(options) {
  const separator = options?.separator ?? ",";
  return transform((input) => input === "" ? [] : input.split(separator));
}
function encodeWithWellFormedString(encode) {
  return transformEffect((input, options) => typeof input === "string" && !isWellFormed(input) ? fail5(new InvalidValue({
    expected: "a well-formed Unicode string"
  }, input, options)) : succeed5(encode(input)));
}
function encodeBase64() {
  return encodeWithWellFormedString(encode);
}
function decodeBase64() {
  return transformEffect((input, options) => mapErrorEager2(fromResult2(decode(input)), () => new InvalidValue({
    expected: "a valid Base64 string"
  }, input, options)));
}

var ContentTypeId = /* @__PURE__ */ Symbol.for("~effect/Schema/content");
function getContent(operation) {
  return operation[ContentTypeId];
}

var Middleware = class extends Class {
  _tag = "Middleware";
  decode;
  encode;
  constructor(decode, encode) {
    super();
    this.decode = decode;
    this.encode = encode;
  }
  flip() {
    return new Middleware(this.encode, this.decode);
  }
};
var TypeId7 = "~effect/SchemaTransformation/Transformation";
var Transformation = class extends Class {
  [TypeId7] = TypeId7;
  _tag = "Transformation";
  decode;
  encode;
  constructor(decode, encode) {
    super();
    this.decode = decode;
    this.encode = encode;
  }
  flip() {
    return new Transformation(this.encode, this.decode);
  }
};
function isTransformation(u) {
  return hasProperty2(u, TypeId7) && u[TypeId7] === TypeId7;
}
var makeTransformation = (options) => {
  if (isTransformation(options)) {
    return options;
  }
  return new Transformation(options.decode, options.encode);
};
function transformEffect2(options) {
  return new Transformation(transformEffect(options.decode), transformEffect(options.encode));
}
function transform2(options) {
  return new Transformation(transform(options.decode), transform(options.encode));
}
var passthrough_2 = /* @__PURE__ */ new Transformation(/* @__PURE__ */ passthrough2(), /* @__PURE__ */ passthrough2());
function passthrough3() {
  return passthrough_2;
}
function passthroughSupertype() {
  return passthrough_2;
}
var numberFromString = /* @__PURE__ */ new Transformation(/* @__PURE__ */ Number3(), /* @__PURE__ */ transform((n) => Object.is(n, -0) ? "-0" : globalThis.String(n)));
var urlFromString = /* @__PURE__ */ transformEffect2({
  decode: (s, options) => URL.canParse(s) ? succeed5(new URL(s)) : fail5(new InvalidValue({
    expected: "a valid URL string"
  }, s, options)),
  encode: (url) => succeed5(url.href)
});
var uint8ArrayFromBase64String = /* @__PURE__ */ new Transformation(/* @__PURE__ */ decodeBase64(), /* @__PURE__ */ encodeBase64());

function makeGuard(tag) {
  return (ast) => ast._tag === tag;
}
var isDeclaration = /* @__PURE__ */ makeGuard("Declaration");
var isNever2 = /* @__PURE__ */ makeGuard("Never");
var isLiteral = /* @__PURE__ */ makeGuard("Literal");
var isUniqueSymbol = /* @__PURE__ */ makeGuard("UniqueSymbol");
var isArrays = /* @__PURE__ */ makeGuard("Arrays");
var isObjects = /* @__PURE__ */ makeGuard("Objects");
var isSuspend = /* @__PURE__ */ makeGuard("Suspend");
var Link = class {
  to;
  transformation;
  constructor(to, transformation) {
    this.to = to;
    this.transformation = transformation;
  }
};
var defaultParseOptions = {};
var Context = class {
  isOptional;
  isMutable;
  constructorDefault;
  annotations;
  constructor(isOptional, isMutable, constructorDefault = undefined, annotations = undefined) {
    this.isOptional = isOptional;
    this.isMutable = isMutable;
    this.constructorDefault = constructorDefault;
    this.annotations = annotations;
  }
};
var TypeId8 = "~effect/Schema";

class ASTNodeImpl {
  [TypeId8] = TypeId8;
  annotations;
  checks;
  encoding;
  context;
  constructor(annotations = undefined, checks = undefined, encoding = undefined, context = undefined) {
    this.annotations = annotations;
    this.checks = checks;
    this.encoding = encoding;
    this.context = context;
  }
  toString() {
    return `<${this._tag}>`;
  }
}
function flipChecks(ast) {
  return ast.checks === ast.encodingChecks ? ast : copy(ast, {
    checks: ast.encodingChecks,
    encodingChecks: ast.checks,
    encoding: undefined
  });
}
var Declaration = class extends ASTNodeImpl {
  _tag = "Declaration";
  typeParameters;
  run;
  encodingChecks;
  encodingRun;
  constructor(typeParameters, run, annotations, checks, encoding, context, encodingChecks, encodingRun) {
    super(annotations, checks, encoding, context);
    this.typeParameters = typeParameters;
    this.run = run;
    this.encodingChecks = encodingChecks;
    this.encodingRun = encodingRun;
  }
  getParser() {
    let run;
    return (input, options) => {
      if (input === missing)
        return missingExit;
      run ??= this.run(this.typeParameters);
      try {
        return run(input, this, options);
      } catch (error) {
        return die3(error);
      }
    };
  }
  recur(recur) {
    const typeParameters = mapOrSame(this.typeParameters, recur);
    return typeParameters === this.typeParameters ? this : copy(this, {
      typeParameters,
      encoding: undefined
    });
  }
  flip(recur) {
    const out = flipChecks(this.recur(recur));
    return this.run === this.encodingRun ? out : copy(out, {
      run: this.encodingRun ?? this.run,
      encodingRun: this.run,
      encoding: undefined
    });
  }
  getExpected() {
    const expected = this.annotations?.expected;
    if (typeof expected === "string")
      return expected;
    return "<Declaration>";
  }
};
var Null = class extends ASTNodeImpl {
  _tag = "Null";
  getParser() {
    return fromConst(this, null);
  }
  getExpected() {
    return "null";
  }
};
var null_ = /* @__PURE__ */ new Null;
var Undefined = class extends ASTNodeImpl {
  _tag = "Undefined";
  getParser() {
    return fromConst(this, undefined);
  }
  toCodecJson() {
    return replaceEncoding(this, [undefinedToNull]);
  }
  getExpected() {
    return "undefined";
  }
};
var undefinedToNull = /* @__PURE__ */ new Link(null_, /* @__PURE__ */ new Transformation(/* @__PURE__ */ transform(() => {
  return;
}), /* @__PURE__ */ transform(() => null)));
var undefined_3 = /* @__PURE__ */ new Undefined;
var Never = class extends ASTNodeImpl {
  _tag = "Never";
  getParser() {
    return fromRefinement(this, isNever);
  }
  getExpected() {
    return "never";
  }
};
var never2 = /* @__PURE__ */ new Never;
var Unknown = class extends ASTNodeImpl {
  _tag = "Unknown";
  getParser() {
    return fromRefinement(this, isUnknown);
  }
  getExpected() {
    return "unknown";
  }
};
var unknown = /* @__PURE__ */ new Unknown;
var Literal = class extends ASTNodeImpl {
  _tag = "Literal";
  constructor(literal, annotations, checks, encoding, context) {
    super(annotations, checks, encoding, context);
    if (typeof literal === "number" && !globalThis.Number.isFinite(literal)) {
      throw new Error(`A numeric literal must be finite, got ${format(literal)}`);
    }
    this.literal = literal;
  }
  getParser() {
    const literal = this.literal;
    return fromRefinement(this, (input) => input === literal);
  }
  matchPart(s, _options) {
    return s === globalThis.String(this.literal) ? this.literal : undefined;
  }
  toCodecJson() {
    return typeof this.literal === "bigint" ? literalToString(this) : this;
  }
  toCodecStringTree() {
    return typeof this.literal === "string" ? this : literalToString(this);
  }
  getExpected() {
    return typeof this.literal === "string" ? JSON.stringify(this.literal) : globalThis.String(this.literal);
  }
};
function literalToString(ast) {
  const literalAsString = globalThis.String(ast.literal);
  return replaceEncoding(ast, [new Link(new Literal(literalAsString), new Transformation(transform(() => ast.literal), transform(() => literalAsString)))]);
}
var String4 = class extends ASTNodeImpl {
  _tag = "String";
  getParser() {
    return fromRefinement(this, isString);
  }
  matchPart(s, options) {
    const checks = this.checks;
    return checks && !options.disableChecks && collectIssues(checks, s, undefined, this, options) ? undefined : s;
  }
  getExpected() {
    return "string";
  }
};
var string2 = /* @__PURE__ */ new String4;
var Number4 = class extends ASTNodeImpl {
  _tag = "Number";
  getParser() {
    return fromRefinement(this, isNumber);
  }
  matchKey(s, options) {
    return this._match(isStringNumberRegExp, s, options);
  }
  matchPart(s, options) {
    return this._match(isStringFiniteRegExp, s, options);
  }
  getPrefixEnd(input, pos) {
    templateNumberPrefix.lastIndex = pos;
    return templateNumberPrefix.test(input) ? templateNumberPrefix.lastIndex : pos - 1;
  }
  _match(regexp, s, options) {
    if (!regexp.test(s))
      return;
    const value = globalThis.Number(s);
    if (options.disableChecks || !this.checks)
      return value;
    return collectIssues(this.checks, value, undefined, this, options) ? undefined : value;
  }
  toCodecJson() {
    if (this.checks && (hasCheck(this.checks, "effect/schema/isFinite") || hasCheck(this.checks, "effect/schema/isInt"))) {
      return this;
    }
    return replaceEncoding(this, [numberToJson]);
  }
  toCodecStringTree() {
    if (this.toCodecJson() === this) {
      return replaceEncoding(this, [finiteToString]);
    }
    return replaceEncoding(this, [numberToString]);
  }
  getExpected() {
    return "number";
  }
};
function hasCheck(checks, id) {
  return checks.some((check) => check.annotations?.representation?.id === id || check._tag === "FilterGroup" && hasCheck(check.checks, id));
}
var number2 = /* @__PURE__ */ new Number4;
var Boolean2 = class extends ASTNodeImpl {
  _tag = "Boolean";
  getParser() {
    return fromRefinement(this, isBoolean);
  }
  getExpected() {
    return "boolean";
  }
};
var boolean = /* @__PURE__ */ new Boolean2;
var Arrays = class extends ASTNodeImpl {
  _tag = "Arrays";
  isMutable;
  elements;
  rest;
  encodingChecks;
  constructor(isMutable, elements, rest, annotations, checks, encoding, context, encodingChecks) {
    super(annotations, checks, encoding, context);
    this.isMutable = isMutable;
    this.elements = elements;
    this.rest = rest;
    this.encodingChecks = encodingChecks;
    let hasOptional = false;
    for (let i = 0;i < elements.length; i++) {
      if (isOptional(elements[i])) {
        hasOptional = true;
      } else if (hasOptional) {
        throw new Error("A required element cannot follow an optional element. ts(1257)");
      }
    }
    if (hasOptional && rest.length > 1) {
      throw new Error("A required element cannot follow an optional element. ts(1257)");
    }
    for (let i = 1;i < rest.length; i++) {
      if (isOptional(rest[i])) {
        throw new Error("An optional element cannot follow a rest element. ts(1266)");
      }
    }
  }
  getParser(compile, compileField = compile) {
    const ast = this;
    let elements;
    let rest;
    let itemRefinement;
    const elementLen = ast.elements.length;
    const tailLen = Math.max(0, ast.rest.length - 1);
    function getParser(tailThreshold, index) {
      if (index < elementLen) {
        return elements[index];
      } else if (index >= tailThreshold) {
        return rest[index - tailThreshold + 1];
      }
      return rest[0];
    }
    const finish = (state) => {
      const {
        input,
        len,
        options
      } = state;
      if (ast.rest.length === 0 && len > elementLen) {
        for (let i = elementLen;i < len; i++) {
          const unexpected = new UnexpectedKey(ast, input[i], options);
          const failure = addIssue(state, ast, new Pointer([i], unexpected));
          if (failure)
            return failure;
        }
      }
      if (state.issues) {
        return fail5(new Composite(ast, state.issues, input, options));
      }
      return succeed6(state.output);
    };
    const parse = (input, options) => {
      const len = input.length;
      const concurrency = options.concurrency === undefined ? 1 : resolveConcurrency(options.concurrency);
      const output = [];
      const refinement = concurrency === 1 ? itemRefinement : undefined;
      let start = 0;
      let item;
      if (refinement !== undefined) {
        while (start < len && refinement(item = input[start]))
          output[start++] = item;
        if (start === len)
          return succeed6(output);
      }
      const state = {
        ast,
        getParser,
        input,
        len,
        tailThreshold: Math.max(elementLen, len - tailLen),
        output,
        issues: undefined,
        options
      };
      if (refinement !== undefined) {
        const exit = rest[0].parser(item, options);
        const terminal = stepArray(state, item, exit, start++);
        if (terminal)
          return terminal;
      }
      const end = ast.rest.length === 0 ? elementLen : Math.max(len, elementLen + tailLen);
      const eff = concurrency === 1 ? parseArray(state, input, start, end) : parseArrayConcurrent(state, input, {
        concurrency,
        end
      });
      if (!eff)
        return finish(state);
      if (effectIsExit(eff))
        return flatMapEager2(eff, () => finish(state));
      let first = true;
      return suspend2(() => {
        if (!first)
          return parse(input, options);
        first = false;
        return flatMap3(eff, () => finish(state));
      });
    };
    return (input, options) => {
      if (input === missing)
        return missingExit;
      try {
        if (!Array.isArray(input)) {
          return fail5(new InvalidType(ast, input, options));
        }
        if (!elements) {
          elements = ast.elements.map((ast) => ({
            ast,
            parser: compileField(ast)
          }));
          rest = ast.rest.map((ast) => ({
            ast,
            parser: compileField(ast)
          }));
          if (elementLen === 0 && rest.length === 1)
            itemRefinement = refinements.get(rest[0].parser);
        }
        return parse(input, options);
      } catch (error) {
        return die3(error);
      }
    };
  }
  recur(recur) {
    const elements = mapOrSame(this.elements, recur);
    const rest = mapOrSame(this.rest, recur);
    return elements === this.elements && rest === this.rest ? this : new Arrays(this.isMutable, elements, rest, this.annotations, this.checks, undefined, this.context, this.encodingChecks);
  }
  flip(recur) {
    return flipChecks(this.recur(recur));
  }
  getExpected() {
    return "array";
  }
};
function stepArray(s, item, exit, i) {
  if (exit._tag === "Failure") {
    return wrapPropertyKeyIssue(s, s.ast, i, exit);
  }
  const value = isSameExit(exit) ? item : exit[args];
  if (value !== missing) {
    s.output[i] = value;
  } else {
    const p = s.getParser(s.tailThreshold, i);
    if (isOptional(p.ast))
      return;
    return addIssue(s, s.ast, new Pointer([i], new MissingKey(p.ast.context?.annotations)));
  }
}
var parseArrayOptions = {
  onItem(s, item, i) {
    const value = i < s.len ? item : missing;
    return s.getParser(s.tailThreshold, i).parser(value, s.options);
  },
  step: stepArray
};
var parseArray = /* @__PURE__ */ iterateEager()(parseArrayOptions);
var parseArrayConcurrent = /* @__PURE__ */ iterateConcurrent()(parseArrayOptions);
var wrapPropertyKeyIssue = (s, ast, key, exit) => {
  if (exit.cause.reasons.length === 0) {
    return exit;
  }
  const issue = getSchemaIssue(exit.cause);
  if (issue === undefined) {
    return failCause2(map3(exit.cause, (issue) => new Composite(ast, [new Pointer([key], issue)], s.input, s.options)));
  }
  return addIssue(s, ast, new Pointer([key], issue));
};
var addIssue = (s, ast, issue) => {
  if (s.options.errors !== "all") {
    return fail4(new Composite(ast, [issue], s.input, s.options));
  }
  if (s.issues)
    s.issues.push(issue);
  else
    s.issues = [issue];
};
var FINITE_PATTERN = "[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[Ee][+-]?\\d+)?";
function getIndexSignatureKeys(input, parameter, options = defaultParseOptions) {
  let stringKeys;
  let symbolKeys;
  function go(parameter) {
    switch (parameter._tag) {
      case "String":
      case "TemplateLiteral":
        return (stringKeys ??= Object.keys(input)).filter((k) => parameter.matchPart(k, options) !== undefined);
      case "Number":
        return (stringKeys ??= Object.keys(input)).filter((k) => parameter.matchKey(k, options) !== undefined);
      case "Symbol":
        return (symbolKeys ??= Object.getOwnPropertySymbols(input)).filter((k) => Object.prototype.propertyIsEnumerable.call(input, k) && parameter.matchKey(k, options) !== undefined);
      case "Union":
        return [...new Set(parameter.types.flatMap(go))];
      default:
        return [];
    }
  }
  return go(parameterFromPropertyKey(toEncoded(parameter)));
}
var PropertySignature = class {
  name;
  type;
  constructor(name, type) {
    this.name = name;
    this.type = type;
  }
};
function isIndexSignatureParameterSide(ast) {
  switch (ast._tag) {
    case "String":
    case "Number":
    case "Symbol":
    case "TemplateLiteral":
      return true;
    case "Union":
      return ast.types.every(isIndexSignatureParameterSide);
    default:
      return false;
  }
}
function isIndexSignatureParameterEncodedSide(ast) {
  const encoded = getLastEncoding(ast);
  switch (encoded._tag) {
    case "String":
    case "Number":
    case "Symbol":
    case "TemplateLiteral":
      return true;
    case "Union":
      return encoded.types.every(isIndexSignatureParameterEncodedSide);
    default:
      return false;
  }
}
function isIndexSignatureParameter(ast) {
  return isIndexSignatureParameterSide(ast) && isIndexSignatureParameterEncodedSide(ast);
}
var IndexSignature = class {
  parameter;
  type;
  constructor(parameter, type) {
    if (!isIndexSignatureParameter(parameter)) {
      throw new Error(`Invalid index signature parameter ${parameter._tag}`);
    }
    this.parameter = parameter;
    this.type = type;
    if (isOptional(type) || type.encoding !== undefined && isOptional(toEncoded(type))) {
      throw new Error("Cannot use `Schema.optionalKey` or `Schema.optional` with index signatures. Index signatures already allow keys to be absent; use `Schema.UndefinedOr` to allow `undefined` values.");
    }
  }
};
var Objects = class extends ASTNodeImpl {
  _tag = "Objects";
  propertySignatures;
  indexSignatures;
  encodingChecks;
  constructor(propertySignatures, indexSignatures, annotations, checks, encoding, context, encodingChecks) {
    super(annotations, checks, encoding, context);
    this.propertySignatures = propertySignatures;
    this.indexSignatures = indexSignatures;
    this.encodingChecks = encodingChecks;
  }
  getParser(compile, compileField = compile) {
    const ast = this;
    const hasProperties = ast.propertySignatures.length;
    const indexCount = ast.indexSignatures.length;
    if (!hasProperties && !indexCount) {
      return fromRefinement(ast, isNotNullish);
    }
    let properties;
    let indexes;
    const compileMembers = () => {
      if (!properties) {
        properties = ast.propertySignatures.map((ps) => ({
          parser: compileField(ps.type),
          name: ps.name,
          type: ps.type,
          ownOnly: requiresOwnProperty(ps.name)
        }));
        indexes = indexCount ? ast.indexSignatures.map((is) => ({
          is,
          parserKey: compile(parameterFromPropertyKey(is.parameter)),
          parserValue: compileField(is.type)
        })) : undefined;
      }
      return properties;
    };
    const makeFallback = () => {
      const expectedKeys = new Set(ast.propertySignatures.map((ps) => typeof ps.name === "number" ? globalThis.String(ps.name) : ps.name));
      const finishIndex = (s, key, k2, inputValue, exitValue) => {
        if (exitValue._tag === "Failure") {
          return wrapPropertyKeyIssue(s, ast, key, exitValue) ?? void_2;
        }
        const value = isSameExit(exitValue) ? inputValue : exitValue[args];
        if (k2 !== missing && value !== missing) {
          if (hasProperties && (expectedKeys.has(key) || expectedKeys.has(typeof k2 === "number" ? globalThis.String(k2) : k2)))
            return void_2;
          assignProperty(s.out, k2, value);
        }
        return void_2;
      };
      const parseIndex = (s, key, index, exitKey) => {
        if (!exitKey) {
          const eff = index.parserKey(key, s.options);
          if (!effectIsExit(eff)) {
            return flatMap3(exit2(eff), (exit) => parseIndex(s, key, index, exit));
          }
          exitKey = eff;
        }
        if (exitKey._tag === "Failure") {
          return wrapPropertyKeyIssue(s, ast, key, exitKey) ?? void_2;
        }
        const k2 = isSameExit(exitKey) ? key : exitKey[args];
        const inputValue = s.input[key];
        const result = index.parserValue(inputValue, s.options);
        return effectIsExit(result) ? finishIndex(s, key, k2, inputValue, result) : flatMap3(exit2(result), (exit) => finishIndex(s, key, k2, inputValue, exit));
      };
      const parseStringIndex = (s, key, index) => {
        const inputValue = s.input[key];
        const result = index.parserValue(inputValue, s.options);
        return effectIsExit(result) ? finishIndex(s, key, key, inputValue, result) : flatMap3(exit2(result), (exit) => finishIndex(s, key, key, inputValue, exit));
      };
      const parseIndexes = indexCount ? iterateConcurrent()({
        onItem: (s, [key, index]) => index.is.parameter === string2 ? parseStringIndex(s, key, index) : parseIndex(s, key, index),
        step: (_s, _item, exit) => exit._tag === "Failure" ? exit : undefined
      }) : undefined;
      return fnUntracedEager2(function* (input, options) {
        if (input === missing) {
          return missing;
        }
        if (!(typeof input === "object" && input !== null && !Array.isArray(input))) {
          return yield* fail5(new InvalidType(ast, input, options));
        }
        compileMembers();
        const record = input;
        const out = {};
        const state = {
          ast,
          input: record,
          out,
          issues: undefined,
          options
        };
        const onExcessPropertyError = options.onExcessProperty === "error";
        const concurrency = options.concurrency === undefined ? 1 : resolveConcurrency(options.concurrency);
        const indexKeys = indexCount && onExcessPropertyError ? ast.indexSignatures.map((index) => getIndexSignatureKeys(record, index.parameter, options)) : undefined;
        if (onExcessPropertyError) {
          const coveredKeys = indexKeys ? new Set(expectedKeys) : expectedKeys;
          if (indexKeys) {
            for (const keys of indexKeys) {
              for (const key of keys)
                coveredKeys.add(key);
            }
          }
          const inputKeys = ownEnumerableKeys(record);
          for (let i = 0;i < inputKeys.length; i++) {
            const key = inputKeys[i];
            if (!coveredKeys.has(key)) {
              const unexpected = new UnexpectedKey(ast, record[key], options);
              const failure = addIssue(state, ast, new Pointer([key], unexpected));
              if (failure)
                return yield* failure;
            }
          }
        }
        if (hasProperties) {
          const eff = concurrency === 1 ? parseProperties(state, properties) : parsePropertiesConcurrent(state, properties, {
            concurrency
          });
          if (eff)
            yield* eff;
        }
        if (indexCount && concurrency === 1) {
          for (let i = 0;i < indexCount; i++) {
            const index = indexes[i];
            const parse = index.is.parameter === string2 ? parseStringIndex : parseIndex;
            const keys = indexKeys?.[i] ?? (index.is.parameter === string2 ? Object.keys(record) : getIndexSignatureKeys(record, index.is.parameter, options));
            for (let j = 0;j < keys.length; j++) {
              const eff = parse(state, keys[j], index);
              if (!effectIsExit(eff))
                yield* eff;
              else if (eff._tag === "Failure")
                return yield* eff;
            }
          }
        } else if (parseIndexes) {
          const keyPairs = empty2();
          for (let i = 0;i < indexCount; i++) {
            const index = indexes[i];
            const keys = indexKeys?.[i] ?? (index.is.parameter === string2 ? Object.keys(record) : getIndexSignatureKeys(record, index.is.parameter, options));
            for (let j = 0;j < keys.length; j++) {
              keyPairs.push([keys[j], index]);
            }
          }
          const eff = parseIndexes(state, keyPairs, {
            concurrency
          });
          if (eff)
            yield* eff;
        }
        if (state.issues) {
          return yield* fail5(new Composite(ast, state.issues, input, options));
        }
        return out;
      });
    };
    if (indexCount)
      return makeFallback();
    let fallback;
    const resume = (snapshot, index, pending) => {
      const property = properties[index];
      return flatMap3(exit2(pending), (exit) => {
        const state = {
          ...snapshot,
          out: {
            ...snapshot.out
          }
        };
        const terminal = stepProperty(state, property, exit);
        if (terminal)
          return terminal;
        const done = () => succeed6(state.out);
        const eff = parseProperties(state, properties.slice(index + 1));
        return eff ? flatMapEager2(eff, done) : done();
      });
    };
    return (input, options) => {
      if (input === missing)
        return missingExit;
      if (options.errors === "all" || options.onExcessProperty !== undefined || options.concurrency !== undefined && resolveConcurrency(options.concurrency) !== 1) {
        return (fallback ??= makeFallback())(input, options);
      }
      if (!(typeof input === "object" && input !== null && !Array.isArray(input))) {
        return fail5(new InvalidType(ast, input, options));
      }
      const props = compileMembers();
      const record = input;
      const out = {};
      const state = {
        ast,
        input: record,
        out,
        issues: undefined,
        options
      };
      try {
        for (let index = 0;index < props.length; index++) {
          const property = props[index];
          const name = property.name;
          const hasKey = property.ownOnly ? Object.hasOwn(record, name) : (name in record);
          const value = hasKey ? record[name] : missing;
          const exit = property.parser(value, options);
          if (!effectIsExit(exit)) {
            return resume(state, index, exit);
          }
          if (isSameExit(exit)) {
            if (hasKey)
              assignProperty(out, name, value);
            continue;
          }
          const terminal = stepProperty(state, property, exit);
          if (terminal)
            return terminal;
        }
      } catch (error) {
        return die3(error);
      }
      return succeed6(out);
    };
  }
  recur(recur, recurParameter = recur) {
    const props = mapOrSame(this.propertySignatures, (ps) => {
      const t = recur(ps.type);
      return t === ps.type ? ps : new PropertySignature(ps.name, t);
    });
    const indexes = mapOrSame(this.indexSignatures, (is) => {
      const p = recurParameter(is.parameter);
      const t = recur(is.type);
      return p === is.parameter && t === is.type ? is : new IndexSignature(p, t);
    });
    return props === this.propertySignatures && indexes === this.indexSignatures ? this : copy(this, {
      propertySignatures: props,
      indexSignatures: indexes,
      encoding: undefined
    });
  }
  flip(recur) {
    return flipChecks(this.recur(recur));
  }
  getExpected() {
    if (this.propertySignatures.length === 0 && this.indexSignatures.length === 0)
      return "object | array";
    return "object";
  }
};
function stepProperty(s, p, exit) {
  if (exit._tag === "Failure") {
    return wrapPropertyKeyIssue(s, s.ast, p.name, exit);
  }
  if (isSameExit(exit))
    return;
  const value = exit[args];
  if (value !== missing) {
    assignProperty(s.out, p.name, value);
    return;
  }
  delete s.out[p.name];
  if (!isOptional(p.type)) {
    return addIssue(s, s.ast, new Pointer([p.name], new MissingKey(p.type.context?.annotations)));
  }
}
var parsePropertiesOptions = {
  onItem(s, p) {
    if (!(p.ownOnly ? Object.hasOwn(s.input, p.name) : (p.name in s.input))) {
      return p.parser(missing, s.options);
    }
    const value = s.input[p.name];
    assignProperty(s.out, p.name, value);
    return p.parser(value, s.options);
  },
  step: stepProperty
};
var parseProperties = /* @__PURE__ */ iterateEager()(parsePropertiesOptions);
var parsePropertiesConcurrent = /* @__PURE__ */ iterateConcurrent()(parsePropertiesOptions);
function combineChecks(a, b) {
  if (!a)
    return b;
  if (!b)
    return a;
  return [...a, ...b];
}
function struct(fields, checks, annotations) {
  return new Objects(ownEnumerableKeys(fields).map((key) => {
    return new PropertySignature(key, fields[key].ast);
  }), [], annotations, checks);
}
function getAST(self) {
  return self.ast;
}
function tuple(elements, checks = undefined) {
  return new Arrays(false, elements.map((e) => e.ast), [], undefined, checks);
}
function union(members, options, checks) {
  return new Union(members.map(getAST), options, undefined, checks);
}
function structWithRest(ast, records) {
  if (ast.encoding || records.some((r) => r.encoding)) {
    throw new Error("StructWithRest does not support encodings");
  }
  let propertySignatures = ast.propertySignatures;
  let indexSignatures = ast.indexSignatures;
  let checks = ast.checks;
  for (const record of records) {
    for (const propertySignature of record.propertySignatures) {
      if (propertySignatures.some((ps) => ps.name === propertySignature.name)) {
        throw new Error(`Duplicate identifier: ${JSON.stringify(propertySignature.name)}. ts(2300)`);
      }
    }
    propertySignatures = propertySignatures.concat(record.propertySignatures);
    indexSignatures = indexSignatures.concat(record.indexSignatures);
    checks = combineChecks(checks, record.checks);
  }
  return new Objects(propertySignatures, indexSignatures, undefined, checks);
}
function tupleWithRest(ast, rest) {
  if (ast.encoding) {
    throw new Error("TupleWithRest does not support encodings");
  }
  return new Arrays(ast.isMutable, ast.elements, rest, undefined, ast.checks);
}
function mutable(ast) {
  if (ast.encoding) {
    throw new Error("mutable does not support encodings");
  }
  return new Arrays(true, ast.elements, ast.rest, ast.annotations, ast.checks, undefined, ast.context, ast.encodingChecks);
}
var toCandidate = /* @__PURE__ */ memoizeIdempotent((ast) => {
  while (true) {
    if (isSuspend(ast))
      return unknown;
    const encoding = ast.encoding;
    if (!encoding) {
      return ast.recur?.(toCandidate, identity) ?? ast;
    }
    if (encoding.some((link) => link.transformation._tag === "Middleware" && link.transformation.decode !== identity))
      return unknown;
    ast = encoding[encoding.length - 1].to;
  }
});
function getCandidateTypes(ast) {
  switch (ast._tag) {
    case "Null":
      return ["null"];
    case "Undefined":
      return ["undefined"];
    case "String":
    case "TemplateLiteral":
      return ["string"];
    case "Number":
      return ["number"];
    case "Boolean":
      return ["boolean"];
    case "Symbol":
    case "UniqueSymbol":
      return ["symbol"];
    case "BigInt":
      return ["bigint"];
    case "Arrays":
      return ["array"];
    case "ObjectKeyword":
      return ["object", "array", "function"];
    case "Objects":
      return ast.propertySignatures.length || ast.indexSignatures.length ? ["object"] : ["string", "number", "boolean", "symbol", "bigint", "object", "array", "function"];
    case "Enum":
      return Array.from(new Set(ast.enums.map(([, v]) => typeof v)));
    case "Literal":
      return [typeof ast.literal];
    case "Union":
      return Array.from(new Set(ast.types.flatMap(getCandidateTypes)));
    default:
      return ["null", "undefined", "string", "number", "boolean", "symbol", "bigint", "object", "array", "function"];
  }
}
function collectSentinels(ast) {
  switch (ast._tag) {
    default:
      return [];
    case "Declaration": {
      const s = ast.annotations?.[SENTINELS_ANNOTATION_KEY];
      return Array.isArray(s) ? s : [];
    }
    case "Objects":
      return ast.propertySignatures.flatMap((ps) => {
        const type = ps.type;
        if (!isOptional(type)) {
          if (isLiteral(type)) {
            return [{
              key: ps.name,
              literal: type.literal
            }];
          }
          if (isUniqueSymbol(type)) {
            return [{
              key: ps.name,
              literal: type.symbol
            }];
          }
        }
        return [];
      });
    case "Arrays":
      return ast.elements.flatMap((e, i) => {
        if (!isOptional(e)) {
          if (isLiteral(e)) {
            return [{
              key: i,
              literal: e.literal
            }];
          }
          if (isUniqueSymbol(e)) {
            return [{
              key: i,
              literal: e.symbol
            }];
          }
        }
        return [];
      });
    case "Union": {
      if (ast.types.length === 0)
        return [];
      const members = ast.types.map((type) => collectSentinels(toCandidate(type)));
      return members[0].filter((s) => members.every((sentinels) => sentinels.some((o) => o.key === s.key && o.literal === s.literal)));
    }
    case "Suspend":
      return collectSentinels(ast.thunk());
  }
}
var candidateIndexCache = /* @__PURE__ */ new WeakMap;
var emptyCandidates = /* @__PURE__ */ Object.freeze([]);
var getRuntimeType = (input) => input === null ? "null" : Array.isArray(input) ? "array" : typeof input;
var objectPrototypeKeys = /* @__PURE__ */ new Set(Reflect.ownKeys(Object.prototype)).add("__proto__");
var requiresOwnProperty = (key) => objectPrototypeKeys.has(typeof key === "number" ? globalThis.String(key) : key);
var hasPropertySignature = (input, key) => Object.hasOwn(input, key) || (key in input) && !requiresOwnProperty(key);
function getCandidateIndex(types) {
  let index = candidateIndexCache.get(types);
  if (index)
    return index;
  let bySentinel;
  let sentinelCandidateCount = 0;
  let otherwise;
  let literalCandidates;
  let onlyLiterals = true;
  const literalOf = [];
  for (let i = 0;i < types.length; i++) {
    const a = types[i];
    const encoded = toCandidate(a);
    if (isNever2(encoded))
      continue;
    if (isLiteral(encoded) || isUniqueSymbol(encoded)) {
      literalCandidates ??= new Map;
      const literal = isLiteral(encoded) ? encoded.literal : encoded.symbol;
      literalOf[i] = literal;
      let arr = literalCandidates.get(literal);
      if (!arr)
        literalCandidates.set(literal, arr = []);
      arr.push(i);
    } else {
      onlyLiterals = false;
    }
    const sentinels = collectSentinels(encoded);
    if (sentinels.length) {
      bySentinel ??= new Map;
      sentinelCandidateCount++;
      for (const {
        key,
        literal
      } of sentinels) {
        let entry = bySentinel.get(key);
        if (!entry)
          bySentinel.set(key, entry = [new Map, new Set]);
        entry[1].add(i);
        let indexes = entry[0].get(literal);
        if (!indexes)
          entry[0].set(literal, indexes = new Set);
        indexes.add(i);
      }
    } else {
      otherwise ??= {};
      const candidateTypes = getCandidateTypes(encoded);
      for (const t of candidateTypes)
        (otherwise[t] ??= []).push(i);
    }
  }
  const fallbacks = {};
  const getFallback = (type) => fallbacks[type] ??= Object.freeze(otherwise?.[type] ?? emptyCandidates);
  if (onlyLiterals && literalCandidates) {
    literalCandidates.forEach(Object.freeze);
    index = (input) => literalCandidates.get(input) ?? emptyCandidates;
  } else if (bySentinel?.size === 1 && !otherwise) {
    const [key, [byValue]] = bySentinel.entries().next().value;
    const candidates = new Map;
    for (const [literal, indexes] of byValue) {
      candidates.set(literal, Object.freeze(Array.from(indexes)));
    }
    const all = Object.freeze(types.map((_, i) => i));
    index = (input, isConstructor) => {
      if (isObjectKeyword(input)) {
        const value = hasPropertySignature(input, key) ? input[key] : undefined;
        if (value !== undefined)
          return candidates.get(value) ?? emptyCandidates;
        if (isConstructor)
          return all;
      }
      return emptyCandidates;
    };
  } else if (bySentinel) {
    let commonSentinel;
    for (const entry of bySentinel) {
      if ((!commonSentinel || entry[1][0].size > commonSentinel[1][0].size) && entry[1][1].size === sentinelCandidateCount) {
        commonSentinel = entry;
      }
    }
    index = (input, isConstructor) => {
      const runtimeType = getRuntimeType(input);
      if (!isObjectKeyword(input))
        return getFallback(runtimeType);
      const selected = new Set(otherwise?.[runtimeType]);
      let directKey;
      if (commonSentinel) {
        const [key, [byValue]] = commonSentinel;
        const hasKey = hasPropertySignature(input, key);
        const value = hasKey ? input[key] : undefined;
        if (hasKey && (!isConstructor || value !== undefined)) {
          const match = byValue.get(value);
          if (!match)
            return getFallback(runtimeType);
          for (const i of match)
            selected.add(i);
          directKey = key;
        }
      }
      if (directKey === undefined) {
        for (const [key, [byValue, all]] of bySentinel) {
          const hasKey = hasPropertySignature(input, key);
          const value = hasKey ? input[key] : undefined;
          if (hasKey && (!isConstructor || value !== undefined)) {
            const match = byValue.get(value);
            if (match) {
              for (const i of match)
                selected.add(i);
            }
          } else if (isConstructor) {
            for (const i of all)
              selected.add(i);
          }
        }
      }
      for (const [key, [byValue, all]] of bySentinel) {
        if (key === directKey)
          continue;
        const hasKey = hasPropertySignature(input, key);
        const value = hasKey ? input[key] : undefined;
        if (hasKey && (!isConstructor || value !== undefined)) {
          const match = byValue.get(value);
          for (const i of selected) {
            if (all.has(i) && !match?.has(i))
              selected.delete(i);
          }
        }
      }
      return Array.from(selected).sort((a, b) => a - b);
    };
  } else {
    index = (input) => {
      const fallback = getFallback(getRuntimeType(input));
      return literalCandidates ? fallback.filter((i) => literalOf[i] === undefined || literalOf[i] === input) : fallback;
    };
  }
  candidateIndexCache.set(types, index);
  return index;
}
var Union = class extends ASTNodeImpl {
  _tag = "Union";
  types;
  options;
  encodingChecks;
  constructor(types, options, annotations, checks, encoding, context, encodingChecks) {
    super(annotations, checks, encoding, context);
    this.types = types;
    this.options = options;
    this.encodingChecks = encodingChecks;
  }
  getParser(compile, compileField) {
    const ast = this;
    const isConstructor = compileField !== undefined;
    const parsers = [];
    const parser = (i) => parsers[i] ??= compile(ast.types[i]);
    let index;
    return (input, options) => {
      if (input === missing) {
        return missingExit;
      }
      const candidates = (index ??= getCandidateIndex(ast.types))(input, isConstructor);
      if (candidates.length === 0) {
        return fail5(new AnyOf(ast, [], input, options));
      }
      if (candidates.length === 1) {
        const result = parser(candidates[0])(input, options);
        if (result._tag === "Success")
          return result;
        return effectIsExit(result) ? failSingleUnionCandidate(ast, result.cause, input, options) : catchSingleUnionCandidate(ast, result, input, options);
      }
      return parseUnionCandidates(ast, parser, candidates, input, options);
    };
  }
  recur(recur) {
    const types = mapOrSame(this.types, recur);
    return types === this.types ? this : copy(this, {
      types,
      encoding: undefined
    });
  }
  flip(recur) {
    return flipChecks(this.recur(recur));
  }
  matchPart(s, options) {
    for (const type of this.types) {
      const out = type.matchPart(s, options);
      if (out !== undefined)
        return out;
    }
    return;
  }
  getExpected(getExpected) {
    const expected = this.annotations?.expected;
    if (typeof expected === "string")
      return expected;
    if (this.types.length === 0)
      return "never";
    const types = this.types.map((type) => {
      const encoded = toEncoded(type);
      switch (encoded._tag) {
        case "Arrays": {
          const literals = encoded.elements.filter(isLiteral);
          if (literals.length > 0) {
            return `${formatIsMutable(encoded.isMutable)}[ ${literals.map((e) => getExpected(e) + formatIsOptional(e.context?.isOptional)).join(", ")}, ... ]`;
          }
          break;
        }
        case "Objects": {
          const literals = encoded.propertySignatures.filter((ps) => isLiteral(ps.type));
          if (literals.length > 0) {
            return `{ ${literals.map((ps) => `${formatIsMutable(ps.type.context?.isMutable)}${formatPropertyKey(ps.name)}${formatIsOptional(ps.type.context?.isOptional)}: ${getExpected(ps.type)}`).join(", ")}, ... }`;
          }
          break;
        }
      }
      return getExpected(encoded);
    });
    return Array.from(new Set(types)).join(" | ");
  }
};
function failSingleUnionCandidate(ast, cause, input, options) {
  const issue = getSchemaIssue(cause);
  if (!issue)
    return failCause2(cause);
  return fail4(new AnyOf(ast, [issue], input, options));
}
function catchSingleUnionCandidate(ast, result, input, options) {
  return catchCause2(result, (cause) => failSingleUnionCandidate(ast, cause, input, options));
}
function parseUnionCandidates(ast, parser, candidates, input, options) {
  const state = {
    ast,
    parser,
    input,
    out: undefined,
    successes: ast.options?.mode === "oneOf" ? [] : undefined,
    issues: undefined,
    options
  };
  const eff = parseUnion(state, candidates);
  if (!eff) {
    if (state.out)
      return state.out;
    return fail5(new AnyOf(ast, state.issues ?? [], input, options));
  }
  if (effectIsExit(eff))
    return resumeUnion(eff, state);
  let first = true;
  return suspend2(() => {
    if (!first)
      return parseUnionCandidates(ast, parser, candidates, input, options);
    first = false;
    return resumeUnion(eff, state);
  });
}
function resumeUnion(eff, state) {
  return flatMapEager2(eff, (_) => {
    if (state.out)
      return isSameExit(state.out) ? succeed5(state.input) : state.out;
    return fail5(new AnyOf(state.ast, state.issues ?? [], state.input, state.options));
  });
}
var parseUnion = /* @__PURE__ */ iterateEager()({
  onItem(s, i) {
    return s.parser(i)(s.input, s.options);
  },
  step(s, i, exit) {
    if (exit._tag === "Failure") {
      const issue = getSchemaIssue(exit.cause);
      if (issue === undefined) {
        return exit;
      }
      if (s.issues)
        s.issues.push(issue);
      else
        s.issues = [issue];
    } else {
      if (s.out && s.successes) {
        s.successes.push(s.ast.types[i]);
        return fail4(new OneOf(s.ast, s.successes, s.input, s.options));
      }
      s.out = exit;
      if (s.successes) {
        s.successes.push(s.ast.types[i]);
      } else {
        return void_2;
      }
    }
  }
});
var nonFiniteLiterals = /* @__PURE__ */ new Union([/* @__PURE__ */ new Literal("Infinity"), /* @__PURE__ */ new Literal("-Infinity"), /* @__PURE__ */ new Literal("NaN")]);
function formatIsMutable(isMutable) {
  return isMutable ? "" : "readonly ";
}
function formatIsOptional(isOptional) {
  return isOptional ? "?" : "";
}
function memoizeThunk(thunk) {
  let ast;
  return () => ast ??= thunk();
}
var Filter2 = class extends Class {
  _tag = "Filter";
  run;
  annotations;
  aborted;
  constructor(run, annotations = undefined, aborted = false) {
    super();
    this.run = run;
    this.annotations = annotations;
    this.aborted = aborted;
  }
  annotate(annotations) {
    return new Filter2(this.run, {
      ...this.annotations,
      ...annotations
    }, this.aborted);
  }
  abort() {
    return new Filter2(this.run, this.annotations, true);
  }
  and(other, annotations) {
    return new FilterGroup([this, other], annotations);
  }
};
var FilterGroup = class extends Class {
  _tag = "FilterGroup";
  checks;
  annotations;
  constructor(checks, annotations = undefined) {
    super();
    this.checks = checks;
    this.annotations = annotations;
  }
  annotate(annotations) {
    return new FilterGroup(this.checks, {
      ...this.annotations,
      ...annotations
    });
  }
  and(other, annotations) {
    return new FilterGroup([this, other], annotations);
  }
};
function makeFilter(filter, annotations, aborted = false) {
  return new Filter2((input, ast, options) => normalizeFilterOutput(ast, filter(input, ast, options), input, options), annotations, aborted);
}
function isFinite(annotations) {
  return makeFilter((n) => globalThis.Number.isFinite(n), {
    expected: "a finite number",
    representation: {
      id: "effect/schema/isFinite",
      payload: null
    },
    toJsonSchema: () => ({
      type: "number"
    }),
    arbitraryConstraint: {
      number: "finite"
    },
    ...annotations
  });
}
var finite = /* @__PURE__ */ appendChecks(number2, [/* @__PURE__ */ isFinite()]);
var numberToJson = /* @__PURE__ */ new Link(/* @__PURE__ */ new Union([finite, nonFiniteLiterals]), /* @__PURE__ */ new Transformation(/* @__PURE__ */ Number3(), /* @__PURE__ */ transform((n) => globalThis.Number.isFinite(n) ? n : globalThis.String(n))));
function isPattern(regExp, annotations) {
  const copy = new globalThis.RegExp(regExp);
  const payload = {
    source: copy.source,
    flags: copy.flags
  };
  return makeFilter((s) => {
    copy.lastIndex = 0;
    return copy.test(s);
  }, {
    expected: `a string matching the RegExp ${payload.source}`,
    representation: {
      id: "effect/schema/isPattern",
      payload
    },
    toJsonSchema: () => [{}, true],
    arbitraryConstraint: {
      patterns: [payload]
    },
    ...annotations
  });
}
var bodyOwners = /* @__PURE__ */ new WeakMap;
function copy(ast, changes) {
  return Object.assign(Object.create(Object.getPrototypeOf(ast)), ast, changes);
}
function copyBody(ast, changes) {
  const out = copy(ast, changes);
  bodyOwners.set(out, getContextOwner(ast));
  return out;
}
function getContextOwner(ast) {
  const existing = bodyOwners.get(ast);
  if (existing !== undefined)
    return existing;
  if (ast.encoding === undefined)
    return ast;
  const owner = copy(ast, {
    encoding: undefined
  });
  bodyOwners.set(ast, owner);
  return owner;
}
function replaceEncoding(ast, encoding) {
  return ast.encoding === encoding ? ast : copyBody(ast, {
    encoding
  });
}
function replaceContext(ast, context) {
  if (ast.context === context) {
    return ast;
  }
  const owner = getContextOwner(ast);
  if (owner.context === context && owner.encoding === ast.encoding) {
    return owner;
  }
  return copyBody(ast, {
    context
  });
}
function getLastEncoding(ast) {
  return ast.encoding ? getLastEncoding(ast.encoding[ast.encoding.length - 1].to) : ast;
}
function annotate(ast, annotations) {
  if (ast.checks) {
    return replaceChecks(ast, mapLast(ast.checks, (check) => check.annotate(annotations)));
  }
  return copy(ast, {
    annotations: {
      ...ast.annotations,
      ...annotations
    }
  });
}
function replaceChecks(ast, checks) {
  if (ast._tag === "Suspend" && checks) {
    throw new Error("Cannot add checks to Suspend");
  }
  if (ast.checks === checks) {
    return ast;
  }
  return copy(ast, {
    checks
  });
}
function appendChecks(ast, checks) {
  return replaceChecks(ast, combineChecks(ast.checks, checks));
}
function mapLink(link, f) {
  const to = f(link.to);
  return to === link.to ? link : new Link(to, link.transformation);
}
function mapLast(items, f) {
  const last = items[items.length - 1];
  const out = f(last);
  if (last === out)
    return items;
  const copy = [...items];
  copy[copy.length - 1] = out;
  return copy;
}
function updateLastLink(encoding, f) {
  return mapLast(encoding, (link) => mapLink(link, f));
}
function applyToLastLink(f) {
  return (ast) => ast.encoding ? replaceEncoding(ast, updateLastLink(ast.encoding, f)) : ast;
}
function replaceContextLastLink(ast, context) {
  return applyToLastLink((ast) => replaceContext(ast, context))(ast);
}
function applyToSelfOrLastLinkEncodingIdempotent(f, options) {
  function out(ast) {
    if (ast.encoding) {
      const last = ast.encoding[ast.encoding.length - 1];
      return options?.stopAt?.(last) ? ast : replaceEncoding(ast, updateLastLink(ast.encoding, out));
    }
    return f(ast);
  }
  return memoizeIdempotent(out);
}
function middlewareDecoding(ast, middleware) {
  return appendTransformation(ast, middleware, toType(ast));
}
function appendTransformation(from, transformation, to) {
  const link = new Link(from, transformation);
  return replaceEncoding(to, to.encoding ? [...to.encoding, link] : [link]);
}
function mapOrSame(as, f) {
  let out;
  for (let i = 0;i < as.length; i++) {
    const a = as[i];
    const fa = f(a);
    if (out) {
      out[i] = fa;
    } else if (fa !== a) {
      out = new Array(as.length);
      for (let j = 0;j < i; j++) {
        out[j] = as[j];
      }
      out[i] = fa;
    }
  }
  return out ?? as;
}
function updateContext2(ast, optional = isOptional(ast), mutable = isMutable(ast), constructorDefault = ast.context?.constructorDefault, annotations = ast.context?.annotations) {
  return replaceContext(ast, new Context(optional, mutable, constructorDefault, annotations));
}
function setContextFlag(key) {
  const optional = key === "isOptional" ? true : undefined;
  const mutable = key === "isMutable" ? true : undefined;
  const set = memoizeIdempotent((ast) => last(ast.context?.[key] ? ast : updateContext2(ast, optional, mutable)));
  const last = applyToLastLink(set);
  return set;
}
function annotateKey(ast, annotations) {
  return updateContext2(ast, undefined, undefined, undefined, ast.context ? {
    ...ast.context.annotations,
    ...annotations
  } : annotations);
}
var optionalKey = /* @__PURE__ */ setContextFlag("isOptional");
var optional = /* @__PURE__ */ memoize((ast) => optionalKey(new Union([ast, undefined_3])));
var mutableKey = /* @__PURE__ */ setContextFlag("isMutable");
function withConstructorDefault(ast, defaultValue) {
  return updateContext2(ast, undefined, undefined, defaultValue);
}
function decodeTo(from, to, transformation) {
  return appendTransformation(from, transformation, to);
}
function parseParameter(ast) {
  const literals = [];
  const parameters = [];
  function addLiteral(literal) {
    if (!literals.includes(literal)) {
      literals.push(literal);
    }
  }
  function go(ast) {
    switch (ast._tag) {
      case "Literal":
        if (isPropertyKey(ast.literal)) {
          addLiteral(ast.literal);
        }
        return;
      case "UniqueSymbol":
        addLiteral(ast.symbol);
        return;
      case "Enum":
        for (const [, value] of ast.enums) {
          addLiteral(value);
        }
        return;
      case "Never":
        return;
      case "Union":
        for (let i = 0;i < ast.types.length; i++) {
          go(ast.types[i]);
        }
        return;
      default:
        parameters.push(ast);
    }
  }
  go(ast);
  return {
    literals,
    parameters
  };
}
function record2(key, value) {
  const {
    literals,
    parameters: indexSignatures
  } = parseParameter(key);
  return new Objects(literals.map((literal) => new PropertySignature(literal, value)), indexSignatures.map((parameter) => new IndexSignature(parameter, value)));
}
function isOptional(ast) {
  return ast.context?.isOptional ?? false;
}
function isMutable(ast) {
  return ast.context?.isMutable ?? false;
}
function isStructuralCheck(check) {
  return check.annotations?.[STRUCTURAL_ANNOTATION_KEY] === true || check._tag === "FilterGroup" && check.checks.every(isStructuralCheck);
}
function extractStructuralChecks(checks) {
  function extract(check) {
    if (isStructuralCheck(check))
      return [check];
    return check._tag === "FilterGroup" ? check.checks.flatMap(extract) : [];
  }
  const out = checks.flatMap(extract);
  return isArrayNonEmpty2(out) ? out : undefined;
}
function everyNode(root, predicate, proven) {
  const nodes = new Set([root]);
  for (const ast of nodes) {
    if (proven?.has(ast))
      continue;
    if (!predicate(ast))
      return false;
    if (!isSuspend(ast) && "recur" in ast)
      ast.recur(visit);
  }
  if (proven) {
    for (const ast of nodes) {
      proven.add(ast);
    }
  }
  return true;
  function visit(child) {
    nodes.add(child);
    return child;
  }
}
var preservesShape = /* @__PURE__ */ new WeakSet;
function projectChecks(ast, checks) {
  const structural = isArrays(ast) || isObjects(ast) || isDeclaration(ast) && ast.typeParameters.length > 0;
  if (structural && checks.every(isStructuralCheck) || everyNode(ast, (node) => !node.encoding && !isSuspend(node), preservesShape)) {
    return checks;
  }
  if (structural)
    return extractStructuralChecks(checks);
}
function hasDirectionalParser(ast) {
  return isDeclaration(ast) && ast.encodingRun !== undefined && ast.encodingRun !== ast.run;
}
function canReuse(root, edge) {
  function same(ast) {
    if (isSuspend(ast))
      return ast.thunk === edge;
    return !hasDirectionalParser(ast) && !(("encodingChecks" in ast) && ast.checks && projectChecks(ast, ast.checks) !== ast.checks);
  }
  return everyNode(root, same);
}
var types = /* @__PURE__ */ new WeakMap;
var reversed = /* @__PURE__ */ new WeakMap;
var encoded = /* @__PURE__ */ new WeakSet;
var reprojected = /* @__PURE__ */ new WeakSet;
var flippedFrom = /* @__PURE__ */ new WeakMap;
var flippedThunks = /* @__PURE__ */ new WeakMap;
var toType = (ast) => flippedFrom.has(ast) ? toFlippedType(ast) : stripEncoding(ast);
var toFlippedType = /* @__PURE__ */ memoize((ast) => {
  const source = flippedFrom.get(ast);
  if (source && encoded.has(source))
    return source;
  const out = stripEncoding(ast);
  if (source)
    encoded.add(out);
  return out;
});
function stripEncoding(ast) {
  const cached = types.get(ast);
  if (cached)
    return cached;
  const source = flippedFrom.get(ast);
  const wasProjected = source && types.get(source) === source;
  const out = source && reversed.get(source) || projectType(ast);
  if (wasProjected)
    reversed.set(source, out);
  types.set(ast, out);
  if (out !== ast)
    types.set(out, out);
  return out;
}
function projectOwner(ast, project) {
  const owner = getContextOwner(ast);
  if (owner !== ast) {
    const out = project(owner);
    return out === owner && !ast.encoding ? ast : replaceContext(out, ast.context);
  }
}
function projectType(ast) {
  const owned = projectOwner(ast, stripEncoding);
  if (owned)
    return owned;
  if (isSuspend(ast))
    return flippedThunks.get(ast.thunk)?.project(ast) ?? ast.recur(stripEncoding);
  const type = "recur" in ast ? ast.recur(stripEncoding) : ast;
  if ("encodingChecks" in type && type.encodingChecks) {
    return copy(type, {
      encodingChecks: undefined,
      checks: combineChecks(projectChecks(ast, type.encodingChecks), type.checks)
    });
  }
  return type === ast && hasDirectionalParser(type) && flippedFrom.has(ast) ? copy(type, {}) : type;
}
var toEncoded = (ast) => toType(flip2(ast));
function flipEncoding(ast, encoding) {
  let from = replaceEncoding(ast, undefined);
  const reversed = encoding.map((link) => {
    const out = new Link(flip2(from), link.transformation.flip());
    from = link.to;
    return out;
  }).reverse();
  const to = flip2(from);
  return replaceEncoding(to, to.encoding ? [...to.encoding, ...reversed] : reversed);
}
var flip2 = /* @__PURE__ */ memoize((ast) => {
  const out = flipAST(ast);
  if (out !== ast)
    flippedFrom.set(out, ast);
  return out;
});
function flipAST(ast) {
  if (ast.encoding) {
    return flipEncoding(ast, ast.encoding);
  }
  const owned = projectOwner(ast, flip2);
  if (owned)
    return owned;
  if (isSuspend(ast)) {
    const previous = flippedThunks.get(ast.thunk);
    if (previous)
      return copy(ast, {
        thunk: previous.source.thunk
      });
    const flipped = ast.recur(flip2);
    flippedThunks.set(flipped.thunk, {
      source: ast,
      project(node) {
        const thunk = memoizeThunk(() => reverseBody(ast.thunk(), thunk));
        return copy(node, {
          thunk
        });
      }
    });
    return flipped;
  }
  return "flip" in ast ? ast.flip(flip2) : ast;
}
function reverseBody(body, edge) {
  if (types.get(body) !== body)
    return stripEncoding(flip2(body));
  const existing = reversed.get(body);
  if (existing)
    return existing;
  if (canReuse(body, edge)) {
    reversed.set(body, body);
    return body;
  }
  const out = stripEncoding(flip2(body));
  if (reprojected.has(body) && !reversed.has(out))
    reversed.set(out, body);
  reprojected.add(out);
  return out;
}
function fromConst(ast, value) {
  const succeed = value === 0 ? sameExit : succeed6(value);
  return (input, options) => {
    if (input === missing)
      return missingExit;
    if (input === value)
      return succeed;
    return fail5(new InvalidType(ast, input, options));
  };
}
var refinements = /* @__PURE__ */ new WeakMap;
function fromRefinement(ast, refinement) {
  const parser = (input, options) => {
    if (input === missing)
      return missingExit;
    if (refinement(input))
      return sameExit;
    return fail5(new InvalidType(ast, input, options));
  };
  refinements.set(parser, refinement);
  return parser;
}
var templateNumberPrefix = /* @__PURE__ */ new globalThis.RegExp(FINITE_PATTERN, "y");
var parameterFromPropertyKey = /* @__PURE__ */ applyToSelfOrLastLinkEncodingIdempotent((ast) => {
  switch (ast._tag) {
    default:
      return ast;
    case "Number":
      return ast.toCodecStringTree();
    case "Union":
      return ast.recur(parameterFromPropertyKey);
  }
});
var parameterFromString = /* @__PURE__ */ applyToSelfOrLastLinkEncodingIdempotent((ast) => {
  switch (ast._tag) {
    default:
      return ast;
    case "Symbol":
    case "UniqueSymbol":
      return ast.toCodecStringTree();
    case "Union":
      return ast.recur(parameterFromString);
  }
});
var STRING_PATTERN = "[\\s\\S]*?";
var isStringFiniteRegExp = /* @__PURE__ */ new globalThis.RegExp(`^${FINITE_PATTERN}$`);
var isStringNumberRegExp = /* @__PURE__ */ new globalThis.RegExp(`^(?:${FINITE_PATTERN}|Infinity|-Infinity|NaN)$`);
function isStringFinite(annotations) {
  return isPattern(isStringFiniteRegExp, {
    expected: "a string representing a finite number",
    representation: {
      id: "effect/schema/isStringFinite",
      payload: null
    },
    toJsonSchema: () => ({
      pattern: isStringFiniteRegExp.source
    }),
    ...annotations
  });
}
var finiteString = /* @__PURE__ */ appendChecks(string2, [/* @__PURE__ */ isStringFinite()]);
var finiteToString = /* @__PURE__ */ new Link(finiteString, numberFromString);
var numberToString = /* @__PURE__ */ new Link(/* @__PURE__ */ new Union([finiteString, nonFiniteLiterals]), numberFromString);
var BIGINT_PATTERN = "-?\\d+";
var isStringBigIntRegExp = /* @__PURE__ */ new globalThis.RegExp(`^${BIGINT_PATTERN}$`);
var REGEXP_PATTERN = "Symbol\\(([\\s\\S]*)\\)";
var isStringSymbolRegExp = /* @__PURE__ */ new globalThis.RegExp(`^${REGEXP_PATTERN}$`);
function collectIssues(checks, value, issues, ast, options) {
  for (let i = 0;i < checks.length; i++) {
    const check = checks[i];
    if (check._tag === "FilterGroup") {
      issues = collectIssues(check.checks, value, issues, ast, options);
      if (issues && (options.errors !== "all" || issues[issues.length - 1].filter.aborted)) {
        return issues;
      }
    } else {
      const issue = check.run(value, ast, options);
      if (issue) {
        const filter = new Filter(check, issue, value, options);
        if (issues)
          issues.push(filter);
        else
          issues = [filter];
        if (options.errors !== "all" || check.aborted) {
          return issues;
        }
      }
    }
  }
  return issues;
}
function getConstructorDescriptor(ast) {
  if (!isDeclaration(ast))
    return;
  const getDescriptor = ast.annotations?.[CONSTRUCTOR_ANNOTATION_KEY];
  return isFunction(getDescriptor) ? getDescriptor(ast.typeParameters) : undefined;
}
function isJsonLeaf(u) {
  return u === null || typeof u === "string" || typeof u === "boolean" || typeof u === "number" && globalThis.Number.isFinite(u);
}
function isStringTreeLeaf(u) {
  return u === undefined || typeof u === "string";
}
function isTree(u, isLeaf) {
  const cache = new WeakMap;
  const stack = [];
  outer:
    while (true) {
      if (typeof u !== "object" || u === null) {
        if (!isLeaf(u)) {
          return false;
        }
      } else {
        const value = u;
        const cached = cache.get(value);
        if (cached === false) {
          return false;
        }
        if (cached === undefined) {
          const isArray = Array.isArray(value);
          if (!isArray) {
            const prototype = Object.getPrototypeOf(value);
            if (prototype !== null && prototype !== Object.prototype && Object.getPrototypeOf(prototype) !== null) {
              return false;
            }
          }
          cache.set(value, false);
          stack.push({
            value,
            keys: isArray ? value.length : Object.keys(value),
            index: 0
          });
        }
      }
      while (stack.length > 0) {
        const frame = stack[stack.length - 1];
        const keys = frame.keys;
        if (typeof keys === "number") {
          if (frame.index < keys) {
            u = frame.value[frame.index++];
            continue outer;
          }
        } else if (frame.index < keys.length) {
          u = frame.value[keys[frame.index++]];
          continue outer;
        }
        cache.set(frame.value, true);
        stack.pop();
      }
      return true;
    }
}
function isJson(u) {
  return isTree(u, isJsonLeaf);
}
var Json = /* @__PURE__ */ new Declaration([], () => (input, ast, options) => isJson(input) ? sameExit : fail5(new InvalidType(ast, input, options)), {
  representation: {
    id: "effect/schema/Json",
    payload: null
  },
  expected: "JSON value",
  toCodecJson: () => {
    return;
  },
  toCodecStringTree: () => unknownToStringTree
});
var unknownToJson = /* @__PURE__ */ new Link(Json, /* @__PURE__ */ passthrough3());
var objectKeywordToJson = /* @__PURE__ */ new Link(/* @__PURE__ */ new Union([/* @__PURE__ */ new Arrays(false, [], [Json]), /* @__PURE__ */ new Objects([], [/* @__PURE__ */ new IndexSignature(string2, Json)])]), /* @__PURE__ */ passthrough3());
function isStringTree(u) {
  return isTree(u, isStringTreeLeaf);
}
var StringTree = /* @__PURE__ */ new Declaration([], () => (input, ast, options) => isStringTree(input) ? sameExit : fail5(new InvalidType(ast, input, options)), {
  expected: "StringTree",
  toCodecStringTree: () => {
    return;
  }
});
var unknownToStringTree = /* @__PURE__ */ new Link(StringTree, /* @__PURE__ */ passthrough3());

var flatMapTransformation = (result, current, f) => isSameExit(result) ? f(current) : flatMapEager2(result, f);
function compileTransformation(transformation) {
  const apply = compileTransformationUnsafe(transformation);
  return (result, current, options) => {
    try {
      return apply(result, current, options);
    } catch (error) {
      return die3(error);
    }
  };
}
function compileTransformationUnsafe(transformation) {
  if (transformation._tag === "Middleware") {
    return (result, current, options) => {
      const transformed = isSameExit(result) ? transformation.decode(succeed6(toOption(current)), options) : transformation.decode(mapEager2(result, toOption), options);
      return fromOptionalEffect(transformed);
    };
  }
  const getter = transformation.decode;
  switch (getter._tag) {
    case "Passthrough":
      return (result, current) => isSameExit(result) ? succeed6(current) : result;
    case "Transform": {
      const transform = (value) => value === missing ? missingExit : succeed6(getter.transform(value));
      return (result, current) => flatMapTransformation(result, current, transform);
    }
    case "TransformOptional": {
      const transform = (value) => fromOptionExit(getter.transform(toOption(value)));
      return (result, current) => flatMapTransformation(result, current, transform);
    }
    case "TransformEffect":
      return (result, current, options) => flatMapTransformation(result, current, (value) => value === missing ? missingExit : getter.transform(value, options));
    case "TransformOptionalEffect":
      return (result, current, options) => flatMapTransformation(result, current, (value) => fromOptionalEffect(getter.transform(toOption(value), options)));
  }
}
var fromOptionalEffect = (effect) => flatMapEager2(effect, fromOptionExit);
var wrapEncoding = (ast, input, options, effect) => catchCause2(effect, (cause) => failCauseSync2(() => map3(cause, (issue) => new Encoding(ast, issue, input, options))));
function makeConstructorParser(descriptor, compile) {
  const transform = compileTransformation(descriptor.link.transformation);
  let sourceParser;
  return (input, options) => {
    if (input === missing)
      return missingExit;
    if (descriptor.isConstructed(input))
      return sameExit;
    const result = (sourceParser ??= compile(descriptor.link.to))(input, options);
    return transform(result, input, options);
  };
}
function withDefault2(ast, parser) {
  const defaultValue = ast.context.constructorDefault;
  return (input, options) => {
    if (input !== missing && input !== undefined)
      return parser(input, options);
    const result = defaultValue;
    if (effectIsExit(result) && result._tag === "Success") {
      const local = parser(result[args], options);
      return isSameExit(local) ? result : local;
    }
    return flatMapEager2(wrapEncoding(ast, input, options, result), (value) => {
      const local = parser(value, options);
      return isSameExit(local) ? succeed6(value) : local;
    });
  };
}
function compileField(ast, compile) {
  const parser = compile(ast);
  return ast.context?.constructorDefault === undefined ? parser : withDefault2(ast, parser);
}
function compile(ast, compile, compileField, base, specialize) {
  if (ast._tag === "Declaration") {
    for (const parameter of ast.typeParameters)
      compile(parameter);
  }
  const descriptor = compileField ? getConstructorDescriptor(ast) : undefined;
  const parser = descriptor ? makeConstructorParser(descriptor, compile) : base ?? ast.getParser(compile, compileField);
  const checks = ast.checks;
  const links = ast.encoding;
  const transformations = links?.map((link) => compileTransformation(link.transformation));
  const encodingChecks = ast.encodingChecks;
  if (!links && !checks && !encodingChecks) {
    return parser;
  }
  let encodingParsers;
  const parseChecks = (input, options) => {
    let result = parser(input, options);
    try {
      if (encodingChecks && !options.disableChecks) {
        if (effectIsExit(result)) {
          if (result._tag === "Success") {
            const output = isSameExit(result) ? input : result[args];
            if (input !== missing && output !== missing) {
              const issues = collectIssues(encodingChecks, input, undefined, ast, options);
              if (issues) {
                result = fail5(new Composite(ast, issues, input, options));
              }
            }
          }
        } else {
          result = flatMap3(result, (value) => {
            if (input !== missing && value !== missing) {
              const issues = collectIssues(encodingChecks, input, undefined, ast, options);
              if (issues) {
                return fail5(new Composite(ast, issues, input, options));
              }
            }
            return succeed5(value);
          });
        }
      }
      if (checks && !options.disableChecks) {
        if (effectIsExit(result)) {
          if (result._tag === "Success") {
            const value = isSameExit(result) ? input : result[args];
            if (value === missing)
              return result;
            const issues = collectIssues(checks, value, undefined, ast, options);
            if (issues) {
              result = fail5(new Composite(ast, issues, value, options));
            }
          }
        } else {
          result = flatMap3(result, (value) => {
            if (value !== missing) {
              const issues = collectIssues(checks, value, undefined, ast, options);
              if (issues) {
                return fail5(new Composite(ast, issues, value, options));
              }
            }
            return succeed5(value);
          });
        }
      }
      return result;
    } catch (error) {
      return die3(error);
    }
  };
  const parseLocal = specialize === undefined ? parseChecks : specialize(parseChecks);
  if (!links) {
    return parseLocal;
  }
  return (input, options) => {
    const parsers = encodingParsers ??= links.map((link) => compile(link.to));
    let current = input;
    let result = parsers[parsers.length - 1](input, options);
    for (let i = links.length - 1;i >= 0; i--) {
      result = transformations[i](result, current, options);
      if (i !== 0) {
        const next = parsers[i - 1];
        if (result._tag === "Success") {
          current = result[args];
          result = next(current, options);
        } else {
          result = flatMapEager2(result, (value) => {
            const nextResult = next(value, options);
            return isSameExit(nextResult) ? succeed6(value) : nextResult;
          });
        }
      }
    }
    if (result._tag === "Success") {
      const value = result[args];
      const local = parseLocal(value, options);
      return isSameExit(local) ? result : local;
    }
    result = wrapEncoding(ast, input, options, result);
    return flatMapEager2(result, (value) => {
      const local = parseLocal(value, options);
      return isSameExit(local) ? succeed6(value) : local;
    });
  };
}

var invalid2 = /* @__PURE__ */ Symbol();
var cache = /* @__PURE__ */ new WeakMap;
var compiler;
var compilerAdaptersEnabled = false;
var decodeChild = (ast) => compilerAdaptersEnabled ? lazyParser(resolve3, ast, "parser") : resolve3(ast).parser;
var makeChild = (ast) => compilerAdaptersEnabled ? lazyParser(resolve3, ast, "makeEffect") : resolve3(ast).makeEffect;
var makeField = (ast) => compileField(ast, makeChild);

class InterpretedEntry {
  ast;
  constructor(ast) {
    this.ast = ast;
  }
  get decodeEffect() {
    return this.cachedDecodeEffect ??= compile(this.ast, decodeChild);
  }
  get parser() {
    return this.decodeEffect;
  }
  get makeEffect() {
    return this.cachedMakeEffect ??= compile(this.ast, makeChild, makeField);
  }
}

class CompilerEntry extends InterpretedEntry {
  compiled;
  resolve;
  constructor(ast, compiled, resolve) {
    super(ast);
    this.compiled = compiled;
    this.resolve = resolve;
  }
  save(key, value) {
    Object.defineProperty(this, key, {
      value
    });
    return value;
  }
  operation(key) {
    const compiled = this.compiled;
    return typeof compiled === "function" ? compiled(this.ast, this.resolve, key) : compiled?.[key];
  }
  get is() {
    return this.save("is", this.operation("is"));
  }
  get decode() {
    return this.save("decode", this.operation("decode"));
  }
  get make() {
    return this.save("make", this.operation("make"));
  }
  get compiledMakeEffect() {
    return this.save("compiledMakeEffect", this.operation("makeEffect"));
  }
  get decodeEffect() {
    return this.save("decodeEffect", this.operation("decodeEffect") ?? compile(this.ast, (ast) => lazyParser(this.resolve, ast, "parser")));
  }
  get parser() {
    const decode = this.decode;
    return decode === undefined ? this.decodeEffect : this.save("parser", withDecode(decode, () => this.decodeEffect));
  }
  get makeEffect() {
    const makeEffect = this.compiledMakeEffect;
    if (makeEffect !== undefined)
      return this.save("makeEffect", makeEffect);
    const child = (ast) => lazyParser(this.resolve, ast, "makeEffect");
    return this.save("makeEffect", compile(this.ast, child, (ast) => compileField(ast, child)));
  }
}
function withDecode(fastDecode, decodeEffect) {
  let detailed;
  return (input, options) => {
    if (input !== missing) {
      try {
        const value = fastDecode(input, options);
        if (value !== invalid2)
          return value === input ? sameExit : succeed6(value);
      } catch (error) {
        return die3(error);
      }
    }
    return (detailed ??= decodeEffect())(input, options);
  };
}
function lazyParser(resolve, ast, operation) {
  const entry = resolve(ast);
  if (entry.compiled === undefined || Object.hasOwn(entry, operation)) {
    return entry[operation];
  }
  let parser;
  return (input, options) => (parser ??= entry[operation])(input, options);
}
function resolve3(ast) {
  const cached = cache.get(ast);
  if (cached !== undefined)
    return cached;
  const entry = compiler === undefined ? new InterpretedEntry(ast) : new CompilerEntry(ast, compiler(ast, resolve3), resolve3);
  cache.set(ast, entry);
  return entry;
}

function makeEffect(schema) {
  const ast = schema.ast;
  let entry;
  return (input, options) => constructEffect(entry ??= resolve3(toType(ast)), input, constructorParseOptions(options));
}
function makeOption(schema) {
  const parser = makeEffect(schema);
  return (input, options) => exitToOption(runSyncExit2(parser(input, options)));
}
function make5(schema) {
  return makeConstructorSync(toType(schema.ast));
}
function is(schema) {
  return _is(schema.ast);
}
function makeIs(ast) {
  if (!compilerAdaptersEnabled) {
    const parser = asExit(run(ast));
    return (input) => {
      const exit = parser(input, defaultParseOptions);
      if (isSuccess3(exit))
        return true;
      getSchemaIssueOrThrow(exit.cause, "Type guard adapter can only return false for schema issues");
      return false;
    };
  }
  const entry = resolve3(ast);
  const guard = entry.is;
  if (guard !== undefined) {
    return (input) => {
      try {
        return guard(input, defaultParseOptions);
      } catch (error) {
        getSchemaIssueOrThrow(die2(error), "Type guard adapter can only return false for schema issues");
        return false;
      }
    };
  }
  const parser = entry.parser;
  return (input) => {
    const exit = runSyncExit2(parserResult(parser(input, defaultParseOptions), input));
    if (isSuccess3(exit))
      return true;
    getSchemaIssueOrThrow(exit.cause, "Type guard adapter can only return false for schema issues");
    return false;
  };
}
function _is(ast) {
  const typeAST = toType(ast);
  let guard = (input) => {
    guard = makeIs(typeAST);
    return guard(input);
  };
  return (input) => {
    return guard(input);
  };
}
function decodeUnknownEffect(schema, options) {
  const parser = run(schema.ast);
  return withParseOptions(parser, options);
}
function decodeUnknownOption(schema, options) {
  return asOption(decodeUnknownEffect(schema, options));
}
function decodeUnknownResult(schema, options) {
  return asResult(decodeUnknownEffect(schema, options));
}
function withParseOptions(parse, options) {
  return options === undefined ? parse : (input, overrides) => parse(input, overrides ? {
    ...options,
    ...overrides
  } : options);
}
var getValue = (value) => {
  if (value === missing) {
    return fail5(new InvalidValue);
  }
  return succeed5(value);
};
function run(ast) {
  return runWithCompiler(normalCompiler, ast);
}
function parserResult(result, input) {
  if (isSameExit(result)) {
    return succeed5(input);
  }
  if (!effectIsExit(result)) {
    return flatMapEager2(result, getValue);
  }
  return result[args] === missing ? getValue(missing) : result;
}
function runWithCompiler(compiler, ast) {
  let parser;
  return (input, options) => {
    return parserResult((parser ??= compiler(ast))(input, options ?? defaultParseOptions), input);
  };
}
function asExit(parser) {
  return (input, options) => runSyncExit2(parser(input, options));
}
function asOption(parser) {
  const parserExit = asExit(parser);
  return (input, options) => {
    const exit = parserExit(input, options);
    if (isSuccess3(exit)) {
      return some2(exit.value);
    }
    getSchemaIssueOrThrow(exit.cause, "Option adapter can only return none for schema issues");
    return none2();
  };
}
function exitToOption(exit) {
  if (isSuccess3(exit))
    return some2(exit.value);
  getSchemaIssueOrThrow(exit.cause, "Option adapter can only return none for schema issues");
  return none2();
}
function asResult(parser) {
  const parserExit = asExit(parser);
  return (input, options) => {
    const exit = parserExit(input, options);
    if (isSuccess3(exit)) {
      return succeed2(exit.value);
    }
    return fail2(getSchemaIssueOrThrow(exit.cause, "Result adapter can only return schema issues"));
  };
}
function runSync3(effect, message) {
  const exit = runSyncExit2(effect);
  if (isSuccess3(exit)) {
    return exit.value;
  }
  const issue = getSchemaIssueOrThrow(exit.cause, message);
  throw new Error("Schema validation failed", {
    cause: issue
  });
}
var constructorDefectMessage = "Constructor adapter can only throw schema issues";
function throwConstructorDefect(error) {
  throw new Error(constructorDefectMessage, {
    cause: die2(error)
  });
}
function makeConstructorSync(ast) {
  let entry;
  return (input, options) => constructSync(entry ??= resolve3(ast), input, options);
}
function constructorParseOptions(options) {
  return options?.disableChecks ? {
    ...options.parseOptions,
    disableChecks: true
  } : options?.parseOptions ?? defaultParseOptions;
}
function constructEffect(entry, input, options) {
  return parserResult(entry.makeEffect(input, options), input);
}
function constructSync(entry, input, options) {
  const parseOptions = constructorParseOptions(options);
  const make = compilerAdaptersEnabled ? entry.make : undefined;
  if (make !== undefined && input !== missing) {
    let output;
    try {
      output = make(input, parseOptions);
    } catch (error) {
      throwConstructorDefect(error);
    }
    if (output !== invalid2 && output !== missing)
      return output;
  }
  return runSync3(constructEffect(entry, input, parseOptions), constructorDefectMessage);
}
var normalCompiler = (ast) => resolve3(ast).parser;

var TypeId9 = "~effect/Schema/Schema";
var RebuildOptions = /* @__PURE__ */ Symbol();
var SchemaProto = {
  [TypeId9]: TypeId9,
  get make() {
    const value = make5(this);
    Object.defineProperty(this, "make", {
      value,
      enumerable: true
    });
    return value;
  },
  get makeEffect() {
    const value = makeEffect(this);
    Object.defineProperty(this, "makeEffect", {
      value,
      enumerable: true
    });
    return value;
  },
  get makeOption() {
    const value = makeOption(this);
    Object.defineProperty(this, "makeOption", {
      value,
      enumerable: true
    });
    return value;
  },
  pipe() {
    return pipeArguments(this, arguments);
  },
  annotate(annotations) {
    return this.rebuild(annotate(this.ast, annotations));
  },
  annotateKey(annotations) {
    return this.rebuild(annotateKey(this.ast, annotations));
  },
  check(...checks) {
    return this.rebuild(appendChecks(this.ast, checks));
  },
  rebuild(ast) {
    return make6(ast, this[RebuildOptions]);
  }
};
function make6(ast, options) {
  function Schema() {}
  const self = Object.setPrototypeOf(Schema, SchemaProto);
  if (options && (Object.hasOwn(options, "name") || Object.hasOwn(options, "length") || Object.hasOwn(options, "__proto__"))) {
    Object.defineProperties(self, Object.getOwnPropertyDescriptors({
      ...options
    }));
  } else {
    Object.assign(self, options);
  }
  self[RebuildOptions] = options;
  self.ast = ast;
  return self;
}

function getSubschemaKind(keyword) {
  switch (keyword) {
    case "$defs":
    case "properties":
    case "patternProperties":
    case "dependentSchemas":
      return "map";
    case "allOf":
    case "anyOf":
    case "oneOf":
    case "prefixItems":
      return "array";
    case "not":
    case "additionalProperties":
    case "propertyNames":
    case "unevaluatedProperties":
    case "items":
    case "contains":
    case "unevaluatedItems":
    case "if":
    case "then":
    case "else":
    case "contentSchema":
      return "schema";
  }
}

function escapeToken(token) {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}
function unescapeToken(token) {
  return token.replace(/~1/g, "/").replace(/~0/g, "~");
}
function formatUriFragmentToken(token) {
  return encodeURI(escapeToken(token)).replace(/#/g, "%23");
}
function decodeUriFragment(fragment) {
  if (fragment.length === 0 || fragment === "#")
    return "";
  if (!fragment.startsWith("#"))
    return;
  const encoded = fragment.slice(1);
  try {
    if (encodeURI(encoded).replace(/%25/g, "%").replace(/#/g, "%23") !== encoded)
      return;
    const pointer = decodeURIComponent(encoded);
    return pointer.startsWith("/") && !/~(?:[^01]|$)/.test(pointer) ? pointer : undefined;
  } catch {
    return;
  }
}

function transformSchema(node, transform) {
  return walk(node, false, true);
  function walk(node, inheritedResource, isRoot = false) {
    if (!isObject(node))
      return node;
    const inEmbeddedResource = inheritedResource || !isRoot && createsResource(node.$id);
    const out = {};
    for (const key of Object.keys(node)) {
      const value = node[key];
      let transformed = value;
      switch (getSubschemaKind(key)) {
        case "map":
          transformed = mapObject(value, (value) => walk(value, inEmbeddedResource)) ?? value;
          break;
        case "array":
          transformed = Array.isArray(value) ? value.map((value) => walk(value, inEmbeddedResource)) : value;
          break;
        case "schema":
          transformed = walk(value, inEmbeddedResource);
      }
      assignProperty(out, key, transformed);
    }
    transform(out, inEmbeddedResource);
    return out;
  }
}
function rewriteRefs(schema, rewrite) {
  return transformSchema(schema, (schema) => {
    rewriteSchemaRef(schema, rewrite);
  });
}
function rewriteSchemaRef(schema, rewrite) {
  if (typeof schema.$ref === "string") {
    assignProperty(schema, "$ref", rewrite(schema.$ref, "$ref"));
  }
  if (typeof schema.$dynamicRef === "string") {
    assignProperty(schema, "$dynamicRef", rewrite(schema.$dynamicRef, "$dynamicRef"));
  }
}
function mapObject(value, f) {
  if (!isObject(value))
    return;
  const out = {};
  for (const key of Object.keys(value)) {
    assignProperty(out, key, f(value[key], key));
  }
  return out;
}
function createsResource(id) {
  return typeof id === "string" && id.length > 0 && id[0] !== "#";
}
var PRE_2020_TO_2020_COLLISIONS = ["$anchor", "$defs", "$dynamicAnchor", "$dynamicRef", "$vocabulary", "contentSchema", "dependentRequired", "dependentSchemas", "maxContains", "minContains", "prefixItems", "unevaluatedItems", "unevaluatedProperties"];
var DRAFT_07_TO_2020_COLLISIONS = [...PRE_2020_TO_2020_COLLISIONS, "deprecated"];
var OPEN_API_30_TO_2020_COLLISIONS = [...PRE_2020_TO_2020_COLLISIONS, "$comment", "$id", "$schema", "const", "contains", "contentEncoding", "contentMediaType", "else", "examples", "if", "patternProperties", "propertyNames", "then"];

var toCodecJsonAST = /* @__PURE__ */ makeCodecDerivation(toCodecJsonASTStep);
function makeCodecDerivation(step, options) {
  const deriveBody = memoize((owner) => {
    const body = replaceContext(owner, undefined);
    const out = step(body, recur);
    return out === body ? null : out;
  });
  const recur = applyToSelfOrLastLinkEncodingIdempotent((ast) => {
    const derived = deriveBody(getContextOwner(ast));
    if (derived === null)
      return ast;
    const out = replaceContext(derived, ast.context);
    return ast.context === undefined ? out : replaceContextLastLink(out, withoutConstructorDefault(ast.context));
  }, options);
  return recur;
}
function withoutConstructorDefault(context) {
  return context.constructorDefault === undefined ? context : new Context(context.isOptional, context.isMutable, undefined, context.annotations);
}
function validateCanonicalObjectPropertyNames(ast) {
  if (ast.propertySignatures.some((ps) => typeof ps.name !== "string")) {
    throw new globalThis.Error("Objects property names must be strings", {
      cause: ast
    });
  }
}
function makeReorder(getPriority) {
  return (types) => {
    const sortedTypes = [...types].sort((a, b) => getPriority(toEncoded(a)) - getPriority(toEncoded(b)));
    const orderChanged = sortedTypes.some((ast, index) => ast !== types[index]);
    if (!orderChanged)
      return types;
    return sortedTypes;
  };
}
var toCodecJsonReorder = /* @__PURE__ */ makeReorder((ast) => {
  switch (ast._tag) {
    case "BigInt":
    case "Symbol":
    case "UniqueSymbol":
      return 0;
    default:
      return 1;
  }
});
function toCodecJsonASTStep(ast, recur) {
  switch (ast._tag) {
    case "Declaration": {
      const getLink = ast.annotations?.toCodecJson ?? ast.annotations?.toCodec;
      if (!isFunction(getLink)) {
        return replaceEncoding(ast, [unknownToJson]);
      }
      const typeParameters = ast.typeParameters.map((tp) => make6(toEncoded(tp)));
      const link = getLink(typeParameters);
      return link === undefined ? ast : replaceEncoding(ast, [mapLink(link, recur)]);
    }
    case "Unknown":
      return replaceEncoding(ast, [unknownToJson]);
    case "ObjectKeyword":
      return replaceEncoding(ast, [objectKeywordToJson]);
    case "Undefined":
    case "Void":
    case "Literal":
    case "Number":
      return ast.toCodecJson();
    case "UniqueSymbol":
    case "Symbol":
    case "BigInt":
      return ast.toCodecStringTree();
    case "Objects": {
      validateCanonicalObjectPropertyNames(ast);
      return ast.recur(recur, parameterFromString);
    }
    case "Union": {
      const sortedTypes = toCodecJsonReorder(ast.types);
      if (sortedTypes !== ast.types) {
        return new Union(sortedTypes, ast.options, ast.annotations, ast.checks, ast.encoding, ast.context, ast.encodingChecks).recur(recur);
      }
      return ast.recur(recur);
    }
    case "Arrays":
    case "Suspend":
      return ast.recur(recur);
  }
  return ast;
}

var RegExp2 = globalThis.RegExp;
var escape = (string) => string.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&");

function errorWithPath(message, path) {
  if (path.length > 0) {
    message += `
  at ${formatPath(path)}`;
  }
  return new Error(message);
}

function formatDefinitionReference(key) {
  return `#/$defs/${formatUriFragmentToken(key)}`;
}
var jsonSchemaAnnotationExcludedKeys = /* @__PURE__ */ new Set([...annotationExcludedKeys, IDENTIFIER_FALLBACK_KEY, ...jsonSchemaAnnotationKeys]);
function collectJsonSchemaAnnotations(annotations, options) {
  if (annotations === undefined)
    return;
  const out = {};
  for (const key of ["title", "description", "format", "contentEncoding", "contentMediaType"]) {
    const value = annotations[key];
    if (typeof value === "string")
      out[key] = value;
  }
  for (const key of ["readOnly", "writeOnly"]) {
    const value = annotations[key];
    if (typeof value === "boolean")
      out[key] = value;
  }
  const expected = annotations.expected;
  if (out.description === undefined && options?.generateDescriptions === true && typeof expected === "string") {
    out.description = expected;
  }
  const defaultValue = annotations.default;
  if (isJson(defaultValue))
    out.default = defaultValue;
  const examples = annotations.examples;
  if (Array.isArray(examples) && isJson(examples))
    out.examples = examples;
  const contentSchema = annotations.contentSchema;
  if (isJson(contentSchema))
    out.contentSchema = contentSchema;
  if (options?.includeAnnotationKey !== undefined) {
    for (const [key, value] of Object.entries(annotations)) {
      if (jsonSchemaAnnotationExcludedKeys.has(key) || !options.includeAnnotationKey(key)) {
        continue;
      }
      if (isJson(value))
        assignProperty(out, key, value);
    }
  }
  return Object.keys(out).length === 0 ? undefined : out;
}
function extractJsonSchemaNumberType(schema) {
  let type = schema.type === "number" || schema.type === "integer" ? schema.type : undefined;
  let out = schema;
  if (type !== undefined) {
    out = {
      ...schema
    };
    delete out.type;
  }
  if (Array.isArray(out.allOf)) {
    const members = [];
    let changed = false;
    for (const member of out.allOf) {
      const extracted = extractJsonSchemaNumberType(member);
      if (extracted.type !== undefined) {
        changed = true;
        if (type === undefined || extracted.type === "integer")
          type = extracted.type;
      }
      if (Object.keys(extracted.schema).length > 0)
        members.push(extracted.schema);
    }
    if (changed) {
      const {
        allOf: _,
        ...rest
      } = out;
      out = members.length === 0 ? rest : {
        ...rest,
        allOf: members
      };
    }
  }
  return {
    type,
    schema: out
  };
}
function isJsonSchemaNumberEncoding(schema) {
  if (!Array.isArray(schema.anyOf) || schema.anyOf.length !== 2 || schema.anyOf[0]?.type !== "number")
    return false;
  const special = schema.anyOf[1];
  return special?.type === "string" && Array.isArray(special.enum) && special.enum.length === 3 && special.enum.includes("NaN") && special.enum.includes("Infinity") && special.enum.includes("-Infinity");
}
var inlineableCheckKeywords = "|type|format|pattern|multipleOf|minimum|maximum|exclusiveMinimum|exclusiveMaximum|minLength|maxLength|minItems|maxItems|uniqueItems|minProperties|maxProperties|propertyNames|";
function hasOnlyKeywords(schema, allowed) {
  return Object.keys(schema).every((key) => allowed.includes(`|${key}|`));
}
function hasNoCollisions(left, rightKeys) {
  return typeof left.$ref !== "string" && rightKeys.every((key) => !Object.hasOwn(left, key));
}
var lowerBoundKeywords = "|minimum|exclusiveMinimum|minLength|minItems|minProperties|";
var upperBoundKeywords = "|maximum|exclusiveMaximum|maxLength|maxItems|maxProperties|";
function mergeInlineCheck(left, right, rightKeys) {
  if (typeof left.$ref === "string")
    return;
  const out = {
    ...left,
    ...right
  };
  for (const key of rightKeys) {
    if (!Object.hasOwn(left, key))
      continue;
    const a = left[key];
    const b = right[key];
    if (typeof a !== "number" || typeof b !== "number")
      return;
    if (lowerBoundKeywords.includes(`|${key}|`))
      out[key] = Math.max(a, b);
    else if (upperBoundKeywords.includes(`|${key}|`))
      out[key] = Math.min(a, b);
    else
      return;
  }
  if (typeof out.minimum === "number" && typeof out.exclusiveMinimum === "number") {
    delete out[out.exclusiveMinimum >= out.minimum ? "minimum" : "exclusiveMinimum"];
  }
  if (typeof out.maximum === "number" && typeof out.exclusiveMaximum === "number") {
    delete out[out.exclusiveMaximum <= out.maximum ? "maximum" : "exclusiveMaximum"];
  }
  return out;
}
var promotableAnnotationKeywords = "|title|description|default|examples|readOnly|writeOnly|";
var inlineableAnnotatedCheckKeywords = inlineableCheckKeywords + promotableAnnotationKeywords;
function appendJsonSchema(left, right, inlineCheck) {
  if (Object.keys(left).length === 0)
    return right;
  const rightKeys = Object.keys(right);
  if (rightKeys.length === 0)
    return left;
  const leftType = left.type === "number" || left.type === "integer" ? left.type : undefined;
  const isNumberEncoding = isJsonSchemaNumberEncoding(left);
  if (leftType !== undefined || isNumberEncoding) {
    const extracted = extractJsonSchemaNumberType(right);
    if (extracted.type !== undefined) {
      const type = leftType === "integer" || extracted.type === "integer" ? "integer" : "number";
      const base = {
        ...left,
        type
      };
      if (isNumberEncoding)
        delete base.anyOf;
      const extractedKeys = Object.keys(extracted.schema);
      if (extractedKeys.length === 0)
        return base;
      return hasOnlyKeywords(extracted.schema, promotableAnnotationKeywords) && hasNoCollisions(base, extractedKeys) ? {
        ...base,
        ...extracted.schema
      } : appendJsonSchema(base, extracted.schema, inlineCheck);
    }
  }
  if (inlineCheck) {
    const merged = mergeInlineCheck(left, right, rightKeys);
    if (merged !== undefined)
      return merged;
  }
  const members = Array.isArray(right.allOf) && rightKeys.length === 1 ? right.allOf : [right];
  if (Array.isArray(left.allOf)) {
    return {
      ...left,
      allOf: [...left.allOf, ...members]
    };
  }
  if (typeof left.$ref === "string") {
    return {
      allOf: [left, ...members]
    };
  }
  return {
    ...left,
    allOf: members
  };
}
function isExact(exactness, seen = new Set) {
  if (typeof exactness === "boolean")
    return exactness;
  if (seen.has(exactness))
    return true;
  seen.add(exactness);
  return exactness.every((dependency) => isExact(dependency, seen));
}
function isApproximateCheckOutput(output) {
  return Array.isArray(output);
}
function compileJsonSchema(representations, rootPaths, references, options) {
  const numberKeyPattern = `^(?:${FINITE_PATTERN}|Infinity|-Infinity|NaN)$`;
  const compiledDefinitions = new Map;
  const definitionAliases = new Map;
  const compiledRepresentations = new WeakMap;
  const pendingOneOf = new Map;
  const fallbackDefinitions = new Map;
  const referenceKeys = Object.keys(references);
  for (const key of referenceKeys) {
    compileDefinition(key, ["references", key]);
  }
  const compiledSchemas = map(representations, (representation, index) => recur(representation, rootPaths[index], []));
  for (const {
    branches,
    schemas
  } of pendingOneOf.values()) {
    if (!isExact(branches)) {
      for (const schema of schemas) {
        if (Array.isArray(schema.oneOf)) {
          schema.anyOf = schema.oneOf;
          delete schema.oneOf;
        }
      }
    }
  }
  for (const key of referenceKeys) {
    const representation = references[key];
    const fallback = getIdentifierFallback(representation);
    if (fallback === undefined)
      continue;
    const schema = compiledDefinitions.get(key).schema;
    const candidates = fallbackDefinitions.get(fallback);
    const match = candidates?.find((candidate) => equals(compiledDefinitions.get(candidate).schema, schema));
    if (match === undefined) {
      if (candidates === undefined)
        fallbackDefinitions.set(fallback, [key]);
      else
        candidates.push(key);
    } else {
      definitionAliases.set(key, match);
    }
  }
  const schemas = map(compiledSchemas, finalizeJsonSchema);
  const definitions = {};
  for (const key of referenceKeys) {
    if (!definitionAliases.has(key)) {
      assignProperty(definitions, key, finalizeJsonSchema(compiledDefinitions.get(key).schema));
    }
  }
  return {
    dialect: "draft-2020-12",
    schemas,
    definitions
  };
  function registerPendingOneOf(schema) {
    if (Array.isArray(schema.oneOf))
      pendingOneOf.get(schema.oneOf)?.schemas.push(schema);
    return schema;
  }
  function compileAnnotatedMember(member, path, dependencies) {
    const schema = recur(member.type, [...path, "type"], dependencies);
    const annotations = collectJsonSchemaAnnotations(member.annotations, options);
    return annotations === undefined ? schema : registerPendingOneOf(appendJsonSchema(schema, annotations));
  }
  function compileDefinition(key, path) {
    if (!Object.hasOwn(references, key)) {
      throw errorWithPath(`Invalid reference ${key}`, [...path, "$ref"]);
    }
    const cached = compiledDefinitions.get(key);
    if (cached !== undefined)
      return cached;
    const result = {
      schema: {},
      dependencies: []
    };
    compiledDefinitions.set(key, result);
    result.schema = recur(references[key], ["references", key], result.dependencies);
    return result;
  }
  function finalizeJsonSchema(schema) {
    return rewriteRefs(schema, ($ref) => {
      const pointer = decodeUriFragment($ref);
      if (pointer === undefined) {
        if (/^#(?:\/|%2f)/i.test($ref)) {
          throw new Error(`Invalid JSON Pointer URI fragment ${JSON.stringify($ref)}`);
        }
        return $ref;
      }
      if (!pointer.startsWith("/$defs/"))
        return $ref;
      const separator = pointer.indexOf("/", 7);
      const canonical = definitionAliases.get(unescapeToken(pointer.slice(7, separator < 0 ? undefined : separator)));
      if (canonical === undefined)
        return $ref;
      return $ref.replace(/^#(?:\/|%2f).*?(?:\/|%2f).*?(?=\/|%2f|$)/i, formatDefinitionReference(canonical));
    });
  }
  function getIdentifierFallback(representation) {
    if (representation._tag === "Reference")
      return;
    const annotations = representation.checks.length === 0 ? representation.annotations : representation.checks[representation.checks.length - 1].annotations;
    return typeof annotations?.identifier !== "string" && typeof annotations?.[IDENTIFIER_FALLBACK_KEY] === "string" ? annotations[IDENTIFIER_FALLBACK_KEY] : undefined;
  }
  function compileCheck(check, type, path, dependencies) {
    const annotations = check.annotations;
    const callback = annotations?.toJsonSchema;
    if (callback !== undefined) {
      const schemas = check.representation?.schemas?.map((schema, index) => recur(schema, [...path, "representation", "schemas", index], dependencies)) ?? [];
      const result = callback({
        type,
        schemas
      });
      const approximate = isApproximateCheckOutput(result);
      if (approximate) {
        dependencies.push(false);
      }
      const fragment = approximate ? result[0] : result;
      const ordinary = collectJsonSchemaAnnotations(annotations, options);
      const schema = ordinary === undefined ? fragment : {
        ...fragment,
        ...ordinary
      };
      const allowed = ordinary === undefined ? inlineableCheckKeywords : inlineableAnnotatedCheckKeywords;
      return [schema, check._tag === "Filter" && hasOnlyKeywords(schema, allowed) && (ordinary === undefined || hasOnlyKeywords(ordinary, promotableAnnotationKeywords)) ? true : undefined];
    }
    if (check._tag === "Filter") {
      dependencies.push(false);
      return;
    }
    const schemas = check.checks.flatMap((child, index) => {
      const result = compileCheck(child, type, [...path, "checks", index], dependencies);
      return result === undefined ? [] : [result[0]];
    });
    if (schemas.length === 0)
      return;
    const ordinary = collectJsonSchemaAnnotations(annotations, options);
    const schema = {
      allOf: schemas
    };
    return [ordinary === undefined ? schema : {
      ...schema,
      ...ordinary
    }];
  }
  function recur(representation, path, dependencies) {
    if (representation._tag === "Reference") {
      dependencies.push(compileDefinition(representation.$ref, path).dependencies);
      return {
        $ref: formatDefinitionReference(representation.$ref)
      };
    }
    const cached = compiledRepresentations.get(representation);
    if (cached !== undefined) {
      dependencies.push(cached.dependencies);
      return cached.schema;
    }
    const local = [];
    dependencies.push(local);
    let output = {
      ...on(representation, path, local),
      ...collectJsonSchemaAnnotations(representation.annotations, options)
    };
    if (representation._tag === "String" && representation.content !== undefined) {
      const content = representation.content;
      output.contentMediaType = content.mediaType;
      delete output.contentSchema;
      if (content.schema !== undefined) {
        output.contentSchema = recur(content.schema, [...path, "content", "schema"], []);
      }
    }
    for (let index = 0;index < representation.checks.length; index++) {
      const type = typeof output.type === "string" && isJsonSchemaType(output.type) ? output.type : undefined;
      const check = compileCheck(representation.checks[index], type, [...path, "checks", index], local);
      if (check !== undefined)
        output = appendJsonSchema(output, ...check);
    }
    compiledRepresentations.set(representation, {
      schema: output,
      dependencies: local
    });
    return registerPendingOneOf(output);
  }
  function on(representation, path, dependencies) {
    switch (representation._tag) {
      case "Any":
      case "Unknown":
        return {};
      case "ObjectKeyword":
        return {
          anyOf: [{
            type: "object"
          }, {
            type: "array"
          }]
        };
      case "Void":
      case "Undefined":
      case "Null":
        return {
          type: "null"
        };
      case "BigInt":
        return {
          type: "string",
          allOf: [{
            pattern: "^-?\\d+$"
          }]
        };
      case "Symbol":
        return {
          type: "string",
          allOf: [{
            pattern: "^Symbol\\(([\\s\\S]*)\\)$"
          }]
        };
      case "UniqueSymbol":
        return globalThis.Symbol.keyFor(representation.symbol) === undefined ? {
          not: {}
        } : {
          type: "string",
          enum: [globalThis.String(representation.symbol)]
        };
      case "Declaration":
        dependencies.push(false);
        return {};
      case "Suspend":
        return recur(representation.thunk, [...path, "thunk"], dependencies);
      case "Never":
        return {
          not: {}
        };
      case "String":
        return {
          type: "string"
        };
      case "Number":
        return {
          anyOf: [{
            type: "number"
          }, {
            type: "string",
            enum: ["NaN", "Infinity", "-Infinity"]
          }]
        };
      case "Boolean":
        return {
          type: "boolean"
        };
      case "Literal": {
        const literal = representation.literal;
        return typeof literal === "bigint" ? {
          type: "string",
          enum: [globalThis.String(literal)]
        } : {
          type: typeof literal,
          enum: [literal]
        };
      }
      case "Enum": {
        const types = representation.enums.map(([title, literal]) => ({
          type: typeof literal,
          enum: [literal],
          title
        }));
        return types.length === 0 ? {
          not: {}
        } : {
          anyOf: types
        };
      }
      case "TemplateLiteral": {
        const {
          exact,
          pattern
        } = getTemplateLiteralPattern(representation.parts);
        if (!exact)
          dependencies.push(false);
        return {
          type: "string",
          pattern
        };
      }
      case "Arrays": {
        const out = {
          type: "array"
        };
        let minItems = representation.elements.length;
        const prefixItems = representation.elements.map((element, index) => {
          if (element.isOptional)
            minItems--;
          return compileAnnotatedMember(element, [...path, "elements", index], dependencies);
        });
        if (prefixItems.length > 0) {
          out.prefixItems = prefixItems;
          out.maxItems = representation.elements.length;
          if (minItems > 0)
            out.minItems = minItems;
        } else {
          out.items = false;
        }
        if (representation.rest.length === 1) {
          delete out.maxItems;
          const rest = recur(representation.rest[0], [...path, "rest", 0], dependencies);
          if (Object.keys(rest).length > 0)
            out.items = rest;
          else
            delete out.items;
        } else if (representation.rest.length > 1) {
          delete out.maxItems;
          delete out.items;
          out.minItems = minItems + representation.rest.length - 1;
          dependencies.push(false);
        }
        return out;
      }
      case "Objects":
        return compileObjects(representation, path, dependencies);
      case "Union": {
        const branches = [];
        const types = representation.types.map((type, index) => recur(type, [...path, "types", index], branches));
        dependencies.push(branches);
        if (types.length === 0)
          return {
            not: {}
          };
        if (representation.options?.mode === "oneOf") {
          pendingOneOf.set(types, {
            branches,
            schemas: []
          });
          return {
            oneOf: types
          };
        }
        if (types.length > 1) {
          const compacted = compactEnums(types);
          if (compacted !== undefined)
            return compacted;
        }
        return {
          anyOf: types.flatMap((type) => Array.isArray(type.anyOf) && Object.keys(type).length === 1 ? type.anyOf : [type])
        };
      }
    }
  }
  function compileObjects(representation, path, dependencies) {
    const {
      indexSignatures,
      propertySignatures
    } = representation;
    if (propertySignatures.length === 0 && indexSignatures.length === 0)
      return {
        not: {
          type: "null"
        }
      };
    const out = {
      type: "object"
    };
    const properties = {};
    const required = [];
    for (const [index, property] of propertySignatures.entries()) {
      const propertyPath = [...path, "propertySignatures", index];
      if (typeof property.name !== "string") {
        throw errorWithPath("Objects property names must be strings", [...propertyPath, "name"]);
      }
      assignProperty(properties, property.name, compileAnnotatedMember(property, propertyPath, dependencies));
      if (!property.isOptional)
        required.push(property.name);
    }
    if (propertySignatures.length > 0)
      out.properties = properties;
    if (required.length > 0)
      out.required = required;
    const indexes = indexSignatures.map((signature, index) => {
      const indexPath = [...path, "indexSignatures", index];
      const schema = recur(signature.type, [...indexPath, "type"], dependencies);
      const type = equals(schema, {
        not: {}
      }) ? false : schema;
      const patterns = getParameterPatterns(signature.parameter, [...indexPath, "parameter"], new Set);
      if (patterns === undefined)
        dependencies.push(false);
      return {
        type,
        patterns
      };
    });
    const patternProperties = {};
    for (const {
      patterns,
      type
    } of indexes) {
      for (const pattern of patterns ?? []) {
        const previous = patternProperties[pattern];
        assignProperty(patternProperties, pattern, previous === undefined ? type : previous === false || type === false ? false : registerPendingOneOf(appendJsonSchema(previous, type)));
      }
    }
    const hasPatternProperties = Object.keys(patternProperties).length > 0;
    if (hasPatternProperties)
      out.patternProperties = patternProperties;
    const additionalPropertySchemas = indexes.filter(({
      patterns
    }) => patterns?.length === 0).map(({
      type
    }) => type);
    const hasUnrepresentableIndexPattern = indexes.some(({
      patterns
    }) => patterns === undefined);
    if (hasUnrepresentableIndexPattern && options?.onExcessProperty === "error") {
      const propertyNames = [];
      if (propertySignatures.length > 0)
        propertyNames.push({
          enum: Object.keys(properties)
        });
      for (const [index, signature] of indexSignatures.entries()) {
        propertyNames.push(getPropertyNameSchema(signature.parameter, [...path, "indexSignatures", index, "parameter"], dependencies, new Set));
      }
      out.propertyNames = propertyNames.length === 1 ? propertyNames[0] : {
        anyOf: propertyNames
      };
      const values = indexes.map(({
        type
      }) => type);
      out.additionalProperties = values.length === 1 ? values[0] : {
        anyOf: values
      };
      if (additionalPropertySchemas.length > 0) {
        out.allOf = additionalPropertySchemas.map((type) => ({
          type: "object",
          additionalProperties: type
        }));
      }
    } else if (additionalPropertySchemas.length === 0) {
      out.additionalProperties = hasUnrepresentableIndexPattern || options?.onExcessProperty !== "error";
    } else if (additionalPropertySchemas.length === 1 && propertySignatures.length === 0 && !hasPatternProperties) {
      out.additionalProperties = additionalPropertySchemas[0];
    } else {
      out.allOf = additionalPropertySchemas.map((type) => ({
        type: "object",
        additionalProperties: type
      }));
    }
    if (typeof out.additionalProperties === "object" && out.additionalProperties !== null && Object.keys(out.additionalProperties).length === 0) {
      delete out.additionalProperties;
    }
    return out;
  }
  function getPropertyNameSchema(parameter, path, dependencies, seenReferences) {
    switch (parameter._tag) {
      case "Number":
        return {
          type: "string",
          pattern: numberKeyPattern
        };
      case "Reference": {
        if (seenReferences.has(parameter.$ref))
          return {
            type: "string"
          };
        return getPropertyNameSchema(references[parameter.$ref], ["references", parameter.$ref], dependencies, new Set(seenReferences).add(parameter.$ref));
      }
      case "Union":
        return {
          anyOf: parameter.types.map((type) => getPropertyNameSchema(type, path, dependencies, seenReferences))
        };
      default:
        return recur(parameter, path, dependencies);
    }
  }
  function getParameterPatterns(parameter, path, seenReferences) {
    switch (parameter._tag) {
      case "Reference": {
        compileDefinition(parameter.$ref, path);
        if (seenReferences.has(parameter.$ref))
          return;
        const next = new Set(seenReferences).add(parameter.$ref);
        return getParameterPatterns(references[parameter.$ref], ["references", parameter.$ref], next);
      }
      case "String": {
        if (parameter.checks.length === 0)
          return [];
        if (parameter.checks.length !== 1 || parameter.checks[0]._tag !== "Filter" || parameter.checks[0].annotations?.toJsonSchema === undefined) {
          return;
        }
        const dependencies = [];
        const schema = recur(parameter, path, dependencies);
        if (!isExact(dependencies))
          return;
        return schema.type === "string" && typeof schema.pattern === "string" && hasOnlyKeywords(schema, "|type|pattern|title|description|default|examples|readOnly|writeOnly|") ? [schema.pattern] : undefined;
      }
      case "TemplateLiteral": {
        if (parameter.checks.length > 0)
          return;
        const {
          exact,
          pattern
        } = getTemplateLiteralPattern(parameter.parts);
        return exact ? [pattern] : undefined;
      }
      case "Union": {
        if (parameter.types.length === 0 || parameter.checks.length > 0 || parameter.options?.mode === "oneOf") {
          return;
        }
        const patterns = [];
        for (let index = 0;index < parameter.types.length; index++) {
          const memberPatterns = getParameterPatterns(parameter.types[index], [...path, "types", index], seenReferences);
          if (memberPatterns === undefined)
            return;
          if (memberPatterns.length === 0)
            return [];
          patterns.push(...memberPatterns);
        }
        return patterns;
      }
      case "Number":
        return parameter.checks.length === 0 ? [numberKeyPattern] : undefined;
      default:
        throw errorWithPath(`Invalid index signature parameter ${parameter._tag}`, path);
    }
  }
  function getTemplateLiteralPattern(parts) {
    const activeReferences = new Set;
    let exact = true;
    const pattern = `^${parts.map(getPartPattern).join("")}$`;
    return {
      pattern,
      exact
    };
    function getPartPattern(part) {
      if (part._tag !== "Reference" && part.checks.length > 0)
        exact = false;
      switch (part._tag) {
        case "Reference": {
          if (!Object.hasOwn(references, part.$ref)) {
            throw errorWithPath(`Invalid reference ${part.$ref}`, []);
          }
          if (activeReferences.has(part.$ref)) {
            throw errorWithPath(`Invalid recursive TemplateLiteral part ${part.$ref}`, []);
          }
          activeReferences.add(part.$ref);
          const pattern = getPartPattern(references[part.$ref]);
          activeReferences.delete(part.$ref);
          return pattern;
        }
        case "Literal":
          return getLiteralPattern(part.literal);
        case "Enum":
          return getAlternationPattern(part.enums.map(([_, value]) => getLiteralPattern(value)));
        case "String":
          return STRING_PATTERN;
        case "Number":
          return FINITE_PATTERN;
        case "BigInt":
          return "-?\\d+";
        case "TemplateLiteral":
          return part.parts.map(getPartPattern).join("");
        case "Union":
          if (part.types.length > 0 && part.options?.mode === "oneOf")
            exact = false;
          return getAlternationPattern(part.types.map(getPartPattern));
        default:
          throw errorWithPath(`Invalid TemplateLiteral part ${part._tag}`, []);
      }
    }
  }
}
function getLiteralPattern(value) {
  return escape(globalThis.String(value));
}
function getAlternationPattern(patterns) {
  return patterns.length === 0 ? "(?!)" : `(?:${patterns.join("|")})`;
}
function isJsonSchemaType(input) {
  return input === "string" || input === "number" || input === "boolean" || input === "array" || input === "object" || input === "null" || input === "integer";
}
function compactEnums(schemas) {
  let sharedType = undefined;
  const values = [];
  for (const schema of schemas) {
    const keys = Object.keys(schema);
    if (keys.length !== 2 || schema.type === undefined || !Array.isArray(schema.enum) || schema.enum.length === 0) {
      return;
    }
    if (sharedType === undefined)
      sharedType = schema.type;
    else if (schema.type !== sharedType)
      return;
    for (const value of schema.enum) {
      if (values.includes(value))
        return;
      values.push(value);
    }
  }
  return {
    type: sharedType,
    enum: values
  };
}
function toJsonSchemaDocument(document, options) {
  const output = compileJsonSchema([document.representation], [["representation"]], document.references, options);
  return {
    dialect: output.dialect,
    schema: output.schemas[0],
    definitions: output.definitions
  };
}

var defaultReferencePolicy = ({
  identifier
}) => identifier;
function annotationsField(annotations) {
  return annotations === undefined ? undefined : {
    annotations
  };
}
function toRepresentation(ast, options) {
  const {
    references,
    representations
  } = toRepresentations([ast], options);
  return {
    representation: representations[0],
    references
  };
}
function toRepresentations(asts, options) {
  const references = {};
  const usedReferences = new Set;
  const candidates = new Map;
  for (const ast of asts)
    visit(ast);
  const referencePolicy = options?.referencePolicy ?? defaultReferencePolicy;
  for (const variants of candidates.values()) {
    for (const candidate of variants) {
      const requestedReference = referencePolicy({
        ast: candidate.ast,
        occurrences: candidate.occurrences,
        identifier: candidate.identifier
      });
      if (requestedReference !== undefined) {
        const separator = requestedReference === candidate.identifier || !requestedReference.endsWith("_") ? "_" : "";
        candidate.reference = getReference(requestedReference, separator);
      } else if (candidate.isRecursive) {
        candidate.reference = getReference(`${candidate.ast._tag}_`, "");
      }
    }
  }
  const representations = map(asts, recur);
  return {
    representations,
    references
  };
  function getReference(prefix, separator) {
    let candidate = prefix;
    let suffix = 0;
    while (usedReferences.has(candidate)) {
      candidate = `${prefix}${separator}${++suffix}`;
    }
    usedReferences.add(candidate);
    return candidate;
  }
  function annotateReference(ast, candidate, reference) {
    const fallback = candidate.fallback;
    if (fallback !== undefined) {
      return resolveIdentifierFallback(ast) === fallback ? ast : annotate(ast, {
        [IDENTIFIER_FALLBACK_KEY]: fallback
      });
    }
    return reference === candidate.identifier ? ast : annotate(ast, {
      identifier: reference
    });
  }
  function getCandidate(input, encodingLength = input.encoding?.length ?? 0) {
    let ast = input;
    let content;
    while (ast.encoding !== undefined && encodingLength > 0) {
      const last = ast.encoding[encodingLength - 1];
      if (last.to.encoding === undefined && last.to._tag === "String") {
        const metadata = getContent(last.transformation.encode);
        if (metadata !== undefined) {
          content = {
            mediaType: metadata.mediaType,
            schema: metadata.preserveSchema ? getCandidate(ast, encodingLength - 1) : undefined
          };
        }
      }
      ast = last.to;
      encodingLength = ast.encoding?.length ?? 0;
    }
    const owner = getContextOwner(ast);
    let identifier = resolveIdentifier(ast);
    const fallback = identifier === undefined ? (ast !== input ? resolveIdentifier(input) : undefined) ?? resolveIdentifierFallback(ast) : undefined;
    if (fallback !== undefined)
      identifier = `${fallback}Encoded`;
    let variants = candidates.get(owner);
    if (variants === undefined) {
      variants = [];
      candidates.set(owner, variants);
    }
    let candidate = variants.find((candidate) => candidate.identifier === identifier && candidate.content?.mediaType === content?.mediaType && candidate.content?.schema === content?.schema);
    if (candidate === undefined) {
      candidate = {
        ast: owner,
        identifier,
        fallback,
        content,
        occurrences: 0
      };
      variants.push(candidate);
    }
    return candidate;
  }
  function visit(input) {
    visitCandidate(getCandidate(input));
    return input;
  }
  function visitCandidate(candidate) {
    const ast = candidate.ast;
    candidate.occurrences++;
    if (candidate.visiting) {
      candidate.isRecursive = true;
      return;
    }
    if (candidate.occurrences > 1)
      return;
    candidate.visiting = true;
    if (candidate.content?.schema !== undefined)
      visitCandidate(candidate.content.schema);
    visitChecks(ast.checks);
    switch (ast._tag) {
      default:
        if ("recur" in ast)
          ast.recur(visit);
        break;
      case "TemplateLiteral":
        ast.parts.forEach(visit);
        break;
      case "Suspend":
        visit(ast.thunk());
        break;
    }
    candidate.visiting = false;
  }
  function visitChecks(checks) {
    checks?.forEach((check) => {
      check.annotations?.representation?.schemas?.forEach((schema) => visit(toType(schema)));
      if (check._tag === "FilterGroup")
        visitChecks(check.checks);
    });
  }
  function recur(input) {
    return recurCandidate(getCandidate(input));
  }
  function recurCandidate(candidate) {
    const ast = candidate.ast;
    const reference = candidate.reference;
    if (reference !== undefined) {
      if (!candidate.emitted) {
        candidate.emitted = true;
        const annotated = candidate.identifier === undefined ? ast : annotateReference(ast, candidate, reference);
        const representation = on(annotated, candidate.content);
        assignProperty(references, reference, representation);
      }
      return {
        _tag: "Reference",
        $ref: reference
      };
    }
    return on(ast, candidate.content);
  }
  function on(ast, content) {
    const common = {
      checks: ast.checks?.map(fromCheck) ?? [],
      ...ast._tag === "Declaration" ? fromAnnotations(ast.annotations) : annotationsField(ast.annotations)
    };
    switch (ast._tag) {
      case "Declaration":
        return {
          _tag: ast._tag,
          typeParameters: ast.typeParameters.map(recur),
          ...common
        };
      default:
        return {
          _tag: ast._tag,
          ...content === undefined ? undefined : {
            content: {
              mediaType: content.mediaType,
              ...content.schema === undefined ? undefined : {
                schema: recurCandidate(content.schema)
              }
            }
          },
          ...common
        };
      case "Literal":
        return {
          _tag: ast._tag,
          literal: ast.literal,
          ...common
        };
      case "UniqueSymbol":
        return {
          _tag: ast._tag,
          symbol: ast.symbol,
          ...common
        };
      case "Enum":
        return {
          _tag: ast._tag,
          enums: ast.enums,
          ...common
        };
      case "TemplateLiteral":
        return {
          _tag: ast._tag,
          parts: ast.parts.map(recur),
          ...common
        };
      case "Arrays":
        return {
          _tag: ast._tag,
          elements: ast.elements.map((element) => {
            const projected = getLastEncoding(element);
            const annotations = projected.context?.annotations;
            return {
              isOptional: isOptional(projected),
              type: recur(element),
              ...annotationsField(annotations)
            };
          }),
          rest: ast.rest.map(recur),
          ...common
        };
      case "Objects":
        return {
          _tag: ast._tag,
          propertySignatures: ast.propertySignatures.map((property) => {
            const projected = getLastEncoding(property.type);
            const annotations = projected.context?.annotations;
            return {
              name: property.name,
              type: recur(property.type),
              isOptional: isOptional(projected),
              isMutable: isMutable(projected),
              ...annotationsField(annotations)
            };
          }),
          indexSignatures: ast.indexSignatures.map((index) => ({
            parameter: recur(index.parameter),
            type: recur(index.type)
          })),
          ...common
        };
      case "Union":
        return {
          _tag: ast._tag,
          types: ast.types.map(recur),
          ...ast.options === undefined ? {} : {
            options: ast.options
          },
          ...common
        };
      case "Suspend":
        return {
          _tag: ast._tag,
          ...common,
          checks: [],
          thunk: recur(ast.thunk())
        };
    }
  }
  function fromCheck(check) {
    return {
      ...check._tag === "Filter" ? {
        _tag: check._tag,
        aborted: check.aborted
      } : {
        _tag: check._tag,
        checks: map(check.checks, fromCheck)
      },
      ...fromAnnotations(check.annotations, true)
    };
  }
  function fromAnnotations(annotations, projectSchemas = false) {
    if (annotations === undefined)
      return;
    const {
      representation,
      ...ordinary
    } = annotations;
    const projected = projectSchemas && representation?.schemas !== undefined ? {
      ...representation,
      schemas: representation.schemas.map((schema) => recur(toType(schema)))
    } : representation;
    return {
      ...projected === undefined ? undefined : {
        representation: projected
      },
      ...Object.keys(ordinary).length === 0 ? undefined : {
        annotations: ordinary
      }
    };
  }
}

var omit2 = /* @__PURE__ */ dual(2, (self, keys) => {
  return buildStruct(self, (k, v) => !hasPropertyKey(keys, k) ? [k, v] : undefined);
});
var lambda = (f) => f;
var map7 = /* @__PURE__ */ dual(2, (self, lambda) => {
  return buildStruct(self, (k, v) => [k, lambda(v)]);
});
function hasPropertyKey(keys, key) {
  return keys.some((candidate) => candidate === key || typeof candidate === "number" && String(candidate) === key);
}
function buildStruct(source, f) {
  const out = {};
  for (const k of ownEnumerableKeys(source)) {
    const res = f(k, source[k]);
    if (res) {
      const [nk, nv] = res;
      assignProperty(out, nk, nv);
    }
  }
  return out;
}

var SchemaErrorTypeId = "~effect/Schema/SchemaError";
function isSchemaError(u) {
  return hasProperty2(u, SchemaErrorTypeId) && u[SchemaErrorTypeId] === SchemaErrorTypeId;
}

function declareConstructor() {
  return (typeParameters, run, annotations) => {
    return make7(new Declaration(typeParameters.map(getAST), (typeParameters) => run(typeParameters.map((ast) => make7(ast))), annotations));
  };
}
function declare(is, annotations) {
  return declareConstructor()([], () => (input, ast, options) => is(input) ? succeed5(input) : fail5(new InvalidType(ast, input, options)), annotations);
}
class SchemaError extends (/* @__PURE__ */ TaggedError2("SchemaError")) {
  [SchemaErrorTypeId] = SchemaErrorTypeId;
  constructor(issue) {
    const stackTraceLimit = getStackTraceLimit();
    setStackTraceLimit(0);
    try {
      super({
        issue
      });
    } finally {
      setStackTraceLimit(stackTraceLimit);
    }
  }
  get message() {
    return defaultFormatter(this.issue);
  }
  toJSON() {
    return {
      _tag: this._tag,
      message: this.message
    };
  }
  [NodeInspectSymbol]() {
    return this.toJSON();
  }
  toString() {
    return `SchemaError(${this.message})`;
  }
}
function isSchemaError2(u) {
  return isSchemaError(u);
}
function fromIssueEffect(self) {
  if (effectIsExit(self)) {
    return fromIssueExit(self);
  }
  return catchCause2(self, (cause) => failCauseSync2(() => map3(cause, (issue) => new SchemaError(issue))));
}
function fromIssueExit(exit) {
  return isSuccess3(exit) ? exit : failCause2(map3(exit.cause, (issue) => new SchemaError(issue)));
}
function getSchemaErrorOrThrow(cause, message) {
  let schemaError;
  for (const reason of cause.reasons) {
    if (!isFailReason2(reason) || !isSchemaError2(reason.error)) {
      throw new globalThis.Error(message, {
        cause
      });
    }
    schemaError ??= reason.error;
  }
  if (schemaError === undefined) {
    throw new globalThis.Error(message, {
      cause
    });
  }
  return schemaError;
}
function runSchemaErrorSync(self) {
  const exit = runSyncExit2(self);
  if (isSuccess3(exit)) {
    return exit.value;
  }
  throw getSchemaErrorOrThrow(exit.cause, "Sync adapter can only throw schema errors");
}
var is2 = is;
function decodeUnknownEffect2(schema, options) {
  const parser = decodeUnknownEffect(schema, options);
  return (input, options) => {
    return fromIssueEffect(parser(input, options));
  };
}
var decodeUnknownOption2 = decodeUnknownOption;
function decodeUnknownResult2(schema, options) {
  const parser = decodeUnknownResult(schema, options);
  return (input, options) => {
    return mapError(parser(input, options), (issue) => new SchemaError(issue));
  };
}
function decodeUnknownSync(schema, options) {
  const parser = decodeUnknownEffect2(schema, options);
  return (input, options) => {
    return runSchemaErrorSync(parser(input, options));
  };
}
var make7 = make6;
var optionalKey2 = /* @__PURE__ */ lambda((schema) => make7(optionalKey(schema.ast), {
  schema
}));
var optional2 = /* @__PURE__ */ lambda((self) => {
  const schema = UndefinedOr(self);
  return make7(optional(self.ast), {
    schema
  });
});
var mutableKey2 = /* @__PURE__ */ lambda((schema) => make7(mutableKey(schema.ast), {
  schema
}));
var toType2 = /* @__PURE__ */ lambda((schema) => make7(toType(schema.ast), {
  schema
}));
var toEncoded2 = /* @__PURE__ */ lambda((schema) => make7(toEncoded(schema.ast), {
  schema
}));
function Literal2(literal) {
  const out = make7(new Literal(literal), {
    literal,
    transform(to) {
      return out.pipe(decodeTo2(Literal2(to), {
        decode: transform(() => to),
        encode: transform(() => literal)
      }));
    }
  });
  return out;
}
var Never2 = /* @__PURE__ */ make7(never2);
var Unknown2 = /* @__PURE__ */ make7(unknown);
var Null2 = /* @__PURE__ */ make7(null_);
var Undefined2 = /* @__PURE__ */ make7(undefined_3);
var String5 = /* @__PURE__ */ make7(string2);
var Number5 = /* @__PURE__ */ make7(number2);
var Boolean3 = /* @__PURE__ */ make7(boolean);
function makeStruct(ast, fields) {
  return make7(ast, {
    fields,
    mapFields(f, options) {
      const fields = f(this.fields);
      return makeStruct(struct(fields, options?.unsafePreserveChecks ? this.ast.checks : undefined), fields);
    }
  });
}
function Struct(fields) {
  return makeStruct(struct(fields, undefined), fields);
}
function Record(key, value) {
  return make7(record2(key.ast, value.ast), {
    key,
    value
  });
}
function StructWithRest(schema, records) {
  return make7(structWithRest(schema.ast, records.map(getAST)), {
    schema,
    records
  });
}
function makeTuple(ast, elements) {
  return make7(ast, {
    elements,
    mapElements(f, options) {
      const elements = f(this.elements);
      return makeTuple(tuple(elements, options?.unsafePreserveChecks ? this.ast.checks : undefined), elements);
    }
  });
}
function Tuple(elements) {
  return makeTuple(tuple(elements), elements);
}
function TupleWithRest(schema, rest) {
  return make7(tupleWithRest(schema.ast, rest.map(getAST)), {
    schema,
    rest
  });
}
var ArraySchema = /* @__PURE__ */ lambda((schema) => make7(new Arrays(false, [], [schema.ast]), {
  value: schema
}));
var mutable2 = /* @__PURE__ */ lambda((schema) => make7(mutable(schema.ast), {
  schema
}));
function makeUnion(ast, members) {
  return make7(ast, {
    members,
    mapMembers(f, options) {
      const members = f(this.members);
      return makeUnion(union(members, this.ast.options, options?.unsafePreserveChecks ? this.ast.checks : undefined), members);
    }
  });
}
function Union2(members, options) {
  return makeUnion(union(members, options, undefined), members);
}
function Literals(literals) {
  const members = literals.map(Literal2);
  return make7(union(members, undefined, undefined), {
    literals,
    members,
    mapMembers(f) {
      return Union2(f(this.members));
    },
    pick(literals) {
      return Literals(literals);
    },
    transform(to) {
      return Union2(members.map((member, index) => member.transform(to[index])));
    }
  });
}
var NullOr = /* @__PURE__ */ lambda((self) => Union2([self, Null2]));
var UndefinedOr = /* @__PURE__ */ lambda((self) => Union2([self, Undefined2]));
function brand(identifier) {
  return (schema) => make7(schema.ast, {
    schema,
    identifier
  });
}
function middlewareDecoding2(decode) {
  return (schema) => make7(middlewareDecoding(schema.ast, new Middleware(decode, identity)), {
    schema
  });
}
function catchDecoding(f) {
  return catchDecodingWithContext(f);
}
function catchDecodingWithContext(f) {
  return (self) => middlewareDecoding2(catchEager2(f))(self);
}
function decodeTo2(to, transformation) {
  return (from) => {
    return make7(decodeTo(from.ast, to.ast, transformation ? makeTransformation(transformation) : passthrough3()), {
      from,
      to
    });
  };
}
function withConstructorDefault2(defaultValue) {
  return (schema) => make7(withConstructorDefault(schema.ast, defaultValue), {
    schema
  });
}
function toIssueEffect(self) {
  if (effectIsExit(self) && self._tag === "Success") {
    return self;
  }
  return catchCause2(self, (cause) => failCauseSync2(() => map3(cause, (error) => error.issue)));
}
function withDecodingDefault(defaultValue, options) {
  const encode = options?.encodingStrategy === "omit" ? omit() : passthrough2();
  return (self) => {
    return optional2(toEncoded2(self)).pipe(decodeTo2(self, {
      decode: withDefault(toIssueEffect(defaultValue)),
      encode
    }));
  };
}
function tag(literal) {
  return Literal2(literal).pipe(withConstructorDefault2(succeed5(literal)));
}
function TaggedStruct(value, fields) {
  return Struct({
    _tag: tag(value),
    ...fields
  });
}
function instanceOf(constructor, annotations) {
  return declare((u) => u instanceof constructor, annotations);
}
function link() {
  return (encodeTo, transformation) => {
    return new Link(encodeTo.ast, makeTransformation(transformation));
  };
}
var makeFilter2 = makeFilter;
function isPattern2(regExp, annotations) {
  const source = regExp.source;
  const flags = regExp.flags;
  const canExport = /^[dg]*uy?$/.test(flags);
  return isPattern(regExp, {
    toJsonSchema: () => canExport ? {
      pattern: flags.endsWith("y") ? `^(?:${source})` : source
    } : [{}, true],
    ...annotations
  });
}
function isBase64(annotations) {
  const pattern = "^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$";
  const regExp = /^[0-9a-zA-Z+/]*={0,2}$/;
  return makeFilter2((s) => s.length % 4 === 0 && regExp.test(s), {
    expected: "a base64 encoded string",
    representation: {
      id: "effect/schema/isBase64",
      payload: null
    },
    toJsonSchema: () => ({
      pattern
    }),
    arbitraryConstraint: {
      patterns: [{
        source: pattern,
        flags: ""
      }]
    },
    ...annotations
  });
}
function literalToJsonSchema(literal, original, pattern) {
  if (literal.length === 0)
    return original.length === 0 ? {} : [{}, true];
  const constraint = {
    pattern: new globalThis.RegExp(pattern).source
  };
  return literal === original ? constraint : [constraint, true];
}
function isStartingWith(startsWith, annotations) {
  const formatted = JSON.stringify(startsWith);
  const regExp = new globalThis.RegExp(`^${escape(startsWith)}`);
  const jsonSchemaLiteral = startsWith.replace(/[\uD800-\uDBFF]$/, "");
  return makeFilter2((s) => s.startsWith(startsWith), {
    expected: `a string starting with ${formatted}`,
    representation: {
      id: "effect/schema/isStartingWith",
      payload: {
        startsWith
      }
    },
    toJsonSchema: () => literalToJsonSchema(jsonSchemaLiteral, startsWith, `^${escape(jsonSchemaLiteral)}`),
    arbitraryConstraint: {
      patterns: [{
        source: regExp.source,
        flags: regExp.flags
      }]
    },
    ...annotations
  });
}
var Finite = /* @__PURE__ */ make7(finite);
function makeIsGreaterThan(options) {
  const gt = isGreaterThan(options.order);
  const formatter = options.formatter ?? format;
  return (exclusiveMinimum, annotations) => {
    return makeFilter2((input) => gt(input, exclusiveMinimum), {
      expected: `a value greater than ${formatter(exclusiveMinimum)}`,
      arbitraryConstraint: {
        order: options.order,
        minimum: exclusiveMinimum,
        exclusiveMinimum: true
      },
      ...options.annotate?.(exclusiveMinimum),
      ...annotations
    });
  };
}
function makeIsGreaterThanOrEqualTo(options) {
  const gte = isGreaterThanOrEqualTo(options.order);
  const formatter = options.formatter ?? format;
  return (minimum, annotations) => {
    return makeFilter2((input) => gte(input, minimum), {
      expected: `a value greater than or equal to ${formatter(minimum)}`,
      arbitraryConstraint: {
        order: options.order,
        minimum
      },
      ...options.annotate?.(minimum),
      ...annotations
    });
  };
}
function makeIsLessThanOrEqualTo(options) {
  const lte = isLessThanOrEqualTo(options.order);
  const formatter = options.formatter ?? format;
  return (maximum, annotations) => {
    return makeFilter2((input) => lte(input, maximum), {
      expected: `a value less than or equal to ${formatter(maximum)}`,
      arbitraryConstraint: {
        order: options.order,
        maximum
      },
      ...options.annotate?.(maximum),
      ...annotations
    });
  };
}
function encodeNumberPayload(number) {
  if (!globalThis.Number.isFinite(number)) {
    throw new globalThis.RangeError(`Expected a finite number, got ${format(number)}`);
  }
  return number;
}
var isGreaterThan2 = /* @__PURE__ */ makeIsGreaterThan({
  order: Number2,
  annotate: (exclusiveMinimum) => ({
    representation: {
      id: "effect/schema/isGreaterThan",
      payload: {
        exclusiveMinimum: encodeNumberPayload(exclusiveMinimum)
      }
    },
    toJsonSchema: () => ({
      exclusiveMinimum
    })
  })
});
var isGreaterThanOrEqualTo2 = /* @__PURE__ */ makeIsGreaterThanOrEqualTo({
  order: Number2,
  annotate: (minimum) => ({
    representation: {
      id: "effect/schema/isGreaterThanOrEqualTo",
      payload: {
        minimum: encodeNumberPayload(minimum)
      }
    },
    toJsonSchema: () => ({
      minimum
    })
  })
});
var isLessThanOrEqualTo3 = /* @__PURE__ */ makeIsLessThanOrEqualTo({
  order: Number2,
  annotate: (maximum) => ({
    representation: {
      id: "effect/schema/isLessThanOrEqualTo",
      payload: {
        maximum: encodeNumberPayload(maximum)
      }
    },
    toJsonSchema: () => ({
      maximum
    })
  })
});
function isInt(annotations) {
  return makeFilter2((n) => globalThis.Number.isSafeInteger(n), {
    expected: "an integer",
    representation: {
      id: "effect/schema/isInt",
      payload: null
    },
    toJsonSchema: () => ({
      type: "integer",
      minimum: globalThis.Number.MIN_SAFE_INTEGER,
      maximum: globalThis.Number.MAX_SAFE_INTEGER
    }),
    arbitraryConstraint: {
      number: "integer"
    },
    ...annotations
  });
}
var Int = /* @__PURE__ */ Number5.check(/* @__PURE__ */ isInt());
function isMinLength(minLength, annotations) {
  minLength = normalizeCardinality(minLength);
  return makeIsMinLength(minLength, Math.ceil(minLength / 2), annotations);
}
function makeIsMinLength(minLength, minCodePoints, annotations) {
  return makeFilter2((input) => input.length >= minLength, {
    expected: `a value with a length of at least ${minLength}`,
    representation: {
      id: "effect/schema/isMinLength",
      payload: {
        minLength
      }
    },
    toJsonSchema: ({
      type
    }) => type === "string" ? minLength <= 1 ? {
      minLength: minCodePoints
    } : [{
      minLength: minCodePoints
    }, true] : type === "array" ? {
      minItems: minLength
    } : type === undefined ? [{
      minLength: minCodePoints,
      minItems: minLength
    }, true] : [{}, true],
    [STRUCTURAL_ANNOTATION_KEY]: true,
    arbitraryConstraint: {
      minLength
    },
    ...annotations
  });
}
function isNonEmpty2(annotations) {
  return makeIsMinLength(1, 1, annotations);
}
function isMaxLength(maxLength, annotations) {
  maxLength = normalizeCardinality(maxLength);
  return makeFilter2((input) => input.length <= maxLength, {
    expected: `a value with a length of at most ${maxLength}`,
    representation: {
      id: "effect/schema/isMaxLength",
      payload: {
        maxLength
      }
    },
    toJsonSchema: ({
      type
    }) => type === "string" ? maxLength === 0 ? {
      maxLength
    } : [{
      maxLength
    }, true] : type === "array" ? {
      maxItems: maxLength
    } : type === undefined ? [{
      maxLength,
      maxItems: maxLength
    }, true] : [{}, true],
    [STRUCTURAL_ANNOTATION_KEY]: true,
    arbitraryConstraint: {
      maxLength
    },
    ...annotations
  });
}
function normalizeCardinality(value) {
  if (!globalThis.Number.isFinite(value)) {
    throw new globalThis.RangeError(`Expected a finite number, got ${value}`);
  }
  return Math.max(0, Math.floor(value));
}
var NonEmptyString = /* @__PURE__ */ String5.check(/* @__PURE__ */ isNonEmpty2());
var RegExp3 = /* @__PURE__ */ instanceOf(globalThis.RegExp, {
  representation: {
    id: "effect/schema/RegExp",
    payload: null
  },
  expected: "RegExp",
  toCodecJson: () => link()(Struct({
    source: String5,
    flags: String5
  }), transformEffect2({
    decode: (e, options) => try_3({
      try: () => new globalThis.RegExp(e.source, e.flags),
      catch: () => new InvalidValue({
        expected: "valid RegExp source and flags"
      }, e, options)
    }),
    encode: (regExp) => succeed5({
      source: regExp.source,
      flags: regExp.flags
    })
  }))
});
var URLString = /* @__PURE__ */ String5.annotate({
  expected: "a string that will be decoded as a URL"
});
var URL2 = /* @__PURE__ */ instanceOf(globalThis.URL, {
  representation: {
    id: "effect/schema/URL",
    payload: null
  },
  expected: "URL",
  toCodecJson: () => link()(URLString, urlFromString)
});
var File = /* @__PURE__ */ instanceOf(globalThis.File, {
  representation: {
    id: "effect/schema/File",
    payload: null
  },
  expected: "File",
  toCodecJson: () => link()(Struct({
    data: String5.check(isBase64()),
    type: String5,
    name: String5,
    lastModified: Int
  }), transformEffect2({
    decode: (e, options) => match(decode(e.data), {
      onFailure: () => fail5(new InvalidValue({
        expected: "a valid Base64 string"
      }, e.data, options)),
      onSuccess: (bytes) => {
        const buffer = new globalThis.Uint8Array(bytes);
        return succeed5(new globalThis.File([buffer], e.name, {
          type: e.type,
          lastModified: e.lastModified
        }));
      }
    }),
    encode: (file, options) => tryPromise2({
      try: async () => {
        const bytes = new globalThis.Uint8Array(await file.arrayBuffer());
        return {
          data: encode(bytes),
          type: file.type,
          name: file.name,
          lastModified: file.lastModified
        };
      },
      catch: () => new InvalidValue({
        expected: "a readable File"
      }, file, options)
    })
  }))
});
var URLSearchParams2 = /* @__PURE__ */ instanceOf(globalThis.URLSearchParams, {
  representation: {
    id: "effect/schema/URLSearchParams",
    payload: null
  },
  expected: "URLSearchParams",
  toCodecJson: () => link()(String5.annotate({
    expected: "a query string that will be decoded as URLSearchParams"
  }), transform2({
    decode: (e) => new globalThis.URLSearchParams(e),
    encode: (params) => params.toString()
  }))
});
var Base64String = /* @__PURE__ */ String5.annotate({
  expected: "a base64 encoded string that will be decoded as Uint8Array",
  format: "byte",
  contentEncoding: "base64"
});
var Uint8Array2 = /* @__PURE__ */ instanceOf(globalThis.Uint8Array, {
  representation: {
    id: "effect/schema/Uint8Array",
    payload: null
  },
  expected: "Uint8Array",
  toCodecJson: () => link()(Base64String, uint8ArrayFromBase64String)
});
var arbitraryMinimumDateTimestamp = -8640000000000000;
var arbitraryMaximumDateTimestamp = 8640000000000000;
var arbitraryMinimumZonedDateTimeTimestamp = arbitraryMinimumDateTimestamp + 14 * 60 * 60 * 1000;
var arbitraryMaximumZonedDateTimeTimestamp = arbitraryMaximumDateTimestamp - 14 * 60 * 60 * 1000;
var arbitraryMinimumTimeZoneOffset = -12 * 60 * 60 * 1000;
var arbitraryMaximumTimeZoneOffset = 14 * 60 * 60 * 1000;
function toJsonSchemaDocument2(schema, options) {
  const document = toRepresentation(toCodecJsonAST(schema.ast), options);
  return toJsonSchemaDocument(document, options);
}
import { readFile } from "fs/promises";

function errorMessage(error) {
  if (error instanceof AggregateError)
    return [error.message, ...error.errors.map(errorMessage)].join(`
`);
  return error instanceof Error ? error.message : String(error);
}
function failWith(refusal) {
  return (message) => fail5(refusal(message));
}
function rejectWith(refusal) {
  return (message) => fail2(refusal(message));
}
function attemptWith(refusal) {
  return (run) => try_({ try: run, catch: (error) => refusal(errorMessage(error)) });
}
function awaitWith(refusal) {
  return (run) => tryPromise2({ try: run, catch: (error) => refusal(errorMessage(error), error) });
}

function decodeWith(schema, value, reject) {
  return decodeUnknownEffect2(schema, { errors: "all" })(value).pipe(mapError3(reject));
}
function parseWith(reject) {
  return (schema, value) => decodeWith(schema, value, reject);
}

class HostFailure extends TaggedError2("HostFailure") {
}
function hostFailure(message, cause) {
  return new HostFailure({ message, cause });
}
var attemptPromise = awaitWith(hostFailure);
var parse2 = parseWith((cause) => hostFailure(errorMessage(cause), cause));
function readJson(path) {
  return attemptPromise(() => Bun.file(path).json());
}
function readText(path) {
  return attemptPromise(() => readFile(path, "utf8"));
}

import { writeFile } from "fs/promises";
import { join, resolve as resolve4 } from "path";

import { appendFileSync } from "fs";

function mutableStruct(fields) {
  return Struct(fields).mapFields(map7(mutableKey2));
}
function strictStruct(fields) {
  const structure = mutableStruct(fields);
  const kept = StructWithRest(structure.mapFields(map7(toEncoded2)), [
    Record(String5, mutableKey2(Unknown2))
  ]);
  const schema = kept.check(makeFilter2((value) => {
    const extra = Object.keys(value).filter((key) => !Object.hasOwn(fields, key));
    return extra.length ? extra.map((key) => ({ path: [key], issue: new UnexpectedKey(structure.ast) })) : true;
  }, { toJsonSchema: () => ({ propertyNames: { enum: Object.keys(fields) } }) })).pipe(decodeTo2(structure));
  return Object.assign(schema, { fields: structure.fields });
}
function looseStruct(fields) {
  return StructWithRest(mutableStruct(fields), [
    Record(otherKeys(fields), mutableKey2(Unknown2))
  ]);
}
function otherKeys(fields) {
  const excluded = Object.keys(fields).map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return String5.check(matchesPattern(new RegExp(`^(?!(?:${excluded})$)[\\s\\S]*$`, "u")));
}
function mutableArray(item) {
  return mutable2(ArraySchema(item));
}
function decodeSync(schema, value) {
  return decodeUnknownSync(schema, { errors: "all" })(value);
}
function safeDecode(schema, value) {
  return match(decodeUnknownResult2(schema, { errors: "all" })(value), {
    onSuccess: (data) => ({ success: true, data, error: undefined }),
    onFailure: (error) => ({
      success: false,
      data: undefined,
      error: Object.assign(error, { issues: schemaIssues(error) })
    })
  });
}
var issueDetails = new WeakMap;
function issueOf(issue) {
  const value = new InvalidValue({ message: issue.message });
  issueDetails.set(value, issue);
  return issue.path?.length ? new Pointer(issue.path, value) : value;
}
function withValidation(schema, check) {
  return schema.check(makeFilter2((value) => {
    const issues = [];
    check(value, { addIssue: (issue) => issues.push(issueOf(issue)) });
    return issues.length ? issues : true;
  }));
}
function refined(schema, check, message = "Invalid value") {
  return schema.check(makeFilter2((value) => Boolean(check(value)) || (typeof message === "string" ? message : issueOf(message))));
}
function mapped(schema, output, map, encode) {
  return schema.pipe(decodeTo2(output, {
    decode: transformEffect((value) => suspend2(() => {
      const issues = [];
      const result = map(value, { addIssue: (issue) => issues.push(issueOf(issue)) });
      const [first, ...rest] = issues;
      return first ? fail5(new Composite(schema.ast, [first, ...rest])) : succeed5(result);
    })),
    encode: transform(encode)
  }));
}
function schemaIssues(error) {
  const output = [];
  function visit(issue, path) {
    if (issue._tag === "Pointer") {
      visit(issue.issue, [...path, ...issue.path]);
      return;
    }
    if ("issues" in issue && issue.issues.length) {
      for (const child of issue.issues)
        visit(child, path);
      return;
    }
    if ("issue" in issue) {
      visit(issue.issue, path);
      return;
    }
    const detail = issueDetails.get(issue);
    if (issue._tag === "UnexpectedKey") {
      const key = String(path.at(-1));
      output.push({
        code: "unrecognized_keys",
        keys: [key],
        path: path.slice(0, -1),
        message: `Unrecognized key: "${key}"`
      });
    } else {
      output.push({
        code: detail?.code ?? "invalid",
        path,
        message: makeFormatterDefault()(issue),
        ...detail?.params ? { params: detail.params } : {}
      });
    }
  }
  visit(error.issue, []);
  return output;
}
function mutableRecord(key, value) {
  const record = Record(key, mutableKey2(value));
  const kept = StructWithRest(Record(key, mutableKey2(toEncoded2(value))), [
    Record(String5, mutableKey2(Unknown2))
  ]);
  const validKey = is2(toType2(key));
  return kept.check(makeFilter2((values) => {
    const issues = Object.keys(values).filter((name) => !validKey(name)).map((name) => new Pointer([name], new InvalidValue({ message: "Invalid record key" })));
    return issues.length ? issues : true;
  }, { toJsonSchema: () => ({ propertyNames: toJsonSchemaDocument2(key).schema }) })).pipe(decodeTo2(record));
}
var numberFromInput = mapped(Unknown2, Finite, (value) => Number(value), (value) => value);
function matchesPattern(pattern, annotations) {
  return isPattern2(pattern, { ...annotations, toJsonSchema: () => ({ pattern: pattern.source }) });
}

var hostEnvironmentSchema = looseStruct({
  GITHUB_OUTPUT: optional2(String5),
  GITHUB_ACTIONS: optional2(String5)
});
function hostEnvironment(environment = process.env) {
  return decodeSync(hostEnvironmentSchema, environment);
}
function inGitHubActions(environment = hostEnvironment()) {
  return environment.GITHUB_ACTIONS === "true";
}

class OutputFailure extends TaggedError2("OutputFailure") {
}
function outputEntry(name, value) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(name)) {
    return fail2(new OutputFailure({ message: `Invalid output name: ${name}` }));
  }
  const marker = `value_${crypto.randomUUID()}`;
  return succeed2(`${name}<<${marker}
${value}
${marker}
`);
}
function writeOutput(name, value) {
  return suspend2(() => writeOutputTo(hostEnvironment().GITHUB_OUTPUT, name, value));
}
function writeOutputTo(file, name, value) {
  return gen3(function* () {
    if (!file)
      return yield* new OutputFailure({ message: "GITHUB_OUTPUT is required" });
    const entry = yield* fromResult2(outputEntry(name, value));
    yield* try_3({
      try: () => appendFileSync(file, entry),
      catch: (error) => new OutputFailure({ message: error instanceof Error ? error.message : String(error) })
    });
  });
}

function writeRendered(directory, rendered, log) {
  return gen3(function* () {
    const { name, content } = yield* rendered.pipe(mapError3((error) => new HostFailure({ message: error.detail ?? error.message, cause: error })));
    const path = join(resolve4(directory), name);
    yield* attemptPromise(() => writeFile(path, content, { flag: "wx" }));
    log(path);
    const entry = hostEnvironment().GITHUB_OUTPUT ? writeOutput("file", path) : fromResult2(outputEntry("file", path)).pipe(flatMap3((text) => sync2(() => {
      process.stderr.write(text);
    })));
    yield* entry.pipe(mapError3((error) => new HostFailure({ message: error.message, cause: error })));
  });
}

var shaPattern = /^[0-9a-f]{40}$/;
var sha256HexPattern = /^[a-f0-9]{64}$/;
var identifierPattern = /^[a-z][a-z0-9-]{0,63}$/;

var streamNameSchema = String5.check(matchesPattern(identifierPattern)).pipe(brand("StreamName"));
var isStreamName = is2(streamNameSchema);
var defaultStreamName = decodeSync(streamNameSchema, "main");

var diagnosticCodes = [
  "invalid-manifest",
  "unsupported",
  "cycle",
  "duplicate-identity",
  "unknown-reference",
  "versioned-reference",
  "binding-missing",
  "binding-not-dispatchable",
  "wildcard-ref",
  "each-package-input",
  "required-uncovered",
  "version-file-missing",
  "reserved-operation",
  "credential-undeclared",
  "grant-missing",
  "registry-setup",
  "license-missing",
  "package-metadata",
  "legacy",
  "unclassified-precondition",
  "invalid-configuration",
  "configuration-drift",
  "lookup-failed",
  "unconfigured",
  "version-tagged",
  "release-unchecked",
  "companion-module",
  "package-tag",
  "deprecated-key",
  "deprecated-begin-operation"
];
var diagnosticSubject = Union2([
  mutableStruct({ kind: Literal2("file"), path: String5 }),
  mutableStruct({ kind: Literal2("package"), key: String5 }),
  mutableStruct({ kind: Literal2("stream"), name: streamNameSchema }),
  mutableStruct({ kind: Literal2("binding"), stream: streamNameSchema, operation: String5 }),
  mutableStruct({ kind: Literal2("credential"), alias: String5 })
]);
var diagnostic = mutableStruct({
  code: Literals(diagnosticCodes),
  severity: Literals(["blocking", "warning"]),
  subject: optional2(diagnosticSubject),
  message: String5
});
function preconditionDiagnostic(message) {
  return { code: "unclassified-precondition", severity: "blocking", message };
}

var resources = [
  "repository",
  "execution",
  "credential",
  "grant",
  "route",
  "authenticator",
  "release-event",
  "destination",
  "stream",
  "workflow"
];
var conflictKinds = ["stale-plan", "stale-revision", "stale-version", "override-digest", "protocol"];
var identityIssuers = ["github-actions", "openauth"];
var services = ["github", "registry", "d1", ...identityIssuers];
var issue = mutableStruct({
  path: mutableArray(Union2([String5, Finite])),
  message: String5
});
var apiError = Union2([
  mutableStruct({ code: Literal2("unauthenticated") }),
  mutableStruct({ code: Literal2("forbidden"), reason: String5 }),
  mutableStruct({ code: Literal2("security-key-required") }),
  mutableStruct({
    code: Literal2("not-found"),
    resource: Literals(resources),
    id: optional2(String5)
  }),
  mutableStruct({
    code: Literal2("method-not-allowed"),
    allowed: mutableArray(Literals(["GET", "POST"]))
  }),
  mutableStruct({ code: Literal2("invalid"), issues: mutableArray(issue) }),
  mutableStruct({
    code: Literal2("conflict"),
    kind: Literals(conflictKinds),
    expected: optional2(String5),
    actual: optional2(String5)
  }),
  mutableStruct({ code: Literal2("precondition"), diagnostics: mutableArray(diagnostic) }),
  mutableStruct({
    code: Literal2("upstream"),
    service: Literals(services),
    retryable: Literal2(true)
  }),
  mutableStruct({ code: Literal2("internal"), incident: String5 })
]);
var errorEnvelope = mutableStruct({ error: String5, problem: optional2(apiError) });
var resourceLabels = {
  repository: "Repository",
  execution: "Execution",
  credential: "Stored value",
  grant: "Grant",
  route: "Route",
  authenticator: "Authenticator",
  "release-event": "Release event",
  destination: "Destination",
  stream: "Release stream",
  workflow: "Workflow"
};
function messageOf(problem) {
  switch (problem.code) {
    case "unauthenticated":
      return "Authentication required";
    case "forbidden":
      return problem.reason;
    case "security-key-required":
      return "This action needs a security-key touch; upgrade the beepboop CLI";
    case "not-found":
      return `${resourceLabels[problem.resource]} not found`;
    case "method-not-allowed":
      return "Method not allowed";
    case "invalid":
      return problem.issues.map((entry) => entry.path.length ? `${entry.path.join(".")}: ${entry.message}` : entry.message).join("; ") || "Invalid request";
    case "conflict":
      return `Request conflicts with current state (${problem.kind})`;
    case "precondition":
      return problem.diagnostics.map((entry) => entry.message).join(`
`) || "Precondition failed";
    case "upstream":
      return `${problem.service} is unavailable; try again`;
    case "internal":
      return `Internal error ${problem.incident}`;
  }
}

class DomainError extends TaggedError2("DomainError") {
}
function domainError(problem, message = messageOf(problem)) {
  return new DomainError({ problem, message });
}
function precondition(message) {
  return domainError({ code: "precondition", diagnostics: [preconditionDiagnostic(message)] });
}
function invalid3(message, path = []) {
  return domainError({ code: "invalid", issues: [{ path, message }] }, message);
}
function upstream(service, message) {
  return domainError({ code: "upstream", service, retryable: true }, message);
}

var stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
function parseChecksums(source) {
  return gen3(function* () {
    const result = new Map;
    for (const [index, line] of source.split(/\r?\n/).entries()) {
      if (!line)
        continue;
      const match = /^([a-fA-F0-9]{64}) [ *](\S+)$/.exec(line);
      if (!match?.[1] || !match[2])
        return yield* precondition(`Malformed checksum line ${index + 1}`);
      if (result.has(match[2]))
        return yield* precondition(`Duplicate checksum for ${match[2]}`);
      result.set(match[2], match[1].toLowerCase());
    }
    return result;
  });
}
function expand(value, variables) {
  const unknown = [...value.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1] ?? "").find((key) => !Object.hasOwn(variables, key));
  return unknown === undefined ? succeed5(value.replace(/\{([^{}]+)\}/g, (_match, key) => variables[key] ?? "")) : fail5(precondition(`Unknown template variable ${unknown}`));
}
function https(value) {
  return sync2(() => URL.parse(value)).pipe(filterOrFail2((url) => url !== null && url.protocol === "https:" && !url.username && !url.password && !url.hash, () => precondition("Expected an HTTPS release URL")), as2(value));
}
function releaseTag(version, tag) {
  const resolved = tag ?? `v${version}`;
  if (!stableVersion.test(version))
    return fail5(precondition("Expected stable MAJOR.MINOR.PATCH version"));
  if (!resolved || [...resolved].some((character) => character <= " " || character === "?" || character === "#")) {
    return fail5(precondition("Invalid release tag"));
  }
  return succeed5(resolved);
}
function assetName(template, variables) {
  return expand(template, variables).pipe(filterOrFail2((asset) => Boolean(asset) && !/[\\/]/.test(asset) && asset !== "." && asset !== "..", () => precondition("Expected an asset filename")));
}
function checksumOf(checksums, asset) {
  const digest = checksums.get(asset);
  return digest ? succeed5(digest) : fail5(precondition(`Checksum missing for ${asset}`));
}

var invalid4 = rejectWith(precondition);
var textSchema = String5.check(isMinLength(1));
var stringsSchema = mutableArray(String5);
var countSchema = Int.check(isGreaterThan2(0));
var shaSchema = String5.check(matchesPattern(shaPattern));
var looseSchema = optional2(Unknown2);
function decode2(schema, value) {
  const parsed = safeDecode(schema, value);
  return parsed.success ? succeed2(parsed.data) : invalid4(parsed.error.message);
}
function record3(value) {
  return typeof value !== "object" || value === null || Array.isArray(value) ? invalid4("Expected object") : succeed2(Object.fromEntries(Object.entries(value)));
}
function string3(value) {
  return typeof value === "string" ? succeed2(value) : invalid4("Expected string");
}
function text(value) {
  return typeof value === "string" && value.length > 0 ? succeed2(value) : invalid4("Expected nonempty string");
}
function array2(value) {
  return Array.isArray(value) ? succeed2(value) : invalid4("Expected array");
}
function strings(value) {
  return array2(value).pipe(flatMap((items) => all(items.map(text))));
}
function matches(value, pattern) {
  return text(value).pipe(flatMap((result) => pattern.test(result) ? succeed2(result) : invalid4("Invalid value format")));
}
function sha(value) {
  return matches(value, shaPattern);
}

var rpcDomainError = TaggedStruct("DomainError", {
  problem: apiError,
  message: String5
});
function classify(error, incident) {
  if (error instanceof DomainError)
    return { problem: error.problem, message: error.message };
  if (error instanceof Error) {
    const decoded = safeDecode(rpcDomainError, error);
    if (decoded.success)
      return { problem: decoded.data.problem, message: decoded.data.message };
  }
  if (error instanceof SchemaError) {
    const problem = { code: "internal", incident };
    return { problem, message: messageOf(problem) };
  }
  if (error instanceof SyntaxError) {
    const message = "Invalid JSON in request or configuration";
    return { problem: { code: "invalid", issues: [{ path: [], message }] }, message };
  }
  const problem = { code: "internal", incident };
  return { problem, message: messageOf(problem) };
}
function toDomainError(error) {
  if (error instanceof DomainError)
    return error;
  const { problem, message } = classify(error, crypto.randomUUID());
  const detail = error instanceof SchemaError ? error.message : error instanceof Error ? error.message : String(error);
  return new DomainError({ problem, message, detail, cause: error });
}
function fromSync(run) {
  return suspend2(() => match(try_(run), {
    onSuccess: succeed5,
    onFailure: (error) => error instanceof DomainError || error instanceof SchemaError || error instanceof SyntaxError ? fail5(toDomainError(error)) : die3(error)
  }));
}

var stagedPath = refined(textSchema, (path) => !path.startsWith("/") && !path.split("/").some((part) => part === ".." || part === ""), "Expected a relative path inside the staged cask");
var platform = strictStruct({ arm: textSchema, intel: textSchema, caveats: optional2(textSchema) });
var shells = ["bash", "zsh", "fish", "pwsh"];
var completionDirectories = {
  bash: "etc/bash_completion.d",
  zsh: "share/zsh/site-functions",
  fish: "share/fish/vendor_completions.d",
  pwsh: "share/pwsh/completions"
};
var homebrewConfiguration = refined(strictStruct({
  token: String5.check(matchesPattern(/^[a-z0-9][a-z0-9-]*$/)),
  name: textSchema,
  desc: textSchema,
  homepage: textSchema,
  url: textSchema,
  verified: optional2(textSchema),
  macos: optional2(platform),
  linux: optional2(platform),
  naked: optional2(strictStruct({ glob: textSchema, name: stagedPath })),
  binaries: mutableArray(strictStruct({ path: stagedPath, target: optional2(stagedPath) })).check(isMinLength(1)),
  completions: optional2(strictStruct({
    executable: stagedPath,
    arguments: mutableArray(textSchema).check(isMinLength(1)),
    shells: mutableArray(Literals(shells)).check(isMinLength(1))
  })),
  caveats: optional2(textSchema)
}), (config) => config.macos !== undefined || config.linux !== undefined, "Expected macos or linux assets");
var symbolicVersion = "#{version}";
function ruby(value) {
  return `"${value.replaceAll("\\", "\\\\").replaceAll('"', "\\\"").replaceAll("#{", "\\#{")}"`;
}
function nest(lines) {
  return lines.map((line) => line ? `  ${line}` : line);
}
function block(head, body) {
  return [`${head} do`, ...nest(body), "end"];
}
function sections(...groups) {
  return groups.filter((group) => group.length).flatMap((group, index) => index ? ["", ...group] : [...group]);
}
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}
function livecheck(version, tag) {
  const [prefix = "", suffix = ""] = tag.split(version);
  const plain = suffix === "" && (prefix === "" || prefix === "v");
  return block("livecheck", [
    "url :url",
    ...plain ? [] : [`regex(/^${escapeRegex(prefix)}(\\d+(?:\\.\\d+)+)${escapeRegex(suffix)}$/i)`],
    "strategy :github_latest"
  ]);
}
function variant(config, asset, checksums, version, tag) {
  return gen3(function* () {
    const name = yield* assetName(asset, { version });
    const sha256 = yield* checksumOf(checksums, name);
    yield* https(yield* expand(config.url, { version, tag: encodeURIComponent(tag), asset: encodeURIComponent(name) }));
    const url = yield* expand(config.url, {
      version: symbolicVersion,
      tag: encodeURIComponent(tag).replaceAll(version, symbolicVersion),
      asset: encodeURIComponent(yield* assetName(asset, { version: symbolicVersion })).replaceAll(encodeURIComponent(symbolicVersion), symbolicVersion)
    });
    return [
      `version ${ruby(version)}`,
      `sha256 ${ruby(sha256)}`,
      ...config.verified ? [
        `url ${ruby(url).replaceAll(`\\${symbolicVersion}`, symbolicVersion)},`,
        `    verified: ${ruby(config.verified)}`
      ] : [`url ${ruby(url).replaceAll(`\\${symbolicVersion}`, symbolicVersion)}`]
    ];
  });
}
function generateCask(options) {
  return gen3(function* () {
    const config = yield* fromSync(() => decodeSync(homebrewConfiguration, options.configuration));
    const version = options.version;
    const tag = yield* releaseTag(version, options.tag);
    if (!tag.includes(version))
      return yield* precondition(`Release tag ${tag} does not contain ${version}`);
    const checksums = yield* parseChecksums(options.checksums);
    yield* https(config.homepage);
    const platforms = [];
    for (const [os, assets] of [["on_macos", config.macos], ["on_linux", config.linux]]) {
      if (!assets)
        continue;
      const arm = yield* variant(config, assets.arm, checksums, version, tag);
      const intel = yield* variant(config, assets.intel, checksums, version, tag);
      platforms.push(...block(os, [
        ...block("on_arm", arm),
        ...block("on_intel", intel),
        ...assets.caveats ? [`caveats ${ruby(assets.caveats)}`] : []
      ]));
    }
    const completions = config.completions;
    const call = "generate_completions_from_executable";
    const artifacts = [
      ...config.naked ? ["container type: :naked"] : [],
      ...config.binaries.map((binary) => `binary ${ruby(binary.path)}${binary.target ? `, target: ${ruby(binary.target)}` : ""}`),
      ...completions ? [
        `${call} ${[completions.executable, ...completions.arguments].map(ruby).join(", ")},`,
        `${" ".repeat(call.length + 1)}base_name: ${ruby(completions.executable.split("/").at(-1) ?? "")},`,
        `${" ".repeat(call.length + 1)}shells:    [${completions.shells.map((shell) => `:${shell}`).join(", ")}]`
      ] : []
    ];
    const steps = [
      ...config.naked ? [
        `move ${ruby(config.naked.glob)}, ${ruby(config.naked.name)}, source_glob: true`,
        `set_permissions ${ruby(config.naked.name)}, "755", recursive: false`
      ] : [],
      ...(completions?.shells ?? []).map((shell) => `mkdir_p ${ruby(completionDirectories[shell])}, base: :homebrew_prefix`),
      ...config.macos ? block("on_macos", ['run "/usr/bin/xattr", args: ["-dr", "com.apple.quarantine", "{{staged_path}}"]']) : []
    ];
    const body = sections(platforms, [`name ${ruby(config.name)}`, `desc ${ruby(config.desc)}`, `homepage ${ruby(config.homepage)}`], livecheck(version, tag), artifacts, steps.length ? block("preflight_steps", steps) : [], config.caveats ? [`caveats ${ruby(config.caveats)}`] : [], ["zap :not_required"]);
    return ["# frozen_string_literal: true", "", ...block(`cask ${ruby(config.token)}`, body), ""].join(`
`);
  });
}

var generate = command("generate").description("Write a Homebrew cask for a published release").flag("config", flag.path({ type: "file" }).env().required().describe("Cask metadata JSON file")).flag("version", flag.string({ pattern: stableVersion }).env().required().describe("Stable release version, MAJOR.MINOR.PATCH")).flag("tag", flag.string().env().describe("Release tag; defaults to v followed by the version")).flag("checksums", flag.path({ type: "file" }).env().required().describe("Release SHA-256 checksums file")).flag("out", flag.path({ type: "directory", create: true }).env().required().describe("Directory for the generated cask")).action(({ flags, out }) => runPromise2(gen3(function* () {
  const configuration = yield* parse2(homebrewConfiguration, yield* readJson(flags.config));
  const checksums = yield* readText(flags.checksums);
  yield* writeRendered(flags.out, generateCask({ configuration, version: flags.version, tag: flags.tag || undefined, checksums }).pipe(map4((content) => ({ name: `${configuration.token}.rb`, content }))), (line) => out.log(line));
})));
var app = cli("beepboop-homebrew").envPrefix("HOMEBREW_CASK_").help({ flagSpelling: "kebab" }).description("Generate a Homebrew cask from cask metadata and release checksums").default(generate, { route: true });

await app.run();
