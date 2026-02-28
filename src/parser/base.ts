import type { ContextData } from '../schema/context.schema.js';

export abstract class BaseParser {
  abstract name: string;
  abstract filePatterns: string[];

  abstract parse(content: string): Partial<ContextData>;
}
