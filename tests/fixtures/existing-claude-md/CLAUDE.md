# MyProject

A web application for managing tasks.

## Tech Stack
- **Language**: TypeScript
- **Framework**: Next.js 14
- **Database**: PostgreSQL via Prisma

## Key Files
- `prisma/schema.prisma` — Database schema
- `src/middleware.ts` — Route protection

## Conventions

### Code Style
- ALWAYS: Use early returns
- ALWAYS: Prefer named exports

### Naming Conventions
- **files**: kebab-case
- **components**: PascalCase

### Forbidden Patterns
- NEVER use console.log — use logger instead
- NEVER use any — use unknown instead

## Common Commands
- `npm run dev` — dev
- `npm test` — test

## Glossary
- **Tenant**: An organization in the multi-tenant system
