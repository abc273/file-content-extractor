/**
 * 旧版 .doc 提取
 *
 * mammoth 不支持 .doc（二进制 OLE 格式），这里用"文本片段扫描"做尽力而为的提取。
 * 生产环境如果对 .doc 提取质量要求高，建议：
 * 1. 让用户转成 .docx 再上传，或
 * 2. 后端用 libreoffice / antiword 转换
 */

import { readFileAsText } from '../utils/encoding'

export async function extractFromDoc(file: File | Blob): Promise<string> {
  // .doc 是二进制 OLE，UTF-8 当文本读基本就是乱码，只能从乱码里捞可读片段
  const content = await readFileAsText(file, 'UTF-8')
  if (!content) return ''

  // 匹配连续的可读文本（中英文字符、标点、空白）
  const fragments = content.match(/[\w\s\u4e00-\u9fa5.,;:"'?!\-()\[\]{}]+/g) || []

  return fragments
    .filter((f) => f.length > 3)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}
