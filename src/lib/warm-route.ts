/* Route warming — pre-fetches the page chunk needed for the first render
   of a route, so navigating to it does not block on a fresh module
   download. Only the Software route is warmed (the Home→Software path is
   the one that is felt). Kept intentionally tiny and dependency-free so
   the warm-up can run after Home is ready without touching Home's critical
   path. */
const warmed = new Set<string>()

export function warmRoute(name: string) {
  if (warmed.has(name)) return
  warmed.add(name)
  if (name === 'software') {
    void import('../pages/software')
  }
  if (name === 'services') {
    void import('../pages/services')
  }
  if (name === 'games' || name === 'game-detail') {
    void import('../pages/games')
  }
}
