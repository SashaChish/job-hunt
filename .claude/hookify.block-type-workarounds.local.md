---
name: block-type-workarounds
enabled: true
event: file
action: block
conditions:
  - field: content
    operator: regex_match
    pattern: \bas\s+never\s+as\b|\bas\s+unknown\s+as\b
  - field: file_path
    operator: regex_match
    pattern: \.(ts|tsx|astro|mjs|cjs|js|jsx)$
---

🛑 **Type assertion workaround detected!**

Using patterns like `as never as Type` or `as unknown as Type` to bypass type checking is forbidden.

**Instead:**
- Fix the underlying type issue
- Use proper type guards
- Restructure the code to be type-safe

**Never use:**
- `as never as SomeType`
- `as unknown as SomeType`
