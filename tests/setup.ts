// jsdom does not implement the canvas 2D API. Install a proxy-based mock so
// CanvasBackend can drive a context during tests: every method resolves to a
// no-op and every property assignment is accepted.

import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(cleanup)

function createMock2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const state: Record<PropertyKey, unknown> = { canvas }
  const methods = new Map<PropertyKey, (...args: unknown[]) => unknown>()
  return new Proxy(state, {
    get(target, prop) {
      if (prop in target) return target[prop]
      let fn = methods.get(prop)
      if (fn === undefined) {
        fn = function () { return undefined }
        methods.set(prop, fn)
      }
      return fn
    },
    set(target, prop, value) {
      target[prop] = value
      return true
    },
    has() {
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()

HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement) {
  let ctx = contexts.get(this)
  if (ctx === undefined) {
    ctx = createMock2dContext(this)
    contexts.set(this, ctx)
  }
  return ctx
} as typeof HTMLCanvasElement.prototype.getContext
