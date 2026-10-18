/**
 * Typed, deliberate breaks applied to golden renders. Each mutation returns the changed markup
 * and the 1-based line it changed, so a test can assert the matching rule fires there, or
 * `null` when the markup has nothing to mutate. Later rules add mutation types here.
 */
export type Mutation = {
  type: "misspellClass";
  /** Which `usa-*` class token, 0-based. */ nth?: number;
};

export interface Mutated {
  html: string;
  line: number;
  /** What was changed, for test names and failure messages. */
  description: string;
}

const lineAt = (html: string, offset: number) => html.slice(0, offset).split("\n").length;

/** Every `usa-*` token inside a class attribute, with its offset. */
export function usaClassTokens(html: string): Array<{ token: string; offset: number }> {
  const tokens: Array<{ token: string; offset: number }> = [];
  for (const attr of html.matchAll(/\bclass="([^"]*)"/g)) {
    const valueStart = attr.index + attr[0].indexOf('"') + 1;
    for (const t of attr[1].matchAll(/usa-[a-z0-9_-]+/g)) {
      tokens.push({ token: t[0], offset: valueStart + t.index });
    }
  }
  return tokens;
}

/** Apply `mutation` to `html`. */
export function mutate(html: string, mutation: Mutation): Mutated | null {
  switch (mutation.type) {
    case "misspellClass": {
      const target = usaClassTokens(html)[mutation.nth ?? 0];
      if (!target) return null;
      // Doubling the last letter keeps the class plausible, as agent typos are.
      const typo = target.token + target.token.at(-1);
      return {
        html: html.slice(0, target.offset) + typo + html.slice(target.offset + target.token.length),
        line: lineAt(html, target.offset),
        description: `${target.token} → ${typo}`,
      };
    }
  }
}
