# Metric definitions

These definitions apply to the TypeScript/JavaScript adapter in v0.1 and are pinned by fixtures in `tests/analyzers/typescript.test.ts`.

## File physical LOC

Physical lines in the source text, including blank and comment lines. A trailing newline does not add a line; an empty file has 0 lines. See `countPhysicalLines` and the physical LOC test.

## Function physical LOC

The inclusive source span from the function node's first character to its last character, including blank and comment lines. Nested functions may overlap their parent. Only functions with a body are measured; overload signatures, abstract methods, and ambient declarations are skipped. Covered kinds: function declarations, function expressions, arrow functions, methods, constructors, getters, and setters. See `collectFunctions`.

Qualified names are built from enclosing classes and functions, for example `Box.method` or `outer.inner`. Anonymous functions use their assigned variable or property name, otherwise `<anonymous>`. Duplicate qualified names receive a `#2`, `#3` suffix in source order.

## Cyclomatic complexity

Complexity is 1 plus these decision points:

- `if` statements (including each `else if`)
- `for`, `for-in`, `for-of`, `while`, and `do-while` loops
- `case` clauses, excluding `default`
- `catch` clauses
- conditional expressions (`? :`)
- `&&`, `||`, and `??` binary operators

A nested function's decision points are not counted in its parent; each function is measured separately. See `computeComplexity`.

## Dependency edges

Static `import` and `export ... from` declarations, literal `require()` calls (including `import x = require()`), and `import()` calls with a string literal produce edges. Dynamic specifiers are not resolved.

Resolution uses `ts.resolveModuleName` with the nearest `tsconfig.json` when one exists, otherwise NodeNext defaults. Edges are classified as:

- `internal`: resolved to a file inside the analyzed root and outside `node_modules`
- `external`: a bare specifier that does not resolve, or a path inside `node_modules`
- `unresolved`: a relative or absolute specifier that does not resolve

Unresolved relative imports are also reported as issues. See the import resolution test.

## Dependency cycles

Cycles are strongly connected components of resolved internal edges, including self-loops. The report lists component members, not every distinct cycle. See `tests/core/cycles.test.ts`.

## Limitations

- Unsupported languages are reported as uncovered, never as zero metrics.
- Parse failures are reported as issues and make the report incomplete; metrics for that file may be partial.
- Renamed files appear as an add and a remove in diffs.
- Only static, literal module specifiers contribute edges.
- Metric definitions are versioned with the analyzer; changing them requires an analyzer version bump.
