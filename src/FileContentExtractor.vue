<script setup lang="ts">
/**
 * <FileContentExtractor /> - 可选 Vue 3 组件
 *
 * 拖拽上传，自动调用 extractFileContent 并把结果 emit 出去。
 * 如果你不想用 UI 组件，直接 import { extractFileContent } 即可。
 */
import { ref } from 'vue'
import { extractFileContent, SUPPORTED_MIME } from './index'
import type { ExtractResult, ExtractorOptions } from './types'

const props = defineProps<{
  /** 透传给底层 extractor */
  options?: ExtractorOptions
  /** 是否允许多选，默认 true */
  multiple?: boolean
}>()

const emit = defineEmits<{
  (e: 'result', result: ExtractResult): void
  (e: 'done', results: ExtractResult[]): void
  (e: 'error', err: unknown): void
}>()

const files = ref<File[]>([])
const results = ref<ExtractResult[]>([])
const loading = ref(false)
const progress = ref<{ status: string; progress: number } | null>(null)
const dragOver = ref(false)

function onFileChange(e: Event) {
  const target = e.target as HTMLInputElement
  if (!target.files) return
  files.value = Array.from(target.files)
  void run()
}

function onDrop(e: DragEvent) {
  e.preventDefault()
  dragOver.value = false
  if (!e.dataTransfer) return
  files.value = Array.from(e.dataTransfer.files)
  void run()
}

async function run() {
  if (files.value.length === 0) return
  loading.value = true
  results.value = []
  try {
    for (const file of files.value) {
      const r = await extractFileContent(file, {
        ...props.options,
        onOcrProgress: (p) => (progress.value = p),
      })
      results.value.push(r)
      emit('result', r)
    }
    emit('done', results.value)
  } catch (err) {
    emit('error', err)
  } finally {
    loading.value = false
    progress.value = null
  }
}
</script>

<template>
  <div class="fce">
    <label
      class="fce__drop"
      :class="{ 'fce__drop--over': dragOver }"
      @dragover.prevent="dragOver = true"
      @dragleave="dragOver = false"
      @drop="onDrop"
    >
      <input
        type="file"
        :accept="SUPPORTED_MIME"
        :multiple="props.multiple !== false"
        @change="onFileChange"
      />
      <span v-if="!loading">点击或拖拽文件到这里</span>
      <span v-else>
        {{ progress?.status ?? '处理中...' }}
        <small v-if="progress">（{{ Math.round(progress.progress * 100) }}%）</small>
      </span>
    </label>

    <ul v-if="results.length" class="fce__results">
      <li v-for="r in results" :key="r.fileName" :class="{ ok: r.success, fail: !r.success }">
        <strong>{{ r.fileName }}</strong>
        <small>（{{ r.category }}）</small>
        <pre v-if="r.success">{{ r.content.slice(0, 2000) }}{{ r.content.length > 2000 ? '…' : '' }}</pre>
        <p v-else class="err">❌ {{ r.error }}</p>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.fce { font-family: system-ui, sans-serif; }
.fce__drop {
  display: block;
  border: 2px dashed #c0c4cc;
  border-radius: 8px;
  padding: 24px;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s;
}
.fce__drop--over { border-color: #409eff; background: #ecf5ff; }
.fce__drop input { display: none; }
.fce__results { list-style: none; padding: 0; margin-top: 16px; }
.fce__results li {
  border: 1px solid #ebeef5;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 12px;
}
.fce__results li.ok { border-color: #67c23a; }
.fce__results li.fail { border-color: #f56c6c; }
.fce__results pre {
  background: #f5f7fa;
  padding: 8px;
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 200px;
  overflow: auto;
  font-size: 12px;
}
.fce__results .err { color: #f56c6c; }
</style>
