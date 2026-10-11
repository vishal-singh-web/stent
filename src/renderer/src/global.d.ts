import type { NexusApi } from '../../preload'

declare module '*.png'
declare module '*.mp4'

declare global {
  interface Window {
    nexus: NexusApi
  }
}

export {}
