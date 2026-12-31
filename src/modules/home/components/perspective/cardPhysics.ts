import Matter from 'matter-js'

const { Bodies, Body, Composite, Engine, Events } = Matter
const STEP_MS = 1000 / 120
const STEP_FRAMES = STEP_MS / (1000 / 60)

// Matter uses pixels and reports velocity per 60 Hz frame. Spring frequencies
// are in radians per second, independent of the display's refresh rate.
function spring(distance: number, velocity: number, frequency: number) {
  const acceleration = frequency ** 2 * distance - 1.5 * frequency * velocity * 60
  return velocity + acceleration * STEP_FRAMES / 60 ** 2
}

export function createCardPhysics(count: number, width: number, viewport: number, height: number, initial: number) {
  const engine = Engine.create({ positionIterations: 10 })
  engine.gravity.scale = 0
  const edge = viewport / 2
  const preview = Math.min(viewport * 0.28 / width, 0.5)

  function grid(i: number) {
    const column = i % 3 - 1
    return {
      x: column * width * preview * 1.12,
      y: (i < 3 ? -0.28 : 0.53) * width * preview,
      scale: preview,
      angle: column * (i < 3 ? 0.065 : -0.065),
    }
  }

  // The lower row exits beneath the stage and returns from there on reverse.
  const below = (i: number) => ({ ...grid(i), y: height + width / 3 })

  function target(i: number, active: number) {
    if (active < 0) return grid(i)
    if (i === active) return { x: 0, y: 0, scale: 1, angle: 0 }
    const offset = i - active
    const side = Math.sign(offset)
    const parking = edge + width * (0.56 + (Math.abs(offset) - 1) * 1.1)
    return { x: side * parking, y: 0, scale: 0.76, angle: side * 0.1 }
  }

  const cards = Array.from({ length: count }, (_, i) => {
    const pose = target(i, initial)
    const size = width * pose.scale
    const body = Bodies.rectangle(pose.x, pose.y, size, size * 2 / 3, {
      angle: pose.angle, restitution: 0.4, friction: 0.08, frictionAir: 0,
    })
    return { body, goal: pose, scale: pose.scale, zoom: 0, held: false }
  })
  Composite.add(engine.world, cards.map(card => card.body))

  // A resting neighbour has no drive until the incoming rectangle hits it.
  Events.on(engine, 'collisionStart', ({ pairs }) => {
    for (const { bodyA, bodyB } of pairs) {
      for (const card of cards) {
        if (card.body === bodyA || card.body === bodyB) card.held = false
      }
    }
  })

  let index = initial
  let moving = false
  let elapsed = 0

  function place(card: typeof cards[number], pose: ReturnType<typeof target>) {
    const { body, scale } = card
    Body.setPosition(body, { x: pose.x, y: pose.y })
    Body.setAngle(body, pose.angle)
    Body.setVelocity(body, { x: 0, y: 0 })
    Body.setAngularVelocity(body, 0)
    Body.scale(body, pose.scale / scale, pose.scale / scale)
    card.scale = pose.scale
    card.zoom = 0
    card.goal = pose
  }

  function moveTo(next: number) {
    const push = !moving && next >= 0 && Math.abs(next - index) === 1
    cards.forEach((card, i) => {
      const lowerRow = index < 0 && next === 0 && i >= 3
      if (next < 0 && i >= 3 && !visible(card)) place(card, below(i))
      card.held = push && !lowerRow && i !== next && Math.abs(card.goal.x) < edge
      card.goal = lowerRow ? below(i) : target(i, next)
      Body.setDensity(card.body, i === next ? 0.0025 : 0.001)
    })
    index = next
    moving = true
  }

  function step() {
    cards.forEach((card, i) => {
      if (card.held) return
      const { body, goal } = card
      const velocity = Body.getVelocity(body)
      Body.setVelocity(body, {
        x: spring(goal.x - body.position.x, velocity.x, index < 0 || i === index ? 12 : 7),
        y: spring(goal.y - body.position.y, velocity.y, 14),
      })
      Body.setAngularVelocity(body, spring(goal.angle - body.angle, Body.getAngularVelocity(body), 12))

      // Grow the collider with the photo, so its moving edge can push the next card.
      card.zoom = spring(goal.scale - card.scale, card.zoom, 12)
      const scale = card.scale + card.zoom * STEP_FRAMES
      Body.scale(body, scale / card.scale, scale / card.scale)
      card.scale = scale
    })
    Engine.update(engine, STEP_MS)
  }

  function visible({ body }: typeof cards[number]) {
    return body.bounds.max.x > -edge - width * 0.08 && body.bounds.min.x < edge + width * 0.08
      && body.bounds.min.y < height
  }

  function advance(delta: number) {
    elapsed += Math.min(delta, 64)
    while (elapsed >= STEP_MS) {
      step()
      elapsed -= STEP_MS
    }
    const ready = cards.every(card => {
      const { body, goal, scale } = card
      if (Math.abs(goal.x) > edge || goal.y > height) return !visible(card)
      return Math.abs(body.position.x - goal.x) < width * 0.002 && Math.abs(body.position.y - goal.y) < 1
        && body.speed < width * 0.001 && Math.abs(scale - goal.scale) < 0.002
        && Math.abs(body.angle - goal.angle) < 0.002
    })
    if (ready) {
      // Park offscreen bodies at consistent launch positions for reverse scroll.
      moving = false
      cards.forEach((card, i) => place(card, target(i, index)))
      elapsed = 0
    }
    return ready
  }

  return { cards, visible, moveTo, advance }
}
