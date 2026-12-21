import type { DependencyEdge } from "../analyzers/types.js";

export interface CycleComponent {
  members: string[];
}

export function findCycleComponents(
  paths: readonly string[],
  edges: readonly DependencyEdge[],
): CycleComponent[] {
  const adjacency = new Map<string, Set<string>>();
  for (const path of paths) adjacency.set(path, new Set());

  for (const edge of edges) {
    if (edge.resolution !== "internal" || edge.to === null) continue;
    const targets = adjacency.get(edge.from);
    if (targets === undefined || !adjacency.has(edge.to)) continue;
    targets.add(edge.to);
  }

  let nextIndex = 0;
  const index = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const components: string[][] = [];

  function strongConnect(node: string): void {
    index.set(node, nextIndex);
    lowlink.set(node, nextIndex);
    nextIndex += 1;
    stack.push(node);
    onStack.add(node);

    for (const target of adjacency.get(node) ?? []) {
      if (!index.has(target)) {
        strongConnect(target);
        lowlink.set(node, Math.min(lowlink.get(node)!, lowlink.get(target)!));
      } else if (onStack.has(target)) {
        lowlink.set(node, Math.min(lowlink.get(node)!, index.get(target)!));
      }
    }

    if (lowlink.get(node) === index.get(node)) {
      const component: string[] = [];
      let member: string;
      do {
        member = stack.pop()!;
        onStack.delete(member);
        component.push(member);
      } while (member !== node);

      const selfLoop =
        component.length === 1 && (adjacency.get(component[0]!)?.has(component[0]!) ?? false);
      if (component.length > 1 || selfLoop) {
        components.push(component.sort());
      }
    }
  }

  for (const path of [...paths].sort()) {
    if (!index.has(path)) strongConnect(path);
  }

  return components
    .sort((left, right) => left[0]!.localeCompare(right[0]!))
    .map((members) => ({ members }));
}
