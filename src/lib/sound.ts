// iOS only lets audio play after a user gesture, and the rest bell rings later from a timer.
// So the first tap "unlocks" the element by playing it muted, and the bell reuses it.
let bell: HTMLAudioElement | null = null

export function primeBell() {
  if (bell) return
  bell = new Audio('/sounds/rest-over.wav')
  bell.muted = true
  bell
    .play()
    .then(() => {
      bell!.pause()
      bell!.currentTime = 0
      bell!.muted = false
    })
    .catch(() => {
      bell = null
    })
}

export function ringBell() {
  if (!bell) return
  bell.currentTime = 0
  void bell.play().catch(() => {})
}
