/**
 * .xlsx / .xls 提取
 *
 * 策略：所有 sheet 一起处理，每个 cell 转字符串；过滤掉纯数字、序号列
 * （这些通常是行号/序号列，不是有意义的内容）
 */

import * as XLSX from 'xlsx'
import { readFileAsArrayBuffer } from '../utils/encoding'

export async function extractFromExcel(file: File | Blob): Promise<string> {
  const data = await readFileAsArrayBuffer(file)
  const workbook = XLSX.read(data, { type: 'array' })

  let text = ''
  workbook.SheetNames.forEach((sheetName) => {
    const worksheet = workbook.Sheets[sheetName]
    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][]

    rows.forEach((row) => {
      if (Array.isArray(row)) {
        const filtered = row.filter((cell) => isMeaningfulCell(cell))
        if (filtered.length) text += filtered.join(' ') + ' '
      } else if (row !== undefined && row !== null) {
        const s = String(row).trim()
        if (isMeaningfulCell(s)) text += s + ' '
      }
    })
  })

  return text
}

function isMeaningfulCell(cell: unknown): boolean {
  if (cell === undefined || cell === null || cell === '') return false
  const s = String(cell).trim()
  if (!s) return false
  // 纯数字（可能是序号）
  if (/^\d+$/.test(s)) return false
  // 序号格式：1. / (1) / 一、 等
  if (
    /^\d+[.、)\]\}]$/.test(s) ||
    /^[(（]\d+[)）]$/.test(s) ||
    /^[一二三四五六七八九十百千万亿]+[、.]$/.test(s)
  ) {
    return false
  }
  return true
}
