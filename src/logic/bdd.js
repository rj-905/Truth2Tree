import { formatProductLiterals } from './core';

export const MAX_BDD_VARS = 32;

/**
 * Reduced Ordered Binary Decision Diagram (ROBDD) Manager.
 * Supports up to 32 variables without 2^n truth-table expansion.
 */
export class BDDManager {
  constructor(varNames = []) {
    if (varNames.length > MAX_BDD_VARS) {
      throw new Error(`Maximum supported variables is ${MAX_BDD_VARS} (got ${varNames.length}).`);
    }
    this.varNames = [...varNames];
    this.ZERO = 0;
    this.ONE = 1;
    // nodes[id] = { id, varIdx, low, high } (0 and 1 are terminals)
    this.nodes = [
      { id: 0, varIdx: Infinity, low: 0, high: 0 },
      { id: 1, varIdx: Infinity, low: 1, high: 1 },
    ];
    this.uniqueTable = new Map();
    this.iteCache = new Map();
  }

  ensureVar(name) {
    let idx = this.varNames.indexOf(name);
    if (idx === -1) {
      if (this.varNames.length >= MAX_BDD_VARS) {
        throw new Error(`Exceeded maximum limit of ${MAX_BDD_VARS} variables.`);
      }
      idx = this.varNames.length;
      this.varNames.push(name);
    }
    return idx;
  }

  mk(varIdx, low, high) {
    if (low === high) return low;
    const key = `${varIdx}:${low}:${high}`;
    const existing = this.uniqueTable.get(key);
    if (existing !== undefined) return existing;

    const id = this.nodes.length;
    this.nodes.push({ id, varIdx, low, high });
    this.uniqueTable.set(key, id);
    return id;
  }

  varNode(varIdx) {
    return this.mk(varIdx, this.ZERO, this.ONE);
  }

  cofactor(u, varIdx, val) {
    const node = this.nodes[u];
    if (node.varIdx > varIdx) return u;
    if (node.varIdx === varIdx) return val === 1 ? node.high : node.low;
    return this.mk(
      node.varIdx,
      this.cofactor(node.low, varIdx, val),
      this.cofactor(node.high, varIdx, val)
    );
  }

  ite(f, g, h) {
    if (f === this.ONE) return g;
    if (f === this.ZERO) return h;
    if (g === this.ONE && h === this.ZERO) return f;
    if (g === h) return g;

    const key = `${f}:${g}:${h}`;
    const cached = this.iteCache.get(key);
    if (cached !== undefined) return cached;

    const topVar = Math.min(
      this.nodes[f].varIdx,
      this.nodes[g].varIdx,
      this.nodes[h].varIdx
    );

    const low = this.ite(
      this.cofactor(f, topVar, 0),
      this.cofactor(g, topVar, 0),
      this.cofactor(h, topVar, 0)
    );
    const high = this.ite(
      this.cofactor(f, topVar, 1),
      this.cofactor(g, topVar, 1),
      this.cofactor(h, topVar, 1)
    );

    const res = this.mk(topVar, low, high);
    this.iteCache.set(key, res);
    return res;
  }

  not(f) {
    return this.ite(f, this.ZERO, this.ONE);
  }

  and(f, g) {
    return this.ite(f, g, this.ZERO);
  }

  or(f, g) {
    return this.ite(f, this.ONE, g);
  }

  xor(f, g) {
    return this.ite(f, this.not(g), g);
  }

  /**
   * Converts a single cube (Map<varIdx, 0|1>) back into a BDD node.
   */
  cubeToBDD(cube) {
    let bdd = this.ONE;
    const entries = Array.from(cube.entries()).sort((a, b) => b[0] - a[0]);
    for (const [varIdx, val] of entries) {
      const v = this.varNode(varIdx);
      bdd = this.and(bdd, val === 1 ? v : this.not(v));
    }
    return bdd;
  }

  cubesToBDD(cubes) {
    let acc = this.ZERO;
    for (const cube of cubes) {
      acc = this.or(acc, this.cubeToBDD(cube));
    }
    return acc;
  }

