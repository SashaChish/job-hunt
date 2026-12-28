---
name: warn-eslint-config
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: \.eslintrc|eslint\.config|\.oxlintrc|\.stylelintrc
---

⚠️ **Lint configuration file modification detected!**

You are modifying a lint configuration file (.eslintrc, eslint.config, .oxlintrc or .stylelintrc). This requires explicit user permission. This project runs oxlint and stylelint.

**Before proceeding:**
- Explain why the change is needed
- Get user approval
- Document the change reason

**Do NOT:**
- Modify rules to silence errors
- Disable rules without permission
- Add exceptions without discussion
