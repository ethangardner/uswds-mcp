/**
 * Typed, deliberate breaks applied to golden renders. Each mutation returns the changed markup
 * and the 1-based line it changed, so a test can assert the matching rule fires there, or
 * `null` when the markup has nothing to mutate. Later rules add mutation types here.
 */
/** Every mutation takes `nth`: which matching site to break, 0-based. */
export type Mutation =
  | {
      nth?: number;
      type:
        | "misspellClass"
        /** Remove `usa-X` from an element that also has `usa-X--mod`. */
        | "removeBaseKeepModifier"
        /** Remove block class `usa-X` from an element; its `usa-X__e` descendants lose it. */
        | "dropBlockParent"
        /** Point an id-referencing attribute (`aria-controls`, `for`, …) at a missing id. */
        | "breakIdref"
        /** Give the second element with an id the first element's id. */
        | "duplicateId";
    }
  /** Rename the element carrying class `cls` (open and close tags) to `to`. */
  | { nth?: number; type: "swapElement"; cls: string; to: string }
  /** Unwrap the element carrying `cls`, keeping its children; `line` is that of `child`. */
  | { nth?: number; type: "dropParent"; cls: string; child: string }
  /** Remove attribute `attr` from the element carrying `cls`. */
  | { nth?: number; type: "removeAttribute"; cls: string; attr: string }
  /** Set (or add) `attr="value"` on the element carrying `cls`. */
  | { nth?: number; type: "setAttribute"; cls: string; attr: string; value: string }
  /** Add `role="…"` to the element carrying `cls`. */
  | { nth?: number; type: "addRole"; cls: string; role: string }
  /** Insert `markup` (e.g. a JS-generated `<input>`) on its own line just inside `cls`. */
  | { nth?: number; type: "addJsOnlyMarkup"; cls: string; markup: string };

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

interface FoundElement {
  name: string;
  /** Offsets of the open tag `<name …>` and the matching `</name>`, end-exclusive. */
  open: [number, number];
  close: [number, number] | null;
}

/** The `nth` element whose class attribute contains token `cls`, with its matching close tag. */
export function findElement(html: string, cls: string, nth = 0): FoundElement | null {
  const opens = [...html.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*>/g)].filter((m) =>
    new RegExp(`\\bclass="(?:[^"]*\\s)?${cls}(?:\\s[^"]*)?"`).test(m[0]),
  );
  const m = opens[nth];
  if (!m) return null;
  const name = m[1];
  const open: [number, number] = [m.index, m.index + m[0].length];
  const tags = new RegExp(`<(/?)${name}\\b[^>]*>`, "g");
  tags.lastIndex = open[1];
  let depth = 1;
  for (let t = tags.exec(html); t; t = tags.exec(html)) {
    depth += t[1] ? -1 : 1;
    if (depth === 0) return { name, open, close: [t.index, t.index + t[0].length] };
  }
  return { name, open, close: null };
}

const splice = (html: string, [start, end]: [number, number], text = "") =>
  html.slice(0, start) + text + html.slice(end);

/** Apply `mutation` to `html`. */
export function mutate(html: string, mutation: Mutation): Mutated | null {
  const tokens = usaClassTokens(html);
  switch (mutation.type) {
    case "breakIdref": {
      const refs = [
        ...html.matchAll(
          /\s(aria-(?:controls|describedby|labelledby)|for|headers|list)="([^"\s]+)[^"]*"/g,
        ),
      ];
      const ref = refs[mutation.nth ?? 0];
      if (!ref) return null;
      const at = ref.index + ref[0].indexOf('"') + 1;
      return {
        html: splice(html, [at, at + ref[2].length], `${ref[2]}-missing`),
        line: lineAt(html, ref.index + 1),
        description: `${ref[1]}="${ref[2]}" → "${ref[2]}-missing"`,
      };
    }
    case "duplicateId": {
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)];
      const [first, second] = [ids[mutation.nth ?? 0], ids[(mutation.nth ?? 0) + 1]];
      if (!first || !second) return null;
      const at = second.index + second[0].indexOf('"') + 1;
      return {
        html: splice(html, [at, at + second[1].length], first[1]),
        line: lineAt(html, second.index + 1),
        description: `id="${second[1]}" → id="${first[1]}"`,
      };
    }
    case "swapElement": {
      const el = findElement(html, mutation.cls, mutation.nth);
      if (!el) return null;
      // A void element (<input>) has no close tag; close the replacement right after it.
      const closed = el.close
        ? splice(html, el.close, `</${mutation.to}>`)
        : splice(html, [el.open[1], el.open[1]], `</${mutation.to}>`);
      return {
        html: splice(closed, [el.open[0] + 1, el.open[0] + 1 + el.name.length], mutation.to),
        line: lineAt(html, el.open[0]),
        description: `${mutation.cls}: <${el.name}> → <${mutation.to}>`,
      };
    }
    case "dropParent": {
      const el = findElement(html, mutation.cls, mutation.nth);
      if (!el?.close) return null;
      const unwrapped = splice(splice(html, el.close), el.open);
      const inside = unwrapped.slice(el.open[0], el.close[0] - (el.open[1] - el.open[0]));
      const child = findElement(inside, mutation.child);
      if (!child) return null;
      return {
        html: unwrapped,
        line: lineAt(unwrapped, el.open[0] + child.open[0]),
        description: `unwrap ${mutation.cls} around ${mutation.child}`,
      };
    }
    case "addJsOnlyMarkup": {
      const el = findElement(html, mutation.cls, mutation.nth);
      if (!el) return null;
      return {
        html: splice(html, [el.open[1], el.open[1]], `\n${mutation.markup}\n`),
        line: lineAt(html, el.open[1]) + 1,
        description: `insert ${mutation.markup} into ${mutation.cls}`,
      };
    }
    case "addRole":
      return mutate(html, {
        ...mutation,
        type: "setAttribute",
        attr: "role",
        value: mutation.role,
      });
    case "setAttribute": {
      const el = findElement(html, mutation.cls, mutation.nth);
      if (!el) return null;
      const tag = html.slice(...el.open);
      const existing = tag.match(new RegExp(`\\s${mutation.attr}(="[^"]*")?(?=[\\s/>])`));
      const text = ` ${mutation.attr}="${mutation.value}"`;
      const range: [number, number] = existing
        ? [el.open[0] + existing.index!, el.open[0] + existing.index! + existing[0].length]
        : [el.open[0] + 1 + el.name.length, el.open[0] + 1 + el.name.length];
      return {
        html: splice(html, range, text),
        line: lineAt(html, el.open[0]),
        description: `${mutation.cls}:${text.trim()}`,
      };
    }
    case "removeAttribute": {
      const el = findElement(html, mutation.cls, mutation.nth);
      if (!el) return null;
      const tag = html.slice(...el.open);
      const attr = tag.match(new RegExp(`\\s${mutation.attr}(="[^"]*")?(?=[\\s/>])`));
      if (!attr) return null;
      const at = el.open[0] + attr.index!;
      return {
        html: splice(html, [at, at + attr[0].length]),
        line: lineAt(html, el.open[0]),
        description: `remove ${mutation.attr} from ${mutation.cls}`,
      };
    }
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
