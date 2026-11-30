/**
 * The check command's arguments: the package directory, wherever it stands,
 * and the optional `--languages a,b` list. The directory is the one argument
 * that is neither a flag nor a flag's value.
 */
export function parseCheckArgs(args: string[]): { dir: string | undefined; languages: string[] | undefined } {
  const flag = args.indexOf('--languages')
  const languages = flag >= 0 ? (args[flag + 1] ?? '').split(',').filter(Boolean) : undefined
  const valueAt = flag >= 0 ? flag + 1 : -1
  const dir = args.find((a, i) => !a.startsWith('--') && i !== valueAt)
  return { dir, languages }
}
