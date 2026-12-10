import { describe, expect, it, vi } from 'vitest'

import { announceChatMessage, announceChatRead, onChatMessage, onChatRead } from '../chatEvents'

describe('chat news inside the app', () => {
  it('hands a message to every listener until it unsubscribes', () => {
    const a = vi.fn()
    const b = vi.fn()
    const stopA = onChatMessage(a)
    const stopB = onChatMessage(b)
    announceChatMessage({ poolId: 'p1', userId: 'u2' })
    expect(a).toHaveBeenCalledWith({ poolId: 'p1', userId: 'u2' })
    expect(b).toHaveBeenCalledTimes(1)

    stopA()
    announceChatMessage({ poolId: 'p1', userId: 'u3' })
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(2)
    stopB()
  })

  it('keeps reads and messages apart', () => {
    const onRead = vi.fn()
    const onMessage = vi.fn()
    const stopRead = onChatRead(onRead)
    const stopMessage = onChatMessage(onMessage)
    announceChatRead('p9')
    expect(onRead).toHaveBeenCalledWith('p9')
    expect(onMessage).not.toHaveBeenCalled()
    stopRead()
    stopMessage()
  })

  it('lets a listener unsubscribe itself while being called', () => {
    const later = vi.fn()
    const stopSelf: { fn?: () => void } = {}
    stopSelf.fn = onChatRead(() => stopSelf.fn?.())
    const stopLater = onChatRead(later)
    announceChatRead('p1')
    announceChatRead('p1')
    expect(later).toHaveBeenCalledTimes(2)
    stopLater()
  })
})
