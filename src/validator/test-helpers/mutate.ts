/**
 * Typed, deliberate breaks applied to golden renders. Each mutation returns the changed markup
 * and the 1-based line it changed, so a test can assert the matching rule fires there, or
 * `null` when the markup has nothing to mutate. Later rules add mutation types here.
 */
/** Every mutation takes `nth`: which matching site to break, 0-based. */
export type Mutation = {
  nth?: number;
  type:
    | "misspellClass"
    /** Remove `usa-X` from an element that also has `usa-X--mod`. */
    | "removeBaseKeepModifier"
    /** Remove block class `usa-X` from an element; its `usa-X__e` descendants lose their block. */
    | "dropBlockParent";
};

export interface Mutated {
  html: string;
  line: number;
  /** What was changed, for test names and failure messages. */
  description: string;
}

const lineAt = (html: string, offset: number) => html.slice(0, offset).split("\n").length;

/** Every `usa-*` token inside a class attribute, with its offset. */
export function usaClassTokens(
  html: string,
): Array<{ token: string; offset: number; attr: number }> {
  const tokens: Array<{ token: string; offset: number; attr: number }> = [];
  for (const attr of html.matchAll(/\bclass="([^"]*)"/g)) {
    const valueStart = attr.index + attr[0].indexOf('"') + 1;
    for (const t of attr[1].matchAll(/(?<=^|\s)usa-[a-z0-9_-]+(?=\s|$)/g)) {
      tokens.push({ token: t[0], offset: valueStart + t.index, attr: attr.index });
    }
  }
  return tokens;
}

/** Remove the `usa-*` token at `offset` (and one adjacent space) from `html`. */
function removeToken(html: string, { token, offset }: { token: string; offset: number }): string {
  const end = offset + token.length;
  return html[end] === " "
    ? html.slice(0, offset) + html.slice(end + 1)
    : html[offset - 1] === " "
      ? html.slice(0, offset - 1) + html.slice(end)
      : html.slice(0, offset) + html.slice(end);
}

/** Tokens that share a class attribute with `t`, i.e. sit on the same element. */
const siblings = (tokens: ReturnType<typeof usaClassTokens>, t: { attr: number }) =>
  tokens.filter((o) => o.attr === t.attr);

/** Apply `mutation` to `html`. */
export function mutate(html: string, mutation: Mutation): Mutated | null {
  const tokens = usaClassTokens(html);
  switch (mutation.type) {
    case "removeBaseKeepModifier": {
      const target = tokens.filter((t) => {
        const [base, mod] = t.token.split(/--(.*)/s);
        return mod && siblings(tokens, t).some((o) => o.token === base);
      })[mutation.nth ?? 0];
      if (!target) return null;
      const base = siblings(tokens, target).find((o) => o.token === target.token.split("--")[0])!;
      return {
        html: removeToken(html, base),
        line: lineAt(html, target.offset),
        description: `drop ${base.token}, keep ${target.token}`,
      };
    }
    case "dropBlockParent": {
      // A block class whose next element class appears later, i.e. inside it in a golden render.
      const target = tokens.filter(
        (t) =>
          !/__|--/.test(t.token) &&
          tokens.some((o) => o.offset > t.offset && o.token.startsWith(`${t.token}__`)),
      )[mutation.nth ?? 0];
      if (!target) return null;
      const child = tokens.find(
        (o) => o.offset > target.offset && o.token.startsWith(`${target.token}__`),
      )!;
      const mutated = removeToken(html, target);
      return {
        html: mutated,
        line: lineAt(html, child.offset),
        description: `drop ${target.token} above ${child.token}`,
      };
    }
    case "misspellClass": {
      const target = tokens[mutation.nth ?? 0];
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
