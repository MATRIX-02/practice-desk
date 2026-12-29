import { useLayoutEffect, useRef, useState } from 'react'
import { basicSetup } from 'codemirror'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { Compartment, EditorState } from '@codemirror/state'
import { indentWithTab, redo, undo } from '@codemirror/commands'
import { java } from '@codemirror/lang-java'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { cpp } from '@codemirror/lang-cpp'
import { sql } from '@codemirror/lang-sql'
import { oneDark } from '@codemirror/theme-one-dark'
import { Redo2, Undo2, WrapText } from 'lucide-react'
import type { SourceFile } from './github'

const languages = {
  java: () => java(), js: () => javascript({ jsx: true }), ts: () => javascript({ typescript: true }),
  tsx: () => javascript({ jsx: true, typescript: true }), py: () => python(), cpp: () => cpp(), sql: () => sql(), txt: () => [],
}
const labels = { java: 'Java', js: 'JavaScript', ts: 'TypeScript', tsx: 'TSX', py: 'Python', cpp: 'C++', sql: 'SQL', txt: 'Plain text' }
type Language = keyof typeof languages
export function Editor({ file, change }: { file: SourceFile; change: (f: SourceFile) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const [wrapping] = useState(() => new Compartment())
  const [syntax] = useState(() => new Compartment())
  const [wrap, setWrap] = useState(() => matchMedia('(max-width: 640px)').matches)
  const [position, setPosition] = useState('Ln 1, Col 1')
  const extension = file.path.split('.').pop()?.toLowerCase() ?? ''
  const language = Object.hasOwn(languages, extension) ? extension as Language : 'txt'
  const current = useRef({ file, change })
  useLayoutEffect(() => { current.current = { file, change } })
  useLayoutEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: current.current.file.content,
      extensions: [
        basicSetup, oneDark, syntax.of([]), keymap.of([indentWithTab]), EditorState.tabSize.of(4),
        EditorView.contentAttributes.of({ 'aria-label': 'Source code', spellcheck: 'false' }),
        wrapping.of([]),
        placeholder('Write your solution here…'),
        EditorView.updateListener.of(update => {
          if (update.docChanged) current.current.change({ ...current.current.file, content: update.state.doc.toString() })
          if (update.docChanged || update.selectionSet) {
            const pos = update.state.selection.main.head
            const line = update.state.doc.lineAt(pos)
            setPosition(`Ln ${line.number}, Col ${pos - line.from + 1}`)
          }
        }),
      ],
    })
    editor.current = view
    return () => view.destroy()
  }, [syntax, wrapping])
  useLayoutEffect(() => {
    editor.current?.dispatch({ effects: syntax.reconfigure(languages[language]()) })
  }, [language, syntax])
  useLayoutEffect(() => {
    editor.current?.dispatch({ effects: wrapping.reconfigure(wrap ? EditorView.lineWrapping : []) })
  }, [wrap, wrapping])
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-night-rule px-3 py-2">
        <select aria-label="Language" className="btn btn-sm" value={language} onChange={e => {
          change({ ...file, path: file.path.replace(/\.[^./]+$/, '') + '.' + e.target.value })
        }}>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        <input aria-label="File path" value={file.path} onChange={e => change({ ...file, path: e.target.value })}
          className="order-first w-full min-w-0 rounded-sm sm:order-none sm:w-28 sm:flex-1 px-2 py-1.5 font-mono text-sm text-night-text hover:bg-night-raised" />
        <button className="btn btn-sm btn-icon" title="Undo edit" aria-label="Undo edit" onClick={() => editor.current && undo(editor.current)}><Undo2 size={14} /></button>
        <button className="btn btn-sm btn-icon" title="Redo edit" aria-label="Redo edit" onClick={() => editor.current && redo(editor.current)}><Redo2 size={14} /></button>
        <button className="btn btn-sm btn-icon" aria-pressed={wrap} title="Wrap lines" aria-label="Wrap lines" onClick={() => setWrap(!wrap)}><WrapText size={14} /></button>
      </div>
      <div ref={host} className="source-host" />
      <div className="flex flex-wrap justify-between gap-2 border-t border-night-rule px-4 py-2 text-sm text-night-muted">
        <span>{position}</span><span>Esc then Tab to leave editor</span>
      </div>
    </>
  )
}