  /**
   * Minato-Morreale Irredundant Sum-of-Products (ISOP) directly on ROBDD.
   * Works for up to 32 variables without expanding to 2^n minterms.
   */
  extractISOPCubes(f, fUpper) {
    if (f === this.ZERO) return [];
    if (fUpper === this.ONE) return [new Map()];

    const topVar = Math.min(this.nodes[f].varIdx, this.nodes[fUpper].varIdx);

    const f0 = this.cofactor(f, topVar, 0);
    const f1 = this.cofactor(f, topVar, 1);
    const u0 = this.cofactor(fUpper, topVar, 0);
    const u1 = this.cofactor(fUpper, topVar, 1);

    const g0 = this.and(f0, this.not(u1));
    const c0 = this.extractISOPCubes(g0, u0);
    const f0Cov = this.cubesToBDD(c0);

    const g1 = this.and(f1, this.not(u0));
    const c1 = this.extractISOPCubes(g1, u1);
    const f1Cov = this.cubesToBDD(c1);

    const r0 = this.and(f0, this.not(f0Cov));
    const r1 = this.and(f1, this.not(f1Cov));
    const cBoth = this.extractISOPCubes(this.or(r0, r1), this.and(u0, u1));

    const result = [];
    for (const cube of c0) {
      const next = new Map(cube);
      next.set(topVar, 0);
      result.push(next);
    }
    for (const cube of c1) {
      const next = new Map(cube);
      next.set(topVar, 1);
      result.push(next);
    }
    for (const cube of cBoth) {
      result.push(new Map(cube));
    }
    return result;
  }

  extractSOP(root, dcRoot = this.ZERO) {
    const fUpper = this.or(root, dcRoot);
    const cubes = this.extractISOPCubes(root, fUpper);
    if (cubes.length === 0) return '0';
    if (cubes.some((c) => c.size === 0)) return '1';

    const terms = cubes.map((cube) => {
      const entries = Array.from(cube.entries()).sort((a, b) => a[0] - b[0]);
      const literals = entries.map(([varIdx, val]) => {
        const name = this.varNames[varIdx];
        return val === 1 ? name : `${name}'`;
      });
      return formatProductLiterals(literals, this.varNames);
    });

    return terms.join(' + ');
  }

  extractPOS(root, dcRoot = this.ZERO) {
    const negRoot = this.not(root);
    const fUpper = this.or(negRoot, dcRoot);
    const cubes = this.extractISOPCubes(negRoot, fUpper);
    if (cubes.length === 0) return '1';
    if (cubes.some((c) => c.size === 0)) return '0';

    const clauses = cubes.map((cube) => {
      const entries = Array.from(cube.entries()).sort((a, b) => a[0] - b[0]);
      const literals = entries.map(([varIdx, val]) => {
        const name = this.varNames[varIdx];
        // Complement of off-set cube literal
        return val === 1 ? `${name}'` : name;
      });
      return `(${literals.join('+')})`;
    });

    return clauses.join('');
  }

  /**
   * Collects reachable nodes in topological order (root first) for display/SVG.
   */
  getReachableNodes(root) {
    const visited = new Set();
    const order = [];

    const visit = (id) => {
      if (visited.has(id)) return;
      visited.add(id);
      const node = this.nodes[id];
      if (id !== this.ZERO && id !== this.ONE) {
        visit(node.low);
        visit(node.high);
      }
      order.push(node);
    };

    visit(root);
    return order;
  }

  formatTreeText(root) {
    if (root === this.ZERO) return 'root: 0';
    if (root === this.ONE) return 'root: 1';

    const reachable = this.getReachableNodes(root)
      .filter((n) => n.id !== this.ZERO && n.id !== this.ONE)
      .reverse();

    const labelOf = (id) => {
      if (id === this.ZERO) return '0';
      if (id === this.ONE) return '1';
      if (id === root) return 'root';
      return `n${id}`;
    };

    return reachable
      .map(
        (n) =>
          `${labelOf(n.id)}: ${this.varNames[n.varIdx]} ? ${labelOf(n.high)} : ${labelOf(n.low)}`
      )
      .join('\n');
  }
}

/**
 * Builds an ROBDD from truth table rows.
 */
