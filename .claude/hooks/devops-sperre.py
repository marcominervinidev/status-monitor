#!/usr/bin/env python3
"""PreToolUse hook for Bash: blocks shell commands that would write one of the
DevOps files only Marco may write (see CLAUDE.md). The permission rules in
settings.json cover the Edit and Write tools; this covers the shell.

Reads the hook input as JSON on stdin. Exit 2 blocks the call and shows stderr
to the agent. Any other problem exits 0: a broken hook must never block work.
Paths under lernen/ are allowed, the trainer writes its examples there.
"""
import json
import re
import sys

PROTECTED = re.compile(
    r"""(?<![\w./-])(?!lernen/)(?:\./)?(?:
        (?:services|web|tests)/[\w./-]*(?:Dockerfile[\w.-]*|\.dockerignore)
      | web/nginx\.conf
      | (?:docker-)?compose[\w.-]*\.ya?ml
      | \.env\.example
      | Makefile
      | lefthook\.yml
      | \.gitleaks\.toml
      | \.github/[\w./-]+
      | deploy/[\w./-]+
    )""",
    re.VERBOSE,
)
# things that create or change a file
WRITES = re.compile(
    r"""(?:>>?|\btee\b|\bsed\s+(?:-[a-zA-Z]*i|--in-place)|\bcp\b|\bmv\b|\btouch\b
        |\binstall\b|\bdd\b|\btruncate\b|\bpatch\b|\bgit\s+(?:apply|checkout|restore)\b
        |\bperl\s+-[a-zA-Z]*i|\bpython3?\s+-c\b|\bnode\s+-e\b)""",
    re.VERBOSE,
)


def main() -> int:
    try:
        data = json.load(sys.stdin)
        command = data.get("tool_input", {}).get("command", "")
    except Exception:
        return 0
    if not isinstance(command, str) or not command:
        return 0
    hit = PROTECTED.search(command)
    if hit and WRITES.search(command):
        sys.stderr.write(
            "Blocked: this command would write '" + hit.group(0).strip() + "', a DevOps file "
            "that only Marco writes (CLAUDE.md, 'Die eine harte Regel'). Do not retry it "
            "another way. Tell Marco what you needed; reading, building and running these "
            "files is allowed.\n"
        )
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
