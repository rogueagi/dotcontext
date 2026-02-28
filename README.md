# dotcontext

[![npm version](https://img.shields.io/npm/v/dotcontext)](https://www.npmjs.com/package/dotcontext)
[![CI](https://github.com/rogueagi/dotcontext/actions/workflows/ci.yml/badge.svg)](https://github.com/rogueagi/dotcontext/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**One context. Every AI tool.**

Define your project context once in `.context/` and compile it to configuration files for every AI coding tool you use.

## The Problem

AI coding tools are everywhere -- Claude Code, Cursor, GitHub Copilot, OpenAI Codex, Windsurf, Aider -- but each one reads a different config file in a different format. You end up maintaining `.cursorrules`, `CLAUDE.md`, `.github/copilot-instructions.md`, `AGENTS.md`, `.windsurfrules`, and `.aider.conf.yml` all separately, all drifting out of sync.

**dotcontext** fixes this. Write your project context once, compile everywhere.

## Quick Start

```bash
# Initialize .context/ in your project
npx dotcontext init

# Edit your context files in .context/
# project.yaml, conventions.yaml, architecture.yaml, etc.

# Compile to all tool-specific files
npx dotcontext compile
```

That's it. One source of truth, every tool stays in sync.

## Supported Tools

| Tool | Output File | Status |
|------|-------------|--------|
| Claude Code | `CLAUDE.md` | Supported |
| Cursor | `.cursorrules` | Supported |
| GitHub Copilot | `.github/copilot-instructions.md` | Supported |
| OpenAI Codex | `AGENTS.md` | Supported |
| Windsurf | `.windsurfrules` | Supported |
| Aider | `.aider.conf.yml` | Supported |
| Generic | `.ai-context.md` | Supported |

## The `.context/` Format

```
.context/
  project.yaml        # Project name, stack, structure, key files
  conventions.yaml     # Code style, naming, patterns, forbidden patterns
  architecture.yaml    # Overview, decisions (ADRs), boundaries
  learnings.yaml       # Team learnings and discoveries
  workflows.yaml       # Common workflows and commands
  glossary.yaml        # Domain-specific terminology
```

All files use YAML and are validated against strict schemas. Write what matters about your project, skip the rest -- every field is optional except the project name.

## Commands

```bash
dotcontext init              # Interactive project setup
dotcontext init --scan       # Setup with codebase auto-detection
dotcontext compile           # Compile .context/ to tool configs
dotcontext compile --tools cursor,claude  # Compile for specific tools
dotcontext validate          # Validate .context/ files against schema
dotcontext sync              # Watch mode -- recompile on changes
dotcontext diff              # Dry-run -- show what would change
dotcontext scan              # Scan codebase and suggest additions
dotcontext migrate           # Import existing rule files into .context/
dotcontext add learning      # Add a learning interactively
dotcontext add decision      # Add an architecture decision
```

## Migration

Already have `.cursorrules` or `CLAUDE.md`? Import them:

```bash
dotcontext migrate
```

This parses your existing rule files and populates `.context/` so you don't lose any configuration.

## Example

After `dotcontext init` and editing your context files:

```yaml
# .context/project.yaml
name: my-api
description: REST API for the widget platform
stack:
  language: TypeScript
  runtime: Node.js
  framework: Express
  database: PostgreSQL
  testing: Vitest
```

```yaml
# .context/conventions.yaml
code_style:
  - rule: Use functional components and hooks
  - rule: Prefer named exports over default exports
naming:
  files: kebab-case
  functions: camelCase
  types: PascalCase
forbidden:
  - pattern: var
    use_instead: const or let
```

Running `dotcontext compile` generates properly formatted config files for every tool in your project.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on how to contribute, write generators, and write parsers.

## License

[MIT](LICENSE)
