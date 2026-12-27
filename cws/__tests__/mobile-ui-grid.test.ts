import * as ts from 'typescript';

type DirectoryEntry = { name: string; isDirectory(): boolean };
type FileSystem = {
  readdirSync(
    directory: string,
    options: { withFileTypes: true },
  ): DirectoryEntry[];
  readFileSync(file: string, encoding: 'utf8'): string;
};
type PathApi = {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
  relative(from: string, to: string): string;
  basename(file: string): string;
};

declare const require: (moduleName: string) => unknown;
declare const __dirname: string;

const fs = require('node:fs') as FileSystem;
const path = require('node:path') as PathApi;

const layoutProperties = new Set([
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginHorizontal',
  'marginVertical',
  'marginStart',
  'marginEnd',
  'padding',
  'paddingTop',
  'paddingBottom',
  'paddingLeft',
  'paddingRight',
  'paddingHorizontal',
  'paddingVertical',
  'paddingStart',
  'paddingEnd',
  'gap',
  'rowGap',
  'columnGap',
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
  'fontSize',
  'lineHeight',
  'height',
  'width',
  'minHeight',
  'maxHeight',
  'minWidth',
  'maxWidth',
]);

const scalingFunctions = new Set([
  'scale',
  'verticalScale',
  'moderateScale',
  'moderateVerticalScale',
]);

const sourceFiles = (directory: string): string[] =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.(tsx?|jsx?)$/.test(file) ? [file] : [];
  });

const isEvenGridValue = (value: number, property: string) =>
  Number.isInteger(value) &&
  Math.abs(value % 2) === 0 &&
  (property !== 'fontSize' || value >= 10);

describe('mobile UI dimension grid', () => {
  it('uses even fixed dimensions, spacing, radii, and readable font sizes', () => {
    const appDirectory = path.resolve(__dirname, '../app');
    const files = [
      ...sourceFiles(path.join(appDirectory, 'screens')),
      ...sourceFiles(path.join(appDirectory, 'components')),
      path.join(appDirectory, 'navigators', 'app-navigator.tsx'),
    ];
    const violations: string[] = [];

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const parsed = ts.createSourceFile(
        file,
        source,
        ts.ScriptTarget.Latest,
        true,
        file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );

      const visit = (node: ts.Node) => {
        if (ts.isPropertyAssignment(node)) {
          const propertyName =
            ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)
              ? node.name.text
              : '';
          if (layoutProperties.has(propertyName)) {
            let valueNode: ts.NumericLiteral | undefined;
            if (ts.isNumericLiteral(node.initializer)) {
              valueNode = node.initializer;
            } else if (ts.isCallExpression(node.initializer)) {
              const isRadiusCap =
                ts.isPropertyAccessExpression(node.initializer.expression) &&
                ts.isIdentifier(node.initializer.expression.expression) &&
                node.initializer.expression.expression.text === 'Math' &&
                node.initializer.expression.name.text === 'min';
              const argument = isRadiusCap
                ? node.initializer.arguments[1]
                : node.initializer.arguments[0];
              if (isRadiusCap && argument && ts.isNumericLiteral(argument)) {
                valueNode = argument;
              } else if (
                ts.isIdentifier(node.initializer.expression) &&
                scalingFunctions.has(node.initializer.expression.text) &&
                argument &&
                ts.isNumericLiteral(argument)
              ) {
                valueNode = argument;
              }
            }

            if (valueNode) {
              const value = Number(valueNode.text);
              const isRadius = propertyName.toLowerCase().includes('radius');
              if (
                !isEvenGridValue(value, propertyName) ||
                (isRadius && value > 8)
              ) {
                const location = parsed.getLineAndCharacterOfPosition(
                  valueNode.getStart(parsed),
                );
                violations.push(
                  `${path.relative(appDirectory, file)}:${
                    location.line + 1
                  } ${propertyName}=${value}`,
                );
              }
            }
          }
        }
        ts.forEachChild(node, visit);
      };

      visit(parsed);
    }

    expect(violations).toEqual([]);
  });

  it('keeps shared spacing, radius, and typography tokens on the same grid', () => {
    const appDirectory = path.resolve(__dirname, '../app');
    const themeFiles = [
      path.join(appDirectory, 'theme', 'font-size.ts'),
      path.join(appDirectory, 'theme', 'mobile-theme.ts'),
    ];
    const violations: string[] = [];

    for (const file of themeFiles) {
      const source = fs.readFileSync(file, 'utf8');
      const parsed = ts.createSourceFile(
        file,
        source,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS,
      );

      const visit = (node: ts.Node) => {
        if (ts.isPropertyAssignment(node)) {
          const name =
            ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)
              ? node.name.text
              : '';
          const isFontSizeToken =
            file.endsWith('font-size.ts') && name.startsWith('FONT_');
          const isMobileScaleToken =
            file.endsWith('mobile-theme.ts') &&
            node.parent.parent &&
            ts.isVariableDeclaration(node.parent.parent) &&
            ['mobileSpacing', 'mobileRadius', 'mobileTypography'].includes(
              node.parent.parent.name.getText(parsed),
            );
          const isMobileRadiusToken =
            file.endsWith('mobile-theme.ts') &&
            node.parent.parent &&
            ts.isVariableDeclaration(node.parent.parent) &&
            node.parent.parent.name.getText(parsed) === 'mobileRadius';
          if (isFontSizeToken || isMobileScaleToken) {
            if (ts.isNumericLiteral(node.initializer)) {
              const value = Number(node.initializer.text);
              if (
                !isEvenGridValue(value, name) ||
                (isMobileRadiusToken && value > 8)
              ) {
                violations.push(`${path.basename(file)} ${name}=${value}`);
              }
            } else if (ts.isCallExpression(node.initializer)) {
              const argument = node.initializer.arguments[0];
              if (
                ts.isIdentifier(node.initializer.expression) &&
                node.initializer.expression.text === 'scale' &&
                argument &&
                ts.isNumericLiteral(argument)
              ) {
                const value = Number(argument.text);
                if (
                  !isEvenGridValue(value, isFontSizeToken ? 'fontSize' : name)
                ) {
                  violations.push(`${path.basename(file)} ${name}=${value}`);
                }
              }
            }
          }
        }
        ts.forEachChild(node, visit);
      };

      visit(parsed);
    }

    expect(violations).toEqual([]);
  });
});
