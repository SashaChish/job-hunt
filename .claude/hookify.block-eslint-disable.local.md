---
name: block-eslint-disable
enabled: true
event: file
action: block
conditions:
  - field: content
    operator: regex_match
    pattern: (eslint|oxlint|stylelint)-disable
  - field: file_path
    operator: regex_match
    pattern: \.(ts|tsx|astro|mjs|cjs|js|jsx|css)$
---

🛑 **Lint rule disabled in code!**

You are NOT permitted to disable a lint rule in code. Lint rules exist for a reason - to maintain code quality and consistency. This project runs oxlint and stylelint; the rule is the same for them.

**Instead:**
- Fix the underlying issue causing the lint error
- Refactor the code to comply with the rule
- Ask the user for permission if you believe the rule should be modified

**Never use:**
- `// eslint-disable-next-line`
- `/* eslint-disable */`
- `// oxlint-disable-next-line`
- `/* stylelint-disable */`
