const EMAIL = /^[^\s@]+@[^\s@]+$/;

/** The two emails from the command line (npm's `--` dropped), or an error naming what's wrong. */
export function parseEmails(argv: readonly string[]): [string, string] {
  const emails = argv.filter((arg) => arg !== '--').map((arg) => arg.trim().toLowerCase());
  const [first, second] = emails;
  if (emails.length !== 2 || !first || !second) throw new Error('Give exactly two emails');
  const invalid = emails.find((email) => !EMAIL.test(email));
  if (invalid) throw new Error(`Not an email: ${invalid}`);
  if (first === second) throw new Error('Give two different emails');
  return [first, second];
}
