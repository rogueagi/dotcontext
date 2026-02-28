import chalk from 'chalk';

/**
 * Structured logger with colored output.
 */
export const logger = {
  /**
   * Informational message with blue prefix.
   */
  info(msg: string): void {
    console.log(`${chalk.blue('info')}  ${msg}`);
  },

  /**
   * Success message with green checkmark.
   */
  success(msg: string): void {
    console.log(`${chalk.green('\u2714')}  ${msg}`);
  },

  /**
   * Warning message with yellow prefix.
   */
  warn(msg: string): void {
    console.log(`${chalk.yellow('warn')}  ${msg}`);
  },

  /**
   * Error message with red prefix.
   */
  error(msg: string): void {
    console.error(`${chalk.red('error')} ${msg}`);
  },

  /**
   * Debug message in gray. Only shown when DEBUG env var is set.
   */
  debug(msg: string): void {
    if (process.env.DEBUG) {
      console.log(`${chalk.gray('debug')} ${chalk.gray(msg)}`);
    }
  },
};
