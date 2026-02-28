import Handlebars from 'handlebars';

/**
 * Register custom Handlebars helpers.
 */
function registerHelpers(): void {
  // Equality check: {{#if (eq a b)}}
  Handlebars.registerHelper('eq', function (a: unknown, b: unknown) {
    return a === b;
  });

  // Conditional comparison: {{#ifCond a '===' b}}
  Handlebars.registerHelper('ifCond', function (
    this: unknown,
    v1: unknown,
    operator: string,
    v2: unknown,
    options: Handlebars.HelperOptions,
  ) {
    let result = false;
    switch (operator) {
      case '===':
        result = v1 === v2;
        break;
      case '!==':
        result = v1 !== v2;
        break;
      case '==':
        result = v1 == v2;
        break;
      case '!=':
        result = v1 != v2;
        break;
      case '<':
        result = (v1 as number) < (v2 as number);
        break;
      case '<=':
        result = (v1 as number) <= (v2 as number);
        break;
      case '>':
        result = (v1 as number) > (v2 as number);
        break;
      case '>=':
        result = (v1 as number) >= (v2 as number);
        break;
      case '&&':
        result = !!(v1 && v2);
        break;
      case '||':
        result = !!(v1 || v2);
        break;
      default:
        result = false;
    }
    return result ? options.fn(this) : options.inverse(this);
  });

  // Join array elements: {{join array ", "}}
  Handlebars.registerHelper('join', function (array: unknown[], separator: string) {
    if (!Array.isArray(array)) return '';
    return array.join(typeof separator === 'string' ? separator : ', ');
  });

  // Uppercase: {{uppercase value}}
  Handlebars.registerHelper('uppercase', function (value: string) {
    if (typeof value !== 'string') return '';
    return value.toUpperCase();
  });

  // Lowercase: {{lowercase value}}
  Handlebars.registerHelper('lowercase', function (value: string) {
    if (typeof value !== 'string') return '';
    return value.toLowerCase();
  });

  // Filter array by property: {{#each_when array "key" "value"}}
  Handlebars.registerHelper('each_when', function (
    this: unknown,
    array: unknown[],
    key: string,
    value: unknown,
    options: Handlebars.HelperOptions,
  ) {
    if (!Array.isArray(array)) return '';

    let result = '';
    for (const item of array) {
      if (
        item &&
        typeof item === 'object' &&
        (item as Record<string, unknown>)[key] === value
      ) {
        result += options.fn(item);
      }
    }
    return result;
  });
}

// Register helpers on module load
registerHelpers();

/**
 * Compile and render a Handlebars template string with the given data.
 */
export function renderTemplate(template: string, data: Record<string, unknown>): string {
  const compiled = Handlebars.compile(template, { noEscape: true });
  return compiled(data);
}
