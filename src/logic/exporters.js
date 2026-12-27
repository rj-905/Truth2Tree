/**
 * Converts a variable name (including subscripted forms like Q_{n+1} or Q_N)
 * into a valid Verilog / VHDL / C identifier.
 */
export function sanitizeIdentifier(name, fallback = 'sig') {
  const raw = String(name || '').trim();
  if (!raw) return fallback;

  let cleaned = raw
    .replace(/\+/g, '_plus_')
    .replace(/-/g, '_minus_')
    .replace(/[{}]/g, '')
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!cleaned) return fallback;
  if (/^[0-9]/.test(cleaned)) {
    cleaned = `v_${cleaned}`;
  }
  return cleaned;
}

/**
 * Converts Quine-McCluskey implicant pattern strings (e.g. ['1-0', '-11'])
 * into structured literal cubes for export and schematic generation.
 */
export function cubesFromImplicants(patterns, inputNames, isPOS = false) {
  if (!patterns || patterns.length === 0) {
    return { constant: isPOS ? '1' : '0', cubes: [] };
  }

  const cubes = [];
  for (const pi of patterns) {
    const literals = [];
    for (let i = 0; i < pi.length; i++) {
      if (pi[i] === '-') continue;
      literals.push({
        varName: inputNames[i],
        negated: isPOS ? pi[i] === '1' : pi[i] === '0',
      });
    }
    if (literals.length === 0) {
      return { constant: isPOS ? '0' : '1', cubes: [] };
    }
    cubes.push(literals);
  }

  return { constant: null, cubes };
}

function collectUsedInputs(cubes, inputNames = []) {
  const set = new Set();
  for (const cube of cubes) {
    for (const lit of cube) set.add(lit.varName);
  }
  if (inputNames.length > 0) {
    const ordered = inputNames.filter((n) => set.has(n));
    const extras = Array.from(set).filter((n) => !ordered.includes(n));
    return [...ordered, ...extras];
  }
  return Array.from(set);
}

function buildSanitizedMap(names, outputVar) {
  const map = new Map();
  const used = new Set();
  const unique = (base) => {
    let candidate = base;
    let suffix = 1;
    while (used.has(candidate)) {
      candidate = `${base}_${suffix++}`;
    }
    used.add(candidate);
    return candidate;
  };

  let sanitizedAny = false;
  for (const n of names) {
    const clean = sanitizeIdentifier(n, 'in');
    if (clean !== n) sanitizedAny = true;
    map.set(n, unique(clean));
  }
  const cleanOutBase = sanitizeIdentifier(outputVar, 'y');
  if (cleanOutBase !== outputVar) sanitizedAny = true;
  const cleanOut = unique(cleanOutBase);

  return { map, cleanOut, sanitizedAny };
}

/**
 * Generates Verilog expression or full combinational module.
 */
export function toVerilog({
  outputVar = 'y',
  cubes = [],
  constant = null,
  form = 'SOP',
  inputNames = [],
  wrapModule = false,
}) {
  const usedInputs = collectUsedInputs(cubes, inputNames);
  const { map, cleanOut, sanitizedAny } = buildSanitizedMap(usedInputs, outputVar);
  const isPOS = form === 'POS';

  let rhs;
  if (constant !== null) {
    rhs = `1'b${constant}`;
  } else if (cubes.length === 0) {
    rhs = isPOS ? "1'b1" : "1'b0";
  } else {
    const termStrs = cubes.map((cube) => {
      const lits = cube.map((l) => {
        const id = map.get(l.varName) || sanitizeIdentifier(l.varName);
        return l.negated ? `~${id}` : id;
      });
      if (lits.length === 1) return lits[0];
      return `(${lits.join(isPOS ? ' | ' : ' & ')})`;
    });
    rhs = termStrs.join(isPOS ? ' & ' : ' | ');
  }

  const assignLine = `assign ${cleanOut} = ${rhs};`;
  if (!wrapModule) {
    return { code: assignLine, sanitizedAny };
  }

  const portInputs = (inputNames.length > 0 ? inputNames : usedInputs).map((n) => {
    if (!map.has(n)) map.set(n, sanitizeIdentifier(n));
    return `  input  wire ${map.get(n)},`;
  });

  const code = [
    `module ${cleanOut}_logic (`,
    ...portInputs,
    `  output wire ${cleanOut}`,
    `);`,
    `  ${assignLine}`,
    `endmodule`,
  ].join('\n');

  return { code, sanitizedAny };
}

