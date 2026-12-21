import { extname } from "node:path";
import type { Analyzer, AnalyzerClassification } from "./types.js";

export function inferLanguage(path: string): string | null {
  const extension = extname(path).toLowerCase();
  return extension.length > 1 ? extension.slice(1) : null;
}

export class AnalyzerRegistry {
  readonly #adapters: Analyzer[] = [];

  register(analyzer: Analyzer): void {
    if (this.#adapters.some((existing) => existing.id === analyzer.id)) {
      throw new Error(`Analyzer '${analyzer.id}' is already registered`);
    }
    this.#adapters.push(analyzer);
  }

  list(): readonly Analyzer[] {
    return [...this.#adapters];
  }

  getForPath(path: string): Analyzer | undefined {
    return this.#adapters.find((analyzer) => analyzer.supports(path));
  }

  classify(path: string): AnalyzerClassification {
    const analyzer = this.getForPath(path) ?? null;
    const language = analyzer?.languageFor(path) ?? inferLanguage(path);
    return { language, analyzer, supported: analyzer !== null };
  }
}
