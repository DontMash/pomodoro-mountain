import { toast } from 'sonner'
import { shareUrl, type Config } from '@/config/config'

export async function copyLink(config: Config) {
  const url = shareUrl(config)
  try {
    await navigator.clipboard.writeText(url)
    toast('Link copied', { description: 'It opens this terrain with these timer settings.' })
  } catch {
    // Without clipboard access, show the link so it can be copied by hand.
    toast("Couldn't reach the clipboard", {
      description: <span className="break-all select-all">{url}</span>,
      duration: 20_000,
    })
  }
}
