/**
 * .docx 提取：mammoth
 */

import * as mammoth from 'mammoth'
import { readFileAsArrayBuffer } from '../utils/encoding'

export async function extractFromDocx(file: File | Blob): Promise<string> {
  const arrayBuffer = await readFileAsArrayBuffer(file)
  const result = await mammoth.extractRawText({ arrayBuffer })
  return result.value
}
