import type { Utility } from "../../types.js";

/** Every class the pages' groups list, keeping repeats so a test can check for duplicates. */
export const assignedClassNames = (utilities: Iterable<Utility>): string[] =>
  [...utilities].flatMap((page) => page.classes.flatMap((group) => Object.keys(group.rules)));

/** A page's rules for one class, from the one group that lists it; undefined if none does. */
export const classRules = (utility: Utility, name: string) =>
  utility.classes.find((group) => name in group.rules)?.rules[name];
