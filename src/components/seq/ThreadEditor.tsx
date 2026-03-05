import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { ClassIcon } from '../ui/ClassIcon'
import type { SeqThread } from '../../store/seqStore'
import type { ClassType } from '../../data/items'
import { PREDEFINED_TAGS, TAG_COLORS } from '../library/constants'

const CLASSES: ClassType[] = ['warrior', 'archer', 'mage', 'assassin', 'shaman']

interface ThreadEditorProps {
  isOpen: boolean
  onClose: () => void
  onSave: (title: string, content: string, buildLinks: string[], tags: string[], classType: string | null) => Promise<void>
  thread?: SeqThread | null
}

export function ThreadEditor({ isOpen, onClose, onSave, thread }: ThreadEditorProps) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [linksText, setLinksText] = useState('')
  const [tags, setTags] = useState<Set<string>>(new Set())
  const [classType, setClassType] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setTitle(thread?.title ?? '')
      setContent(thread?.content ?? '')
      setLinksText(thread?.buildLinks.join('\n') ?? '')
      setTags(new Set(thread?.tags ?? []))
      setClassType(thread?.classType ?? null)
      setError(null)
    }
  }, [isOpen, thread])

  function toggleTag(tag: string) {
    setTags((prev) => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })
  }

  async function handleSubmit() {
    if (!title.trim()) { setError('Title is required'); return }
    setSaving(true)
    setError(null)
    try {
      const buildLinks = linksText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
      await onSave(title.trim(), content.trim(), buildLinks, [...tags], classType)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={thread ? 'Edit Thread' : 'New Thread'} size="md">
      <div className="flex flex-col gap-4">
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1.5">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Thread title"
            maxLength={200}
            className="w-full rounded-lg text-sm text-text-primary bg-surface border border-border placeholder-text-muted px-4 py-2.5 outline-none focus:border-glow-purple/50 transition-colors"
            autoFocus
          />
        </div>

        {/* Class */}
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1.5">Class</label>
          <div className="flex flex-wrap gap-1.5">
            {CLASSES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setClassType(classType === c ? null : c)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                  classType === c
                    ? 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple'
                    : 'bg-surface border-border text-text-muted hover:text-text-secondary'
                }`}
              >
                <ClassIcon classType={c} size={13} />
                {c[0].toUpperCase() + c.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Tags */}
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1.5">Tags</label>
          <div className="flex flex-wrap gap-1.5">
            {PREDEFINED_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className="px-2 py-0.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer"
                style={
                  tags.has(tag)
                    ? { backgroundColor: TAG_COLORS[tag], borderColor: TAG_COLORS[tag], color: 'white', boxShadow: `0 0 8px ${TAG_COLORS[tag]}55` }
                    : { borderColor: `${TAG_COLORS[tag]}55`, color: TAG_COLORS[tag], background: `${TAG_COLORS[tag]}12` }
                }
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1.5">Content</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your discussion, build notes, etc."
            rows={6}
            maxLength={10000}
            className="w-full rounded-lg text-sm text-text-primary bg-surface border border-border placeholder-text-muted px-4 py-2.5 outline-none focus:border-glow-purple/50 transition-colors resize-y"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1.5">Build Links <span className="text-text-muted font-normal">(one per line — use Name &lt; URL to rename)</span></label>
          <textarea
            value={linksText}
            onChange={(e) => setLinksText(e.target.value)}
            placeholder={"My Build Name < https://wynnextras.com/builder/#WPB1:...\nAnother Build < https://wynnextras.com/builder/#WPB1:..."}
            rows={3}
            maxLength={5000}
            className="w-full rounded-lg text-xs text-text-primary bg-surface border border-border placeholder-text-muted px-4 py-2.5 outline-none focus:border-glow-purple/50 transition-colors resize-y font-mono"
          />
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm bg-surface border border-border text-text-secondary hover:bg-surface-hover transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-glow-purple/20 text-glow-purple border border-glow-purple/30 hover:bg-glow-purple/30 transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : thread ? 'Update' : 'Create'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
