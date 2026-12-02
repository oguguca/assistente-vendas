import "server-only";
import ExcelJS from "exceljs";
import Papa from "papaparse";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function cellValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return v.text;
    if ("error" in v) return null;
  }
  return v;
}

/** Lê CSV ou Excel (.xlsx) e devolve as linhas como listas de células. */
export async function readSpreadsheet(file: File): Promise<unknown[][]> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error("Arquivo maior que 5 MB. Exporte um período menor.");
  const name = file.name.toLowerCase();

  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") {
    const text = (await file.text()).replace(/^﻿/, "");
    const parsed = Papa.parse<string[]>(text, { skipEmptyLines: false });
    return parsed.data;
  }

  if (name.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheet = [...wb.worksheets].sort((a, b) => b.rowCount - a.rowCount)[0];
    if (!sheet) throw new Error("A planilha está vazia.");
    const rows: unknown[][] = [];
    for (let r = 1; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const values: unknown[] = [];
      for (let c = 1; c <= sheet.columnCount; c++) values.push(cellValue(row.getCell(c).value));
      rows.push(values);
    }
    return rows;
  }

  if (name.endsWith(".xls")) throw new Error("Formato .xls antigo: abra no Excel e salve como .xlsx ou .csv.");
  throw new Error("Envie um arquivo .csv ou .xlsx.");
}
