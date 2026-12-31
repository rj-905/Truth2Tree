import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  runMinimizeTruthTable,
  runMinimizeFormulaOrTree,
  runCheckEquivalence,
  runExportHdl,
  runBuildKmap,
} from '../src/logic/toolApi.js';

// Text shared by several tools, so the model sees the same rules everywhere.
const FORMULA_SYNTAX =
  'Formula syntax: NOT is !A, ~A or A\'; AND is &, * or a space; XOR is ^; OR is | or +. ' +
  'Always put an operator or space between variables: "A & B". "AB" is read as ONE variable named AB. ' +
  'Use parentheses whenever operator precedence could be ambiguous.';

const TREE_SYNTAX =
  'Tree syntax: a ternary such as A ? (B ? 1 : 0) : C, or a node list with one node per line, ' +
  'starting at "root", e.g. "root: A ? n1 : 0" then "n1: B ? 1 : C".';

const ROWS_DESCRIPTION =
  'Truth table as an array of rows, each row listing the input values and then the output, ' +
  'all rows the same length. Inputs are 0 or 1. Output is 0, 1, or "X"/"-" for don\'t-care. ' +
  'Example (2-input OR): [[0,0,0],[0,1,1],[1,0,1],[1,1,1]].';

const HEADERS_DESCRIPTION =
  'Column names in the same order as the row values, e.g. ["A", "B", "y"]. ' +
  'Pass the user\'s own signal names so results use them.';

const NUM_INPUTS_DESCRIPTION =
  'Number of input columns. Omit unless the table has more than one output column; defaults to row length - 1.';

const OUTPUT_COL_DESCRIPTION =
  'Zero-based index of the output column to use. Omit to use the last column.';

const INSTRUCTIONS =
  'Exact Boolean logic tools. Call them for any minimization, equivalence check, K-map or HDL/code ' +
  'export instead of working it out by hand, and report the expressions they return without altering them. ' +
  'Choose by input: truth table -> minimize_truth_table; formula or decision tree -> ' +
  'minimize_formula_or_tree; "are these the same?" -> check_equivalence; Verilog/VHDL/C/JS -> export_hdl ' +
  '(it minimizes by itself, so no minimize call is needed first); Karnaugh map -> build_kmap. ' +
  'If a call returns an error, fix the input and call again.';

const server = new McpServer(
  {
    name: 'boolean-extractor',
    version: '1.0.0',
  },
  { instructions: INSTRUCTIONS }
);

const cellValueSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.enum(['0', '1', 'X', 'x', '-']),
]);

