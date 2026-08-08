/**
 * 文件类型识别：根据文件名后缀判断走哪个提取器
 */

import type { FileCategory } from '../types'

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp']

/**
 * 根据文件名识别文件类别
 * @param fileName 文件名（带后缀）
 * @returns 识别结果。无后缀或未知后缀统一返回 'binary'，由调用方决定走文本兜底还是二进制兜底
 */
export function detectFileCategory(fileName: string): FileCategory {
  const lower = fileName.toLowerCase()
  const dotIdx = lower.lastIndexOf('.')
  if (dotIdx === -1) {
    // 无后缀，作为二进制兜底
    return 'binary'
  }
  const ext = lower.slice(dotIdx + 1)

  if (ext === 'txt' || ext === 'text' || ext === 'log' || ext === 'csv') return 'text'
  if (ext === 'docx') return 'docx'
  if (ext === 'doc') return 'doc'
  if (ext === 'xlsx') return 'xlsx'
  if (ext === 'xls') return 'xls'
  if (ext === 'pdf') return 'pdf'
  if (ext === 'md' || ext === 'markdown') return 'markdown'
  if (IMAGE_EXT.includes(ext)) return 'image'

  return 'binary'
}

/** 是否为图片类型 */
export function isImageCategory(cat: FileCategory): boolean {
  return cat === 'image'
}

/** 所有支持的文件后缀（用于文件选择器 accept 属性） */
export const SUPPORTED_EXTENSIONS = [
  'txt',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'pdf',
  'md',
  'markdown',
  ...IMAGE_EXT,
].join(',')

/** 对应的 MIME 列表（用于 accept 属性） */
export const SUPPORTED_MIME =
  '.txt,.doc,.docx,.xls,.xlsx,.pdf,.md,.markdown,.png,.jpg,.jpeg,.gif,.bmp,.webp'
