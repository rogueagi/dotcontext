import { z } from 'zod';

// Project schema
export const keyFileSchema = z.object({
  path: z.string(),
  purpose: z.string(),
});

export const stackSchema = z.object({
  language: z.string().optional(),
  runtime: z.string().optional(),
  framework: z.string().optional(),
  database: z.string().optional(),
  styling: z.string().optional(),
  testing: z.string().optional(),
  deployment: z.string().optional(),
  package_manager: z.string().optional(),
}).passthrough();

export const projectSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  version: z.string().optional(),
  stack: stackSchema.optional(),
  structure: z.record(z.string()).optional(),
  key_files: z.array(keyFileSchema).optional(),
});

// Conventions schema
export const codeStyleRuleSchema = z.object({
  rule: z.string(),
  examples: z.object({
    good: z.string().optional(),
    bad: z.string().optional(),
  }).optional(),
});

export const forbiddenPatternSchema = z.object({
  pattern: z.string(),
  use_instead: z.string(),
});

export const conventionsSchema = z.object({
  code_style: z.array(codeStyleRuleSchema).optional(),
  naming: z.record(z.string()).optional(),
  patterns: z.record(z.string()).optional(),
  forbidden: z.array(forbiddenPatternSchema).optional(),
});

// Architecture schema
export const decisionSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string().optional(),
  status: z.string().optional(),
  context: z.string().optional(),
  decision: z.string(),
  consequences: z.string().optional(),
});

export const boundarySchema = z.object({
  name: z.string(),
  description: z.string(),
});

export const architectureSchema = z.object({
  overview: z.string().optional(),
  decisions: z.array(decisionSchema).optional(),
  boundaries: z.array(boundarySchema).optional(),
});

// Learnings schema
export const learningSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string().optional(),
  description: z.string(),
  tags: z.array(z.string()).optional(),
});

export const learningsSchema = z.object({
  learnings: z.array(learningSchema).optional(),
});

// Workflows schema
export const workflowSchema = z.object({
  name: z.string(),
  steps: z.array(z.string()),
});

export const workflowsSchema = z.object({
  workflows: z.array(workflowSchema).optional(),
  commands: z.record(z.string()).optional(),
});

// Glossary schema
export const glossaryTermSchema = z.object({
  term: z.string(),
  definition: z.string(),
  aliases: z.array(z.string()).optional(),
});

export const glossarySchema = z.object({
  terms: z.array(glossaryTermSchema).optional(),
});

// Top-level context schema
export const contextSchema = z.object({
  project: projectSchema,
  conventions: conventionsSchema.optional(),
  architecture: architectureSchema.optional(),
  learnings: learningsSchema.optional(),
  workflows: workflowsSchema.optional(),
  glossary: glossarySchema.optional(),
  overrides: z.record(z.unknown()).optional(),
});

// Derive types from schemas
export type KeyFile = z.infer<typeof keyFileSchema>;
export type Stack = z.infer<typeof stackSchema>;
export type ProjectConfig = z.infer<typeof projectSchema>;
export type CodeStyleRule = z.infer<typeof codeStyleRuleSchema>;
export type ForbiddenPattern = z.infer<typeof forbiddenPatternSchema>;
export type ConventionsConfig = z.infer<typeof conventionsSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type Boundary = z.infer<typeof boundarySchema>;
export type ArchitectureConfig = z.infer<typeof architectureSchema>;
export type Learning = z.infer<typeof learningSchema>;
export type LearningsConfig = z.infer<typeof learningsSchema>;
export type Workflow = z.infer<typeof workflowSchema>;
export type WorkflowsConfig = z.infer<typeof workflowsSchema>;
export type GlossaryTerm = z.infer<typeof glossaryTermSchema>;
export type GlossaryConfig = z.infer<typeof glossarySchema>;
export type ContextData = z.infer<typeof contextSchema>;
