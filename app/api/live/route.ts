// Proxy route: /api/live → /api (main route)
// This file re-exports the handlers from the parent route so that
// fetch('/api/live') works the same as fetch('/api')
export { GET, POST, PATCH } from '../route';
