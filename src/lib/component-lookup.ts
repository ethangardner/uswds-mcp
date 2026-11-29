import type { Component } from "../types.js";
import { findByName } from "./name-lookup.js";

function namesFor(component: Component): string[] {
  const pkg = component.package;
  return [component.slug, pkg, pkg.replace(/^usa-/, "")].filter(Boolean);
}

/**
 * Find a component by any name an agent is likely to use for it, ignoring case: its slug
 * (`accordion`), its package name (`usa-accordion`), or the package name without `usa-` — which
 * also covers a component whose package name doesn't match its slug (`usa-sidenav` for
 * `side-navigation`).
 *
 * @param components - The store's components, keyed by slug.
 * @param name - The name the caller passed.
 * @returns The component, or undefined when no component answers to the name.
 */
export function findComponent(
  components: Map<string, Component>,
  name: string,
): Component | undefined {
  return findByName(components, name, namesFor);
}
