import { useState } from 'react'

const KEY = 'wynnextras_linked_player'

export function getLinkedPlayer(): string | null {
  return localStorage.getItem(KEY)
}

export function setLinkedPlayer(name: string): void {
  localStorage.setItem(KEY, name)
}

export function clearLinkedPlayer(): void {
  localStorage.removeItem(KEY)
}

export function useLinkedPlayer() {
  const [linked, setLinked] = useState<string | null>(() => getLinkedPlayer())

  function link(name: string) {
    setLinkedPlayer(name)
    setLinked(name)
  }

  function unlink() {
    clearLinkedPlayer()
    setLinked(null)
  }

  return { linked, link, unlink }
}
