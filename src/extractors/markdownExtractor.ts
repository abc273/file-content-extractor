/**
 * .md 提取：marked 解析成 HTML，再去标签
 *
 * 为什么先 parse 再 strip：直接 strip 没法处理 `# 标题` `**加粗**` 这种 markdown 标记
 * 转成 HTML 之后能拿到干净的纯文本
 */

import { marked } from 'marked'
import { readFileAsText } from '../utils/encoding'

export async function extractFromMarkdown(file: File | Blob): Promise<string> {
  const md = await readFileAsText(file, 'UTF-8')
  if (!md) return ''

  // marked v15 的 parse 返回 Promise<string>
  const html = await marked.parse(md)
  return html
    .replace(/<[^>]*>/g, ' ') // 去 HTML 标签
    .replace(/\s+/g, ' ') // 合并空白
    .trim()
}
