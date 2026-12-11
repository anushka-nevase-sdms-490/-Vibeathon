#!/usr/bin/env bash
# Saves every prompt typed to Claude into prompts/PROMPTS.md (needed for submission).
f="$CLAUDE_PROJECT_DIR/prompts/PROMPTS.md"
p=$(jq -r '.prompt // empty')
[ -z "$p" ] && exit 0
n=$(( $(grep -c "^### Prompt " "$f" 2>/dev/null) + 1 ))
printf '\n### Prompt %d — %s\n\n```text\n%s\n```\n' "$n" "$(date '+%H:%M')" "$p" >> "$f"
exit 0
