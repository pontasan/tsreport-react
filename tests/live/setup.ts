// vitest's jsdom environment keeps Node's fetch (jsdom implements no fetch)
// but replaces the global URLSearchParams with jsdom's implementation. Node's
// fetch does not recognize a cross-realm URLSearchParams instance as a form
// body, so an OAuth token post built with the jsdom class reaches the server
// malformed. Align URLSearchParams with the realm of the fetch that performs
// the live HTTP requests.

import { URLSearchParams as NodeURLSearchParams } from 'node:url'

globalThis.URLSearchParams = NodeURLSearchParams as unknown as typeof globalThis.URLSearchParams
