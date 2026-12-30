import type { Phase } from '@/store/timer-machine'

let audio: AudioContext | null = null

/** Browsers only allow sound after a click, so call this from one. */
export function unlockSound() {
  audio ??= new AudioContext()
  void audio.resume()
}

/** Three soft bell tones, rising after focus and falling after a break. */
export function playChime(finished: Phase) {
  if (!audio) return
  const notes = finished === 'focus' ? [523.25, 659.25, 783.99] : [783.99, 659.25, 523.25]
  notes.forEach((frequency, i) => {
    const start = audio!.currentTime + i * 0.22
    const gain = audio!.createGain()
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.16, start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.6)
    gain.connect(audio!.destination)
    for (const [ratio, level] of [[1, 1], [2.76, 0.18]]) {
      const partial = audio!.createOscillator()
      const mix = audio!.createGain()
      mix.gain.value = level
      partial.frequency.value = frequency * ratio
      partial.connect(mix).connect(gain)
      partial.start(start)
      partial.stop(start + 1.7)
    }
  })
}

export const notificationsSupported = 'Notification' in window

export async function requestNotifications() {
  return notificationsSupported && (await Notification.requestPermission()) === 'granted'
}

export function notify(title: string, body: string) {
  if (!notificationsSupported || Notification.permission !== 'granted') return
  try {
    const notification = new Notification(title, { body, tag: 'pomodoro-mountain' })
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
  } catch {
    // Chrome on Android only allows notifications from a service worker.
  }
}