export function buildBDDFromTruthTable({ rows, headers, numInputs, outputColIndex }) {
  const inputNames = headers.slice(0, numInputs);
  const mgr = new BDDManager(inputNames);

  let f = mgr.ZERO;
  let dc = mgr.ZERO;

  for (const row of rows) {
    if (!row || row.length < numInputs + 1) continue;
    let cube = mgr.ONE;
    let valid = true;

    for (let i = 0; i < numInputs; i++) {
      const bit = row[i];
      const v = mgr.varNode(i);
      if (bit === 1 || bit === '1') {
        cube = mgr.and(cube, v);
      } else if (bit === 0 || bit === '0') {
        cube = mgr.and(cube, mgr.not(v));
      } else {
        valid = false;
        break;
      }
    }
    if (!valid) continue;

    const out = String(row[outputColIndex]).trim().toUpperCase();
    if (out === '1') f = mgr.or(f, cube);
    else if (out === 'X' || out === '-') dc = mgr.or(dc, cube);
  }

  return { mgr, root: f, dcRoot: dc };
}

/**
 * Parses a Boolean formula (e.g. "A'B + C & !D", "(A | B) ^ C") into an ROBDD.
 */
export function buildBDDFromFormula(formula) {
  const src = formula.trim();
  if (!src) throw new Error('Please enter a Boolean formula.');

  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ('()+|&*^!~\''.includes(ch) || ch === '·') {
      tokens.push({ type: ch === '·' ? '*' : ch, value: ch });
      i++;
      continue;
    }
    if (/[A-Za-z0-9_]/.test(ch)) {
      let ident = '';
      while (i < src.length && /[A-Za-z0-9_{}]/.test(src[i])) {
        ident += src[i++];
      }
      if (ident === '0' || ident === '1') {
        tokens.push({ type: 'CONST', value: ident });
      } else {
        tokens.push({ type: 'IDENT', value: ident });
      }
      continue;
    }
    throw new Error(`Unexpected character "${ch}" in formula.`);
  }

  const mgr = new BDDManager([]);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const canStartFactor = (tok) =>
    tok && (tok.type === 'IDENT' || tok.type === 'CONST' || tok.type === '(' || tok.type === '!' || tok.type === '~');

  function parseOr() {
    let left = parseXor();
    while (peek() && (peek().type === '+' || peek().type === '|')) {
      consume();
      left = mgr.or(left, parseXor());
    }
    return left;
  }

  function parseXor() {
    let left = parseAnd();
    while (peek() && peek().type === '^') {
      consume();
      left = mgr.xor(left, parseAnd());
    }
    return left;
  }

  function parseAnd() {
    let left = parseUnary();
    while (peek()) {
      const t = peek().type;
      if (t === '&' || t === '*') {
        consume();
        left = mgr.and(left, parseUnary());
      } else if (canStartFactor(peek())) {
        // Implicit AND (e.g. AB or A(B+C))
        left = mgr.and(left, parseUnary());
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary() {
    if (peek() && (peek().type === '!' || peek().type === '~')) {
      consume();
      return mgr.not(parseUnary());
    }
    let node = parsePrimary();
    while (peek() && peek().type === "'") {
      consume();
      node = mgr.not(node);
    }
    return node;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of formula.');
    if (tok.type === '(') {
      consume();
      const expr = parseOr();
      if (!peek() || peek().type !== ')') {
        throw new Error('Missing closing parenthesis ")".');
      }
      consume();
      return expr;
    }
    if (tok.type === 'CONST') {
      consume();
      return tok.value === '1' ? mgr.ONE : mgr.ZERO;
    }
    if (tok.type === 'IDENT') {
      consume();
      // Split adjacent single-letter variables like AB only if no underscore
      // Wait: treat single-token identifier as one variable; users can write A*B or A B for multi-char
      const idx = mgr.ensureVar(tok.value);
      return mgr.varNode(idx);
    }
    throw new Error(`Unexpected token "${tok.value}" in formula.`);
  }

  const root = parseOr();
  if (pos < tokens.length) {
    throw new Error(`Unexpected token "${tokens[pos].value}" near end of formula.`);
  }

  return { mgr, root, dcRoot: mgr.ZERO };
}

/**
 * Parses a Decision Tree / BDD specification as input.
 * Supports:
 * 1) Node-list lines:
 *    root: A ? n1 : 0
 *    n1: B ? 1 : C
 * 2) Nested ternary expression:
 *    A ? (B ? 1 : C) : 0
 */
export function buildBDDFromTreeSpec(spec) {
  const text = spec.trim();
  if (!text) throw new Error('Please enter a decision tree / BDD specification.');

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));

  const mgr = new BDDManager([]);

  // Check if node-list format ("label: var ? high : low")
  if (lines.some((l) => /^[A-Za-z0-9_{}]+\s*:/.test(l))) {
    const nodeDefs = new Map();
    let rootLabel = null;

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) {
        throw new Error(`Invalid tree line "${line}". Expected "label: Var ? high : low".`);
      }
      const label = line.slice(0, colonIdx).trim();
      const body = line.slice(colonIdx + 1).trim();
      if (!rootLabel) rootLabel = label;

      if (body === '0' || body === '1') {
        nodeDefs.set(label, { type: 'CONST', value: body });
        continue;
      }

      const match = body.match(/^([A-Za-z0-9_{}]+)\s*\?\s*([A-Za-z0-9_{}]+)\s*:\s*([A-Za-z0-9_{}]+)$/);
      if (!match) {
        throw new Error(
          `Invalid node definition "${line}". Use "label: Var ? trueBranch : falseBranch".`
        );
      }
      nodeDefs.set(label, {
        type: 'BRANCH',
        varName: match[1],
        highRef: match[2],
        lowRef: match[3],
      });
    }

    if (nodeDefs.has('root')) rootLabel = 'root';

    const memo = new Map();
    const visiting = new Set();

    const compileRef = (ref) => {
      if (ref === '0') return mgr.ZERO;
      if (ref === '1') return mgr.ONE;
      if (memo.has(ref)) return memo.get(ref);
      if (visiting.has(ref)) {
        throw new Error(`Cycle detected in decision tree at node "${ref}".`);
      }

      const def = nodeDefs.get(ref);
      if (!def) {
        // Treat undefined bare identifier as a variable leaf (e.g., "C")
        const vIdx = mgr.ensureVar(ref);
        return mgr.varNode(vIdx);
      }
      if (def.type === 'CONST') {
        return def.value === '1' ? mgr.ONE : mgr.ZERO;
      }

      visiting.add(ref);
      const varIdx = mgr.ensureVar(def.varName);
      const highBdd = compileRef(def.highRef);
      const lowBdd = compileRef(def.lowRef);
      visiting.delete(ref);

      const res = mgr.ite(mgr.varNode(varIdx), highBdd, lowBdd);
      memo.set(ref, res);
      return res;
    };

    const root = compileRef(rootLabel);
    return { mgr, root, dcRoot: mgr.ZERO };
  }

  // Nested ternary expression: "A ? (B ? 1 : C) : 0"
  const src = lines.join(' ');
  let pos = 0;

  const skipWs = () => {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
  };

  function parseTernary() {
    skipWs();
    if (src[pos] === '(') {
      pos++;
      const inner = parseTernary();
      skipWs();
      if (src[pos] !== ')') throw new Error('Missing closing ")" in tree expression.');
      pos++;
      return inner;
    }

    let ident = '';
    while (pos < src.length && /[A-Za-z0-9_{}]/.test(src[pos])) {
      ident += src[pos++];
    }
    if (!ident) throw new Error(`Unexpected character "${src[pos] || ''}" in tree.`);

    let node;
    if (ident === '0') node = mgr.ZERO;
    else if (ident === '1') node = mgr.ONE;
    else node = mgr.varNode(mgr.ensureVar(ident));

    skipWs();
    if (src[pos] === '?') {
      pos++;
      const highBranch = parseTernary();
      skipWs();
      if (src[pos] !== ':') throw new Error('Expected ":" in ternary tree expression.');
      pos++;
      const lowBranch = parseTernary();
      return mgr.ite(node, highBranch, lowBranch);
    }

    return node;
  }

  const root = parseTernary();
  skipWs();
  if (pos < src.length) {
    throw new Error(`Unexpected trailing text "${src.slice(pos)}" in tree expression.`);
  }

  return { mgr, root, dcRoot: mgr.ZERO };
}
