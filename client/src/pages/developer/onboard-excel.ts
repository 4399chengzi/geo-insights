import type { GeoOnboardRecognizeProductRow } from '@shared/api.interface';

export interface OnboardExcelParseResult {
  productRows: GeoOnboardRecognizeProductRow[];
  questions: string[];
}

type SheetGrid = unknown[][];

const PRODUCT_COLUMN_MATCHERS: Array<{ field: keyof GeoOnboardRecognizeProductRow; keywords: string[] }> = [
  { field: 'company', keywords: ['公司名称'] },
  { field: 'companyType', keywords: ['公司类型'] },
  { field: 'brandName', keywords: ['品牌名称'] },
  { field: 'productName', keywords: ['产品名称'] },
  { field: 'productAliases', keywords: ['产品别名'] },
];

const QUESTION_COLUMN_KEYWORD = '问题正文';
const DATA_SHEET_NAME = '导入数据';

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function findSheetByName(sheetNames: string[], preferName: string): string {
  return sheetNames.find((name) => name === preferName) ?? sheetNames[0] ?? '';
}

function findHeaderIndex(grid: SheetGrid, keywords: string[], fromRow = 0, toRow = 10): number {
  for (let i = fromRow; i < Math.min(toRow, grid.length); i += 1) {
    const row = grid[i] ?? [];
    if (row.some((cell) => keywords.some((keyword) => cellText(cell).includes(keyword)))) {
      return i;
    }
  }
  return -1;
}

function columnIndexOf(headerRow: unknown[], keyword: string): number {
  return headerRow.findIndex((cell) => cellText(cell).includes(keyword));
}

export async function parseOnboardExcel(
  productFile: File,
  questionFile: File,
): Promise<OnboardExcelParseResult> {
  const XLSX = await import('xlsx');

  const productWb = XLSX.read(await productFile.arrayBuffer(), { type: 'array' });
  const productSheetName = findSheetByName(productWb.SheetNames, DATA_SHEET_NAME);
  const productGrid = XLSX.utils.sheet_to_json<unknown[]>(productWb.Sheets[productSheetName], {
    header: 1,
    defval: '',
    raw: false,
  }) as SheetGrid;

  const questionWb = XLSX.read(await questionFile.arrayBuffer(), { type: 'array' });
  const questionSheetName = findSheetByName(questionWb.SheetNames, DATA_SHEET_NAME);
  const questionGrid = XLSX.utils.sheet_to_json<unknown[]>(questionWb.Sheets[questionSheetName], {
    header: 1,
    defval: '',
    raw: false,
  }) as SheetGrid;

  const productHeaderIndex = findHeaderIndex(productGrid, ['产品名称']);
  if (productHeaderIndex < 0) {
    throw new Error('产品 Excel 中找不到「产品名称」列，请确认上传的是产品导入模板');
  }
  const productHeader = productGrid[productHeaderIndex];
  const columnMap = new Map<keyof GeoOnboardRecognizeProductRow, number>();
  for (const matcher of PRODUCT_COLUMN_MATCHERS) {
    for (const keyword of matcher.keywords) {
      const idx = columnIndexOf(productHeader, keyword);
      if (idx >= 0) {
        columnMap.set(matcher.field, idx);
        break;
      }
    }
  }
  if (!columnMap.has('productName')) {
    throw new Error('产品 Excel 中找不到「产品名称」列，请确认上传的是产品导入模板');
  }

  const productRows: GeoOnboardRecognizeProductRow[] = [];
  for (let i = productHeaderIndex + 1; i < productGrid.length; i += 1) {
    const row = productGrid[i] ?? [];
    const entry: GeoOnboardRecognizeProductRow = {};
    for (const [field, idx] of columnMap.entries()) {
      const text = cellText(row[idx]);
      if (text.length > 0) entry[field] = text;
    }
    if (!entry.productName) continue;
    productRows.push(entry);
  }
  if (productRows.length === 0) {
    throw new Error('产品 Excel「导入数据」表中没有数据行');
  }

  const questionHeaderIndex = findHeaderIndex(questionGrid, [QUESTION_COLUMN_KEYWORD]);
  if (questionHeaderIndex < 0) {
    throw new Error('问题 Excel 中找不到「问题正文」列，请确认上传的是问题导入模板');
  }
  const questionCol = columnIndexOf(questionGrid[questionHeaderIndex], QUESTION_COLUMN_KEYWORD);
  const questions: string[] = [];
  for (let i = questionHeaderIndex + 1; i < questionGrid.length; i += 1) {
    const text = cellText((questionGrid[i] ?? [])[questionCol]);
    if (text.length > 0) questions.push(text);
  }
  if (questions.length === 0) {
    throw new Error('问题 Excel「导入数据」表中没有数据行');
  }

  return { productRows, questions };
}