function handleToolCall(fn) {
  try {
    const result = fn();
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (err) {
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: `Error: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    };
  }
}

// 1. minimize_truth_table
server.registerTool(
  'minimize_truth_table',
  {
    title: 'Minimize Truth Table',
    description:
      'Minimizes one output of a truth table to exact minimal SOP and POS (Quine-McCluskey + Petrick), ' +
      'with don\'t-care support. Returns canonical forms, minimized forms and ROBDD node-list text. ' +
      'Use when the user gives a table, minterms or maxterms (expand them into rows first). ' +
      'For a formula or decision tree use minimize_formula_or_tree. ' +
      'For several outputs, call once per output.',
    inputSchema: {
      headers: z
        .array(z.string())
        .optional()
        .describe(HEADERS_DESCRIPTION),
      rows: z
        .array(z.array(cellValueSchema))
        .min(1)
        .describe(ROWS_DESCRIPTION),
      numInputs: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(NUM_INPUTS_DESCRIPTION),
      outputColIndex: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(OUTPUT_COL_DESCRIPTION),
      includeTrace: z
        .boolean()
        .optional()
        .default(false)
        .describe('Set true when the user wants the working shown: grouping rounds, essential prime implicants and Petrick steps. Leave false otherwise, as the trace is long.'),
    },
  },
  async (args) => handleToolCall(() => runMinimizeTruthTable(args))
);

// 2. minimize_formula_or_tree
server.registerTool(
  'minimize_formula_or_tree',
  {
    title: 'Minimize Formula or Decision Tree',
    description:
      'Minimizes a Boolean formula or decision tree/BDD with up to 32 variables ' +
      '(ROBDD + Minato-Morreale ISOP/IPOS, no 2^n expansion). The result is irredundant but ' +
      'not guaranteed to be the smallest possible; if an exact minimum matters and the function ' +
      'is small, use minimize_truth_table. ' +
      FORMULA_SYNTAX,
    inputSchema: {
      spec: z
        .string()
        .min(1)
        .describe('The function to minimize, written to match mode. ' + TREE_SYNTAX),
      mode: z
        .enum(['formula', 'tree'])
        .optional()
        .default('formula')
        .describe('Must be "tree" when spec is a ternary or node list; otherwise "formula".'),
      outputVar: z
        .string()
        .optional()
        .default('y')
        .describe('Name for the output in the result.'),
    },
  },
  async (args) => handleToolCall(() => runMinimizeFormulaOrTree(args))
);

// 3. check_equivalence
server.registerTool(
  'check_equivalence',
  {
    title: 'Check Boolean Equivalence',
    description:
      'Proves whether two formulas and/or decision trees (up to 32 combined variables) compute the ' +
      'same function. If not, returns an assignment where they disagree. Use it for any "are these ' +
      'equal / is this simplification correct?" question, including to check your own algebra. ' +
      'Variables are matched by exact, case-sensitive name. ' +
      FORMULA_SYNTAX,
    inputSchema: {
      specA: z
        .string()
        .min(1)
        .describe('First function, written to match modeA. ' + TREE_SYNTAX),
      modeA: z
        .enum(['formula', 'tree'])
        .optional()
        .default('formula')
        .describe('Must be "tree" when specA is a ternary or node list.'),
      specB: z
        .string()
        .min(1)
        .describe('Second function, written to match modeB.'),
      modeB: z
        .enum(['formula', 'tree'])
        .optional()
        .default('formula')
        .describe('Must be "tree" when specB is a ternary or node list.'),
    },
  },
  async (args) => handleToolCall(() => runCheckEquivalence(args))
);

// 4. export_hdl
server.registerTool(
  'export_hdl',
  {
    title: 'Export HDL / Code',
    description:
      'Minimizes a formula, decision tree or truth table and returns it as Verilog, VHDL, C or JS. ' +
      'Give spec for mode "formula"/"tree", or rows (and optionally headers) for mode "table". ' +
      FORMULA_SYNTAX,
    inputSchema: {
      spec: z
        .string()
        .optional()
        .describe('Required when mode is "formula" or "tree"; omit for "table". ' + TREE_SYNTAX),
      mode: z
        .enum(['formula', 'tree', 'table'])
        .optional()
        .default('formula')
        .describe('Kind of source. Must be set to "tree" or "table" for those inputs.'),
      headers: z
        .array(z.string())
        .optional()
        .describe('Only for mode "table". ' + HEADERS_DESCRIPTION),
      rows: z
        .array(z.array(cellValueSchema))
        .optional()
        .describe('Required when mode is "table". ' + ROWS_DESCRIPTION),
      numInputs: z.number().int().min(1).optional()
        .describe(NUM_INPUTS_DESCRIPTION),
      outputColIndex: z.number().int().min(1).optional()
        .describe(OUTPUT_COL_DESCRIPTION),
      outputVar: z.string().optional().default('y')
        .describe('Name of the output signal in the generated code.'),
      form: z.enum(['SOP', 'POS']).optional().default('SOP')
        .describe('"SOP" (sum of products, groups the 1s) or "POS" (product of sums, groups the 0s).'),
      target: z
        .enum(['verilog', 'vhdl', 'c', 'js'])
        .optional()
        .default('verilog')
        .describe('Output language.'),
      wrapModule: z
        .boolean()
        .optional()
        .default(false)
        .describe('Set true to wrap Verilog in a full module or VHDL in an entity/architecture.'),
      dialect: z
        .enum(['logical', 'bitwise'])
        .optional()
        .default('logical')
        .describe('For C/JS output: "logical" (&&, ||, !) or "bitwise" (&, |, ~).'),
    },
  },
  async (args) => handleToolCall(() => runExportHdl(args))
);

// 5. build_kmap
server.registerTool(
  'build_kmap',
  {
    title: 'Build Karnaugh Map',
    description:
      'Builds a Gray-code Karnaugh map with prime-implicant groups, including wrap-around groups, ' +
      'for a truth table with 2 to 4 inputs. Use when the user wants to see the map or the grouping; ' +
      'if they only need the minimized expression, use minimize_truth_table.',
    inputSchema: {
      headers: z
        .array(z.string())
        .optional()
        .describe(HEADERS_DESCRIPTION),
      rows: z.array(z.array(cellValueSchema)).min(1)
        .describe(ROWS_DESCRIPTION),
      numInputs: z.number().int().min(2).max(4).optional()
        .describe(NUM_INPUTS_DESCRIPTION),
      outputColIndex: z.number().int().min(2).optional()
        .describe(OUTPUT_COL_DESCRIPTION),
      form: z.enum(['SOP', 'POS']).optional().default('SOP')
        .describe('"SOP" (sum of products, groups the 1s) or "POS" (product of sums, groups the 0s).'),
    },
  },
  async (args) => handleToolCall(() => runBuildKmap(args))
);

const transport = new StdioServerTransport();
await server.connect(transport);