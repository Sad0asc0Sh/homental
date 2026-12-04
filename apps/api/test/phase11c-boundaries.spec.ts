import { readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') ? [path] : [];
  });
}

it('keeps core modules independent of the verticals and enforces the partner-supply boundary', () => {
  const configPath = resolve('tsconfig.json');
  const sourceRoot = resolve('src');
  const modules = join(sourceRoot, 'modules');
  const { config, error } = ts.readConfigFile(configPath, ts.sys.readFile);
  if (error) throw new Error('Unable to read TypeScript module aliases');
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, process.cwd());
  const allowedCore = new Set(['wallet-escrow', 'cities-branches', 'notifications']);
  const verticals = new Set(['security-services', 'partner-supply']);
  const core = ['auth', 'users', 'cities-branches', 'wallet-escrow', 'notifications', 'properties', 'admin-config'];
  const forbidden: string[] = [];

  for (const source of [...verticals, ...core]) {
    for (const file of sourceFiles(join(modules, source))) {
      const imports = ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles;
      for (const { fileName } of imports) {
        const target = ts.resolveModuleName(fileName, file, options, ts.sys).resolvedModule?.resolvedFileName;
        if (!target) continue;
        const targetPath = relative(sourceRoot, target);
        if (targetPath.startsWith(`..${sep}`) || isAbsolute(targetPath)) continue;
        const [layer, module] = targetPath.split(sep);
        const crossesIntoVertical = layer === 'modules' && module !== undefined && module !== source && verticals.has(module);
        const otherModule = layer === 'modules' && module !== source && (!module || !allowedCore.has(module));
        const otherInfra = layer === 'infrastructure' && module !== 'prisma';
        if (crossesIntoVertical || (source === 'partner-supply' && (otherModule || otherInfra))) {
          forbidden.push(`${relative(modules, file)} → ${fileName}`);
        }
      }
    }
  }

  expect(forbidden).toEqual([]);
});
