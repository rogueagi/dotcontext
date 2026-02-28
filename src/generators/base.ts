import type { ContextData } from '../schema/context.schema.js';

export interface GeneratorOutput {
  path: string;
  content: string;
  overwrite: boolean;
}

export abstract class BaseGenerator {
  abstract name: string;
  abstract description: string;
  abstract outputPaths: string[];

  abstract generate(context: ContextData): GeneratorOutput[];
}
