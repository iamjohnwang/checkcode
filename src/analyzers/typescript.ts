import { dirname, extname, isAbsolute, relative } from "node:path";
import * as ts from "typescript";
import type {
  AnalysisIssue,
  Analyzer,
  AnalyzerContext,
  DependencyEdge,
  DependencyKind,
  FileAnalysis,
  FunctionKind,
  FunctionRecord,
  SourceInput,
} from "./types.js";

export const TYPESCRIPT_ANALYZER_ID = "typescript";
export const TYPESCRIPT_ANALYZER_VERSION = "0.1.0";

const LANGUAGE_BY_EXTENSION = new Map<string, string>([
  [".ts", "typescript"],
  [".tsx", "typescript"],
  [".mts", "typescript"],
  [".cts", "typescript"],
  [".js", "javascript"],
  [".jsx", "javascript"],
  [".mjs", "javascript"],
  [".cjs", "javascript"],
]);

const DEFAULT_COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.Latest,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  allowJs: true,
  noEmit: true,
};

function normalizePath(path: string): string {
  return path.split("\\").join("/");
}

function isFunctionLikeNode(node: ts.Node): node is ts.FunctionLikeDeclaration {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  );
}

function functionKind(node: ts.FunctionLikeDeclaration): FunctionKind {
  if (ts.isFunctionDeclaration(node)) return "function-declaration";
  if (ts.isFunctionExpression(node)) return "function-expression";
  if (ts.isArrowFunction(node)) return "arrow-function";
  if (ts.isConstructorDeclaration(node)) return "constructor";
  if (ts.isGetAccessorDeclaration(node)) return "getter";
  if (ts.isSetAccessorDeclaration(node)) return "setter";
  return "method";
}

function propertyName(name: ts.PropertyName | undefined): string {
  if (name === undefined) return "<anonymous>";
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) return name.text;
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return "<computed>";
}

function assignedName(node: ts.Node): string | null {
  const parent = node.parent;
  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent)) {
    return propertyName(parent.name);
  }
  if (
    ts.isBinaryExpression(parent) &&
    parent.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isIdentifier(parent.left)
  ) {
    return parent.left.text;
  }
  if (ts.isExportAssignment(parent)) return "default";
  return null;
}

function functionName(node: ts.FunctionLikeDeclaration): string {
  if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) {
    if (node.name !== undefined) return node.name.text;
    return assignedName(node) ?? (ts.isFunctionDeclaration(node) ? "default" : "<anonymous>");
  }
  if (ts.isArrowFunction(node)) return assignedName(node) ?? "<anonymous>";
  if (ts.isConstructorDeclaration(node)) return "constructor";
  return propertyName(node.name);
}

function countPhysicalLines(text: string): number {
  if (text.length === 0) return 0;
  const lines = text.split(/\r\n|\r|\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  return lines.length;
}

function decide(node: ts.Node): boolean {
  return (
    ts.isIfStatement(node) ||
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isWhileStatement(node) ||
    ts.isDoStatement(node) ||
    ts.isCaseClause(node) ||
    ts.isCatchClause(node) ||
    ts.isConditionalExpression(node) ||
    (ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken))
  );
}

function computeComplexity(root: ts.FunctionLikeDeclaration): number {
  let complexity = 1;

  function visit(node: ts.Node, isRoot: boolean): void {
    if (!isRoot && isFunctionLikeNode(node)) return;
    if (decide(node)) complexity += 1;
    ts.forEachChild(node, (child) => visit(child, false));
  }

  visit(root, true);
  return complexity;
}

function collectFunctions(sourceFile: ts.SourceFile): FunctionRecord[] {
  const records: FunctionRecord[] = [];

  function visit(node: ts.Node, containers: readonly string[]): void {
    if (isFunctionLikeNode(node)) {
      if (node.body === undefined) return;
      const name = functionName(node);
      const qualifiedName = [...containers, name].join(".");
      const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      const end = sourceFile.getLineAndCharacterOfPosition(
        Math.max(node.getStart(sourceFile), node.getEnd() - 1),
      );
      records.push({
        identifier: qualifiedName,
        name,
        qualifiedName,
        kind: functionKind(node),
        startLine: start.line + 1,
        endLine: end.line + 1,
        physicalLoc: end.line - start.line + 1,
        cyclomaticComplexity: computeComplexity(node),
      });
      ts.forEachChild(node, (child) => visit(child, [...containers, name]));
      return;
    }

    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      const className = node.name?.text ?? "<anonymous-class>";
      ts.forEachChild(node, (child) => visit(child, [...containers, className]));
      return;
    }

    ts.forEachChild(node, (child) => visit(child, containers));
  }

  ts.forEachChild(sourceFile, (node) => visit(node, []));

  const seen = new Map<string, number>();
  for (const record of records) {
    const count = (seen.get(record.qualifiedName) ?? 0) + 1;
    seen.set(record.qualifiedName, count);
    if (count > 1) {
      record.identifier = `${record.qualifiedName}#${count}`;
    }
  }

  return records;
}

function parseDiagnostics(sourceFile: ts.SourceFile): readonly ts.Diagnostic[] {
  return (
    sourceFile as ts.SourceFile & { parseDiagnostics?: readonly ts.Diagnostic[] }
  ).parseDiagnostics ?? [];
}

