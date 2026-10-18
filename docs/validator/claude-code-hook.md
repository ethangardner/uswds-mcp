# Validate every file Claude Code writes

A `PostToolUse` hook runs `uswds-validate` on each `.html`, `.ts`, or `.js` file Claude Code writes
or edits. When the file has errors, the hook exits with code 2, which Claude Code shows to Claude
as feedback after the tool ran (see the
[hooks reference](https://code.claude.com/docs/en/hooks), "Exit codes"). Claude then fixes the
markup. Clean files, and files the validator doesn't handle, pass silently.

## 1. Build uswds-mcp

The CLI isn't published yet, so build it from a checkout:

```sh
git clone https://github.com/ethangardner/uswds-mcp.git ~/uswds-mcp
cd ~/uswds-mcp && npm ci && npm run build
```

## 2. Add the hook

In your project's `.claude/settings.json` (or `~/.claude/settings.json` for every project):

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "node ~/uswds-mcp/dist/cli/claude-hook.js"
          }
        ]
      }
    ]
  }
}
```

The hook reads the hook payload from stdin and validates `tool_input.file_path`. It needs nothing
but Node.

## 3. Check it

Ask Claude Code to write a file with a USWDS mistake, for example:

> Write alert.html with a USWDS info alert whose heading uses the class usa-alert\_\_header.

After the write, the transcript shows hook feedback like:

```text
Fix these USWDS markup errors. …
alert.html:3:20  error  "usa-alert__header" is not a USWDS class. Did you mean "usa-alert__heading"?  uswds/class-known
```

and Claude edits the file to use `usa-alert__heading`. To test the hook without Claude:

```sh
echo '{"tool_input":{"file_path":"alert.html"}}' | node ~/uswds-mcp/dist/cli/claude-hook.js; echo "exit $?"
```

## Behavior

| Hook exit | When                                            | Claude Code does                     |
| --------- | ----------------------------------------------- | ------------------------------------ |
| `0`       | No errors, or not an HTML/JS/TS file            | Continues                            |
| `2`       | Validation errors                               | Shows the report (stderr) to Claude  |
| `1`       | The validator couldn't run (unreadable file, …) | Shows a hook error to you; continues |

Warnings and info don't fail the hook; run `uswds-validate` yourself to see them. A JS/TS file
without Lit `html` templates passes, since there's no markup in it to check.