/**
 * Generates VHDL signal assignment or full entity + architecture.
 */
export function toVHDL({
  outputVar = 'y',
  cubes = [],
  constant = null,
  form = 'SOP',
  inputNames = [],
  wrapModule = false,
}) {
  const usedInputs = collectUsedInputs(cubes, inputNames);
  const { map, cleanOut, sanitizedAny } = buildSanitizedMap(usedInputs, outputVar);
  const isPOS = form === 'POS';

  let rhs;
  if (constant !== null) {
    rhs = `'${constant}'`;
  } else if (cubes.length === 0) {
    rhs = isPOS ? "'1'" : "'0'";
  } else {
    const termStrs = cubes.map((cube) => {
      const lits = cube.map((l) => {
        const id = map.get(l.varName) || sanitizeIdentifier(l.varName);
        return l.negated ? `(not ${id})` : id;
      });
      if (lits.length === 1) return lits[0];
      return `(${lits.join(isPOS ? ' or ' : ' and ')})`;
    });
    rhs = termStrs.join(isPOS ? ' and ' : ' or ');
  }

  const assignLine = `${cleanOut} <= ${rhs};`;
  if (!wrapModule) {
    return { code: assignLine, sanitizedAny };
  }

  const ports = (inputNames.length > 0 ? inputNames : usedInputs).map((n) => {
    if (!map.has(n)) map.set(n, sanitizeIdentifier(n));
    return `    ${map.get(n)} : in  std_logic;`;
  });

  const code = [
    `library ieee;`,
    `use ieee.std_logic_1164.all;`,
    ``,
    `entity ${cleanOut}_logic is`,
    `  port (`,
    ...ports,
    `    ${cleanOut} : out std_logic`,
    `  );`,
    `end entity ${cleanOut}_logic;`,
    ``,
    `architecture rtl of ${cleanOut}_logic is`,
    `begin`,
    `  ${assignLine}`,
    `end architecture rtl;`,
  ].join('\n');

  return { code, sanitizedAny };
}

/**
 * Generates C / JavaScript logical (&&, ||, !) or bitwise (&, |, ~) expression.
 */
export function toCExpression({
  outputVar = 'y',
  cubes = [],
  constant = null,
  form = 'SOP',
  inputNames = [],
  dialect = 'logical', // 'logical' | 'bitwise'
}) {
  const usedInputs = collectUsedInputs(cubes, inputNames);
  const { map, cleanOut, sanitizedAny } = buildSanitizedMap(usedInputs, outputVar);
  const isPOS = form === 'POS';
  const andOp = dialect === 'bitwise' ? ' & ' : ' && ';
  const orOp = dialect === 'bitwise' ? ' | ' : ' || ';
  const notOp = dialect === 'bitwise' ? '~' : '!';

  let rhs;
  if (constant !== null) {
    rhs = constant;
  } else if (cubes.length === 0) {
    rhs = isPOS ? '1' : '0';
  } else {
    const termStrs = cubes.map((cube) => {
      const lits = cube.map((l) => {
        const id = map.get(l.varName) || sanitizeIdentifier(l.varName);
        return l.negated ? `${notOp}${id}` : id;
      });
      if (lits.length === 1) return lits[0];
      return `(${lits.join(isPOS ? orOp : andOp)})`;
    });
    rhs = termStrs.join(isPOS ? andOp : orOp);
  }

  return { code: `${cleanOut} = ${rhs};`, sanitizedAny };
}
