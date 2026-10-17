# Using chrome-devtools MCP with Windows Chrome from WSL2

## Problem

`chrome-devtools-mcp` fails to connect when run inside WSL2, e.g.:

```
Could not connect to Chrome. Check if Chrome is running.
Cause: Could not find DevToolsActivePort for chrome-beta at /home/.../DevToolsActivePort
```

## Root cause

Per the maintainers ([chrome-devtools-mcp#131](https://github.com/ChromeDevTools/chrome-devtools-mcp/issues/131)),
WSL drops file descriptors 3 & 4 when launching a subprocess. This is a bug in the WSL
interop layer itself ([microsoft/WSL#14201](https://github.com/microsoft/WSL/issues/14201)),
not something `chrome-devtools-mcp` can work around. As a result, the MCP server can
never reliably _launch_ a Windows Chrome process from inside WSL — `--executable-path`
pointed at `/mnt/c/.../chrome.exe` will not work.

The only reliable setup: start Chrome yourself (with a remote debugging port open) and
have the MCP server connect to it as an already-running instance via `--browserUrl`,
over a network path WSL can actually reach.

## Solution: WSL2 mirrored networking + Windows Chrome debug port

Requires Windows 11 and WSL >= 2.0.0 (check with `wsl.exe --version`).

### 1. Enable mirrored networking

Create `C:\Users\<you>\.wslconfig`:

```ini
[wsl2]
networkingMode=mirrored
```

Then from PowerShell:

```powershell
wsl --shutdown
```

Reopen your WSL terminal. Mirrored networking shares `localhost` between Windows and
WSL, so no host-IP lookup or firewall changes are needed.

### 2. Launch Chrome on Windows with a debug port

Run this every time you want to use the MCP tools (it connects to an already-running
instance, it does not launch Chrome itself):

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:TEMP\chrome-mcp" --no-first-run --no-default-browser-check
```

A dedicated `--user-data-dir` keeps this debug profile separate from your everyday
Chrome profile.

### 3. Verify from WSL

```bash
curl http://localhost:9222/json/version
```

Should return JSON with a `Browser` field (e.g. `"Browser": "Chrome/150.0.7871.128"`).

### 4. Configure the MCP server

In `~/.claude.json` (or wherever the `chrome-devtools` MCP server is configured), set:

```json
"chrome-devtools": {
  "type": "stdio",
  "command": "npx",
  "args": [
    "chrome-devtools-mcp@latest",
    "--browserUrl=http://localhost:9222"
  ],
  "env": {}
}
```

### 5. Restart Claude Code

Fully exit and restart so the MCP config reloads.

## Notes

- If mirrored networking isn't available (Windows 10, or older WSL), the fallback is
  to bind Chrome to the WSL-facing interface IP instead of `localhost`
  (`--remote-debugging-address=<host-ip-as-seen-from-wsl>`, found via
  `ip route show | grep default` in WSL) and use that IP in `--browserUrl`. Avoid
  binding to `0.0.0.0`, which exposes the debug port to your whole network.
- Chrome must be started manually with step 2 before each session — it is not
  auto-launched.