function stringValue(node: ts.Node | undefined): string | null {
  if (node !== undefined && ts.isStringLiteralLike(node)) return node.text;
  return null;
}

interface ResolutionResult {
  to: string | null;
  resolution: "internal" | "external" | "unresolved";
}

function resolveSpecifier(
  specifier: string,
  containingFile: string,
  root: string,
  options: ts.CompilerOptions,
): ResolutionResult {
  const resolved = ts.resolveModuleName(specifier, containingFile, options, ts.sys)
    .resolvedModule;
  if (resolved === undefined) {
    const relativeSpecifier = specifier.startsWith(".") || specifier.startsWith("/");
    return { to: null, resolution: relativeSpecifier ? "unresolved" : "external" };
  }

  const resolvedFileName = normalizePath(resolved.resolvedFileName);
  const relativeToRoot = normalizePath(relative(root, resolved.resolvedFileName));
  const insideRoot =
    relativeToRoot.length > 0 &&
    relativeToRoot !== ".." &&
    !relativeToRoot.startsWith("../") &&
    !isAbsolute(relativeToRoot);

  if (!insideRoot || resolvedFileName.includes("/node_modules/")) {
    return { to: null, resolution: "external" };
  }

  return { to: relativeToRoot, resolution: "internal" };
}

function collectEdges(
  sourceFile: ts.SourceFile,
  input: SourceInput,
  context: AnalyzerContext,
  options: ts.CompilerOptions,
  issues: AnalysisIssue[],
): DependencyEdge[] {
  const edges: DependencyEdge[] = [];

  function add(kind: DependencyKind, specifier: string): void {
    const resolution = resolveSpecifier(
      specifier,
      input.absolutePath,
      context.root,
      options,
    );
    edges.push({
      from: input.relativePath,
      to: resolution.to,
      specifier,
      kind,
      resolution: resolution.resolution,
    });
    if (resolution.resolution === "unresolved") {
      issues.push({
        code: "unresolved-import",
        path: input.relativePath,
        message: `Cannot resolve '${specifier}'`,
      });
    }
  }

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node)) {
      const specifier = stringValue(node.moduleSpecifier);
      if (specifier !== null) add("import", specifier);
    } else if (ts.isExportDeclaration(node)) {
      const specifier = stringValue(node.moduleSpecifier);
      if (specifier !== null) add("export", specifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      const specifier = stringValue(node.moduleReference.expression);
      if (specifier !== null) add("require", specifier);
    } else if (ts.isCallExpression(node)) {
      const specifier = stringValue(node.arguments[0]);
      if (specifier !== null) {
        if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
          add("require", specifier);
        } else if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          add("dynamic-import", specifier);
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  ts.forEachChild(sourceFile, visit);
  return edges;
}

function compilerOptionsProvider(): (filePath: string) => ts.CompilerOptions {
  const cache = new Map<string, ts.CompilerOptions>();

  return (filePath: string): ts.CompilerOptions => {
    const configPath = ts.findConfigFile(
      dirname(filePath),
      ts.sys.fileExists,
      "tsconfig.json",
    );
    if (configPath === undefined) return DEFAULT_COMPILER_OPTIONS;

    const cached = cache.get(configPath);
    if (cached !== undefined) return cached;

    const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
    let options = DEFAULT_COMPILER_OPTIONS;
    if (configFile.error === undefined) {
      const parsed = ts.parseJsonConfigFileContent(
        configFile.config,
        ts.sys,
        dirname(configPath),
      );
      options = { ...parsed.options, allowJs: true, noEmit: true };
    }
    cache.set(configPath, options);
    return options;
  };
}

export function createTypescriptAnalyzer(): Analyzer {
  const optionsFor = compilerOptionsProvider();
  const languageFor = (path: string): string | null =>
    LANGUAGE_BY_EXTENSION.get(extname(path).toLowerCase()) ?? null;

  return {
    id: TYPESCRIPT_ANALYZER_ID,
    version: TYPESCRIPT_ANALYZER_VERSION,
    languages: ["typescript", "javascript"],
    extensions: [...LANGUAGE_BY_EXTENSION.keys()],
    coverageNote:
      "TypeScript compiler API: physical LOC, functions, cyclomatic complexity and static internal imports.",
    supports(path: string): boolean {
      return LANGUAGE_BY_EXTENSION.has(extname(path).toLowerCase());
    },
    languageFor,
    analyze(input: SourceInput, context: AnalyzerContext): FileAnalysis {
      const sourceFile = ts.createSourceFile(
        input.relativePath,
        input.text,
        ts.ScriptTarget.Latest,
        true,
      );
      const issues: AnalysisIssue[] = parseDiagnostics(sourceFile).map(
        (diagnostic) => ({
          code: "parse-error",
          path: input.relativePath,
          message: ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        }),
      );

      return {
        file: {
          path: input.relativePath,
          language: languageFor(input.relativePath) ?? "typescript",
          physicalLoc: countPhysicalLines(input.text),
          functions: collectFunctions(sourceFile),
        },
        edges: collectEdges(sourceFile, input, context, optionsFor(input.absolutePath), issues),
        issues,
      };
    },
  };
}

export const typescriptAnalyzer = createTypescriptAnalyzer();
